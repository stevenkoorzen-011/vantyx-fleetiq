/**
 * Load a Base44 snapshot into PostgreSQL and prove the copy is exact.
 *
 * - Base44 ids and dates are kept, so links between records still hold.
 * - Re-running is safe: rows are matched by id and updated, nothing is ever deleted.
 * - The SITE-01 "LUNCH" shift becomes a daily "Lunch break" procedural schedule
 *   (Stephan, 14 Dec 2026). The shift row is kept but switched off, so it no longer
 *   counts as a shift. Rows this mapping adds are only inserted when missing, so
 *   edits made later in the app survive a re-import.
 */
import { createHash } from "node:crypto";
import { SCHEMA } from "./schema.gen.js";
import { computeKpis } from "../../lib/fleet-engine.js";

const BATCH = 500;
const LUNCH_SHIFT_CODE = "LUNCH";
const LUNCH_DELAY_CODE = "PROC-LUN";

// Same id every run, so the mapping never adds a second copy.
const stableId = (key) => createHash("sha256").update(`fleetiq-migration:${key}`).digest("hex").slice(0, 24);

// Base44 writes its own timestamps without a zone; they are UTC.
const asUtc = (v) => (typeof v === "string" && /T\d\d:\d\d(:\d\d(\.\d+)?)?$/.test(v) ? `${v}Z` : v);

function toColumns(entity, row) {
  const def = SCHEMA[entity];
  const unknown = Object.keys(row).filter((k) => !def.fields[k]);
  if (unknown.length) throw new Error(`${entity} ${row.id}: fields not in the schema: ${unknown.join(", ")}`);
  const out = {};
  for (const [k, v] of Object.entries(row)) out[k] = def.fields[k] === "datetime" ? asUtc(v) : v;
  return out;
}

async function upsert(sql, entity, rows, { keepExisting = false } = {}) {
  const def = SCHEMA[entity];
  for (let i = 0; i < rows.length; i += BATCH) {
    const batch = rows.slice(i, i + BATCH).map((r) => toColumns(entity, r));
    const fields = Array.from(new Set(batch.flatMap((r) => Object.keys(r))));
    const params = [];
    const bind = (f, v) => {
      params.push(v);
      return def.fields[f] === "json" ? `$${params.length}::jsonb` : `$${params.length}`;
    };
    const values = batch.map((r) => `(${fields.map((f) => (f in r ? bind(f, r[f]) : "DEFAULT")).join(", ")})`);
    const cols = fields.map((f) => `"${f}"`).join(", ");
    const onConflict = keepExisting
      ? "DO NOTHING"
      : `DO UPDATE SET ${fields.filter((f) => f !== "id").map((f) => `"${f}" = EXCLUDED."${f}"`).join(", ")}`;
    await sql.unsafe(`INSERT INTO ${def.table} (${cols}) VALUES ${values.join(", ")} ON CONFLICT (id) ${onConflict}`, params);
  }
}

const minutesBetween = (start, end) => {
  const [sh, sm] = start.split(":").map(Number);
  const [eh, em] = end.split(":").map(Number);
  const d = eh * 60 + em - (sh * 60 + sm);
  return d > 0 ? d : d + 1440;
};

/**
 * The rows to write: the snapshot with the LUNCH shift switched off (`rows`), plus the
 * lunch delay code and schedules the mapping adds (`added`).
 */
export function prepareImport(data) {
  const rows = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v.map((r) => ({ ...r }))]));
  const added = { DelayCode: [], ProceduralSchedule: [] };
  const lunchShifts = (rows.ShiftConfig || []).filter((s) => s.code === LUNCH_SHIFT_CODE);
  if (!lunchShifts.length) return { rows, added };

  const codes = rows.DelayCode || [];
  let lunchCode = codes.find((c) => c.code === LUNCH_DELAY_CODE);
  if (!lunchCode) {
    const template = codes.find((c) => c.code === "PROC-TBT") || {};
    lunchCode = {
      main_category: "procedural",
      subcategory: "Procedural",
      delay_category_code: "PROC",
      delay_category_name: "Procedural",
      availability_impact: template.availability_impact ?? true,
      utilisation_impact: template.utilisation_impact ?? true,
      external_flag: false,
      scheduled: true,
      reporting_treatment: template.reporting_treatment ?? "utilisation_loss",
      priority: template.priority ?? 65,
      id: stableId("delay-code:lunch"),
      code: LUNCH_DELAY_CODE,
      description: "Lunch Break",
      department: "Mining Operations",
      default_duration_minutes: 0,
      active: true,
      is_sample: false,
    };
    added.DelayCode.push(lunchCode);
  }

  for (const shift of lunchShifts) {
    const toolbox = (rows.ProceduralSchedule || []).find((p) => p.site_code === shift.site_code && p.delay_code === "PROC-TBT");
    const fleetCodes = toolbox?.fleet_codes?.length
      ? toolbox.fleet_codes
      : Array.from(new Set((rows.Equipment || []).filter((e) => e.site_code === shift.site_code).map((e) => e.category_code).filter(Boolean)));
    added.ProceduralSchedule.push({
      id: stableId(`schedule:lunch:${shift.id}`),
      name: "Lunch break",
      site_code: shift.site_code,
      delay_code_id: lunchCode.id,
      delay_code: lunchCode.code,
      delay_description: lunchCode.description,
      fleet_codes: fleetCodes,
      machine_ids: [],
      excluded_machine_ids: [],
      start_time: shift.start_time,
      duration_minutes: minutesBetween(shift.start_time, shift.end_time),
      recurrence: "daily",
      days_of_week: [],
      shifts: [],
      require_confirmation: false,
      active: true,
      department: "Mining Operations",
      is_sample: false,
    });
    shift.active = false;
  }
  return { rows, added };
}

