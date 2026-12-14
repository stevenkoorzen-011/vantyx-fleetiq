import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { serviceData } from "@/server/data";
import { asArray, audit } from "@/lib/fleet-ops";

/**
 * Generic reads and admin writes for the pages that used to call the Base44 SDK from
 * the browser. Going through the server keeps one data path (Base44 or PostgreSQL),
 * enforces the same role rules the entity RLS had, and audits every admin change.
 */

// Who may read what, matching the entity RLS rules. Only entities the pages read.
const READ_ROLE = { DelayRecord: "user", ProceduralSchedule: "user", AuditLog: "admin" };

// Configuration entities: admin-only writes, as in the entity RLS rules.
const ADMIN_WRITE = new Set([
  "DelayCategory",
  "DelayCode",
  "Equipment",
  "EquipmentCategory",
  "KpiConfig",
  "ProceduralSchedule",
  "ShiftConfig",
  "Site",
]);

const PLATFORM_FIELDS = new Set(["id", "created_date", "updated_date", "created_by_id", "created_by", "is_sample", "company_id"]);

const allowed = (user, role) => role === "user" ? !!user : user?.role === "admin";
const forbidden = () => Object.assign(new Error("Forbidden"), { status: 403 });

export const listRecords = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .validator(
    z.object({
      entity: z.string(),
      query: z.record(z.string(), z.any()).optional(),
      sort: z.string().max(64).optional(),
      limit: z.number().int().min(1).max(500).optional(),
    })
  )
  .handler(async ({ data, context }) => {
    const role = READ_ROLE[data.entity];
    if (!role || !allowed(context.user, role)) throw forbidden();
    const svc = await serviceData(context);
    const res = await svc.entities[data.entity].filter(data.query || {}, { sort: data.sort, limit: data.limit || 100 });
    return { items: asArray(res) };
  });

export const saveRecord = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      entity: z.string(),
      id: z.string().optional(),
      data: z.record(z.string(), z.any()),
    })
  )
  .handler(async ({ data, context }) => {
    if (!ADMIN_WRITE.has(data.entity) || context.user?.role !== "admin") throw forbidden();
    const svc = await serviceData(context);
    const repo = svc.entities[data.entity];
    // Platform fields are never written from a form.
    const fields = Object.fromEntries(Object.entries(data.data).filter(([k]) => !PLATFORM_FIELDS.has(k)));
    const record = data.id ? await repo.update(data.id, fields) : await repo.create(fields);
    await audit(svc, context.user, {
      action: `${data.entity}.${data.id ? "updated" : "created"}`,
      entity_type: data.entity,
      entity_id: record?.id || data.id || "",
      machine_no: data.entity === "Equipment" ? record?.machine_no || fields.machine_no || "" : "",
      description: `${data.entity} ${data.id ? "updated" : "created"}`,
      metadata: { fields: Object.keys(fields) },
    });
    return record;
  });

/** Browser-side stand-in for `base44.entities.X`, routed through the server functions above. */
export const records = (entity) => ({
  filter: (query, opts = {}) => listRecords({ data: { entity, query, ...opts } }),
  list: (opts = {}) => listRecords({ data: { entity, ...opts } }),
  create: (fields) => saveRecord({ data: { entity, data: fields } }),
  update: (id, fields) => saveRecord({ data: { entity, id, data: fields } }),
});
