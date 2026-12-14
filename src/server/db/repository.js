/**
 * PostgreSQL entity repository with the same call shape the server code uses on the
 * Base44 SDK (`entities.X.list/filter/get/create/bulkCreate/update/updateMany`), so
 * server functions move off Base44 without changing their logic.
 *
 * Column names come only from the generated schema, never from input, and every
 * value is sent as a bound parameter.
 */
import { randomBytes } from "node:crypto";
import { SCHEMA } from "./schema.gen.js";

// shortcut: hard cap on rows per read when no limit is given, add paging when a site outgrows it.
const MAX_ROWS = 5000;

// Base44 ids are 24 hex characters; keep the format so imported and new ids look alike.
export const newId = () => randomBytes(12).toString("hex");

const OPS = { $gt: ">", $gte: ">=", $lt: "<", $lte: "<=" };

class QueryBuilder {
  constructor(def) {
    this.def = def;
    this.params = [];
  }

  bind(field, value) {
    // The driver serialises jsonb parameters itself; the cast tells Postgres the type.
    this.params.push(value);
    return this.def.fields[field] === "json" ? `$${this.params.length}::jsonb` : `$${this.params.length}`;
  }

  column(field) {
    if (!this.def.fields[field]) {
      throw Object.assign(new Error(`Unknown field "${field}" on ${this.def.name}`), { status: 400 });
    }
    return `"${field}"`;
  }

  /** Mongo-style filter, limited to the operators FleetIQ uses. */
  where(query = {}) {
    const parts = [];
    for (const [key, value] of Object.entries(query)) {
      if (key === "$and" || key === "$or") {
        const subs = value.map((q) => `(${this.where(q) || "TRUE"})`);
        parts.push(subs.length ? `(${subs.join(key === "$and" ? " AND " : " OR ")})` : key === "$and" ? "TRUE" : "FALSE");
        continue;
      }
      const col = this.column(key);
      const isOps = value && typeof value === "object" && !Array.isArray(value) && Object.keys(value).every((k) => k.startsWith("$"));
      if (!isOps) {
        parts.push(value === null || value === undefined ? `${col} IS NULL` : `${col} = ${this.bind(key, value)}`);
        continue;
      }
      for (const [op, v] of Object.entries(value)) {
        if (op === "$ne") {
          // Like MongoDB, $ne also matches records where the field is empty.
          parts.push(v === null ? `${col} IS NOT NULL` : `${col} IS DISTINCT FROM ${this.bind(key, v)}`);
        } else if (op === "$in" || op === "$nin") {
          if (!v.length) {
            parts.push(op === "$in" ? "FALSE" : "TRUE");
            continue;
          }
          const list = v.map((item) => this.bind(key, item)).join(", ");
          parts.push(op === "$in" ? `${col} IN (${list})` : `(${col} IS NULL OR ${col} NOT IN (${list}))`);
        } else if (OPS[op]) {
          parts.push(`${col} ${OPS[op]} ${this.bind(key, v)}`);
        } else {
          throw Object.assign(new Error(`Unsupported operator ${op}`), { status: 400 });
        }
      }
    }
    return parts.join(" AND ");
  }

  orderBy(sort) {
    if (!sort) return "";
    const desc = sort.startsWith("-");
    return ` ORDER BY ${this.column(desc ? sort.slice(1) : sort)} ${desc ? "DESC" : "ASC"} NULLS LAST`;
  }
}

// timestamptz and date come back as strings, the way Base44 returns them.
const toRecord = (row) => {
  if (!row) return row;
  const out = {};
  for (const [k, v] of Object.entries(row)) out[k] = v instanceof Date ? v.toISOString() : v;
  return out;
};

/** Read options in either SDK form: list("-created_date", 50) or list({ sort, limit }). */
const readOptions = (a, b) => (a && typeof a === "object" ? a : { sort: a, limit: b });