/** Write a snapshot into PostgreSQL in one transaction. */
export async function importSnapshot(sql, data, { source = {} } = {}) {
  const unknown = Object.keys(data).filter((e) => !SCHEMA[e]);
  if (unknown.length) throw new Error(`Snapshot has entities this app does not know: ${unknown.join(", ")}`);
  const { rows, added } = prepareImport(data);

  await sql.begin(async (tx) => {
    for (const [entity, list] of Object.entries(rows)) await upsert(tx, entity, list);
    for (const [entity, list] of Object.entries(added)) await upsert(tx, entity, list, { keepExisting: true });
    await upsert(tx, "AuditLog", [
      {
        id: stableId(`audit:import:${source.exported_at || "unknown"}:${Date.now()}`),
        action: "migration.imported",
        entity_type: "Migration",
        description: `Imported Base44 snapshot taken ${source.exported_at || "at an unknown time"}`,
        actor_name: "Migration script",
        metadata: {
          counts: Object.fromEntries(Object.entries(rows).map(([k, v]) => [k, v.length])),
          added: Object.fromEntries(Object.entries(added).map(([k, v]) => [k, v.map((r) => r.id)])),
          source,
        },
      },
    ]);
  });
  return { rows, added };
}

// ---------- reconcile ----------

function same(type, a, b) {
  if (a === undefined) return true; // missing in the snapshot: the column default applies
  if (a === null || b === null) return a === b || ((a === null || a === "") && (b === null || b === ""));
  if (type === "datetime") return Date.parse(asUtc(a)) === new Date(b).getTime();
  if (type === "json") return JSON.stringify(a) === JSON.stringify(b);
  return a === b;
}

const plain = (row) => Object.fromEntries(Object.entries(row).map(([k, v]) => [k, v instanceof Date ? v.toISOString() : v]));

async function readBack(sql, entity, ids) {
  if (!ids.length) return [];
  return (await sql.unsafe(`SELECT * FROM ${SCHEMA[entity].table} WHERE id = ANY($1::text[])`, [ids])).map(plain);
}

function kpiFor(data, site) {
  const records = (data.DelayRecord || []).filter((r) => r.site_code === site);
  if (!records.length) return null;
  const times = records.flatMap((r) => [r.start_time, r.end_time]).filter(Boolean).map((t) => Date.parse(asUtc(t)));
  const period = { from: new Date(Math.min(...times)), to: new Date(Math.max(...times)), label: "Imported range" };
  const result = computeKpis({
    records,
    equipment: (data.Equipment || []).filter((e) => e.site_code === site),
    period,
    config: (data.KpiConfig || []).find((c) => c.site_code === site),
    shifts: (data.ShiftConfig || []).filter((s) => s.site_code === site && s.active !== false),
    delayCategories: data.DelayCategory || [],
    now: period.to,
  });
  return { kpis: result.kpis, calculation: result.calculation, machineRows: result.machineRows, period: result.period };
}

/**
 * Compare every imported row, field by field, with what PostgreSQL holds, then run the
 * KPI engine on both copies. `ok` is true only when nothing differs.
 */
export async function reconcile(sql, rows, original = rows) {
  const entities = {};
  const fromDb = {};
  for (const [entity, list] of Object.entries(rows)) {
    const def = SCHEMA[entity];
    const db = await readBack(sql, entity, list.map((r) => r.id));
    const byId = new Map(db.map((r) => [r.id, r]));
    const problems = [];
    const defaulted = new Set();
    // The KPI check reads the Postgres copy of the fields the snapshot had, so it tests the copy itself.
    fromDb[entity] = list.filter((r) => byId.has(r.id)).map((r) => Object.fromEntries(Object.keys(r).map((f) => [f, byId.get(r.id)[f]])));
    for (const r of list) {
      const got = byId.get(r.id);
      if (!got) {
        problems.push(`${r.id}: missing`);
        continue;
      }
      Object.keys(def.fields).forEach((f) => !(f in r) && got[f] !== null && defaulted.add(f));
      const diff = Object.keys(r).filter((f) => !same(def.fields[f], r[f], got[f]));
      if (diff.length) problems.push(`${r.id}: ${diff.join(", ")} differ`);
    }
    entities[entity] = { snapshot: list.length, postgres: db.length, ok: !problems.length, problems: problems.slice(0, 10), defaulted: [...defaulted].sort() };
  }

  const sites = Array.from(new Set((rows.DelayRecord || []).map((r) => r.site_code))).sort();
  const kpis = sites.map((site) => {
    const expected = kpiFor(rows, site);
    const actual = kpiFor(fromDb, site);
    const before = kpiFor(original, site);
    return {
      site,
      ok: JSON.stringify(expected) === JSON.stringify(actual),
      postgres: { availability: actual?.kpis.availability, utilisation: actual?.kpis.utilisation, scheduledHours: actual?.calculation.scheduledHours },
      base44AsIs: { availability: before?.kpis.availability, utilisation: before?.kpis.utilisation, scheduledHours: before?.calculation.scheduledHours },
    };
  });

  const ok = Object.values(entities).every((e) => e.ok) && kpis.every((k) => k.ok);
  return { ok, entities, kpis };
}