function entityRepo(sql, name, def, actor) {
  const table = `"${def.table}"`;

  const select = async (query, opts = {}) => {
    const qb = new QueryBuilder({ ...def, name });
    const where = qb.where(query);
    const limit = Math.min(Number(opts.limit) || MAX_ROWS, MAX_ROWS);
    const text = `SELECT * FROM ${table}${where ? ` WHERE ${where}` : ""}${qb.orderBy(opts.sort)} LIMIT ${limit}${
      opts.skip ? ` OFFSET ${Number(opts.skip)}` : ""
    }`;
    return (await sql.unsafe(text, qb.params)).map(toRecord);
  };

  const prepare = (data, { creating }) => {
    const row = {};
    for (const [field, value] of Object.entries(data || {})) {
      if (value === undefined) continue;
      new QueryBuilder({ ...def, name }).column(field); // rejects unknown fields
      row[field] = value;
    }
    if (creating) {
      row.id = row.id || newId();
      if (actor?.id && !row.created_by_id) row.created_by_id = actor.id;
      if (actor?.email && !row.created_by) row.created_by = actor.email;
    }
    return row;
  };

  const insert = async (rows) => {
    if (!rows.length) return [];
    const fields = Array.from(new Set(rows.flatMap((r) => Object.keys(r))));
    const qb = new QueryBuilder({ ...def, name });
    // A field missing from one row gets its column default, not NULL.
    const values = rows.map((r) => `(${fields.map((f) => (f in r ? qb.bind(f, r[f]) : "DEFAULT")).join(", ")})`);
    const text = `INSERT INTO ${table} (${fields.map((f) => `"${f}"`).join(", ")}) VALUES ${values.join(", ")} RETURNING *`;
    const out = (await sql.unsafe(text, qb.params)).map(toRecord);
    // RETURNING follows VALUES order for a single INSERT; map by id to be certain.
    const byId = new Map(out.map((r) => [r.id, r]));
    return rows.map((r) => byId.get(r.id));
  };

  return {
    list: (a, b) => select({}, readOptions(a, b)),
    filter: (query, a, b) => select(query, readOptions(a, b)),
    async get(id) {
      const [row] = await select({ id }, { limit: 1 });
      if (!row) throw Object.assign(new Error(`${name} ${id} not found`), { status: 404 });
      return row;
    },
    async create(data) {
      const [row] = await insert([prepare(data, { creating: true })]);
      return row;
    },
    bulkCreate: (list) => insert(list.map((d) => prepare(d, { creating: true }))),
    async update(id, patch) {
      const row = prepare(patch, { creating: false });
      delete row.id;
      const qb = new QueryBuilder({ ...def, name });
      const sets = Object.keys(row).map((f) => `"${f}" = ${qb.bind(f, row[f])}`);
      sets.push(`"updated_date" = now()`);
      qb.params.push(id);
      const [out] = await sql.unsafe(`UPDATE ${table} SET ${sets.join(", ")} WHERE "id" = $${qb.params.length} RETURNING *`, qb.params);
      if (!out) throw Object.assign(new Error(`${name} ${id} not found`), { status: 404 });
      return toRecord(out);
    },
    async updateMany(query, change) {
      const row = prepare(change?.$set || {}, { creating: false });
      const qb = new QueryBuilder({ ...def, name });
      const sets = Object.keys(row).map((f) => `"${f}" = ${qb.bind(f, row[f])}`);
      if (!sets.length) return { count: 0 };
      sets.push(`"updated_date" = now()`);
      const where = qb.where(query);
      const res = await sql.unsafe(`UPDATE ${table} SET ${sets.join(", ")}${where ? ` WHERE ${where}` : ""}`, qb.params);
      return { count: res.count };
    },
    async delete(id) {
      await sql.unsafe(`DELETE FROM ${table} WHERE "id" = $1`, [id]);
    },
  };
}

/**
 * `entities` for one request. `actor` is the signed-in user, stamped as creator on new
 * records the way Base44 does.
 */
export function createRepository(sql, actor = null) {
  const entities = {};
  for (const [name, def] of Object.entries(SCHEMA)) entities[name] = entityRepo(sql, name, def, actor);
  return { entities };
}
