/**
 * The data store a server handler works on, as `{ entities, integrations? }`.
 *
 * FLEETIQ_DATA_BACKEND=postgres uses the PostgreSQL repository; anything else keeps
 * Base44 (service role) until cut-over. Callers must authenticate and authorise first:
 * both stores bypass per-user entity rules.
 */
export async function serviceData(context) {
  if (process.env.FLEETIQ_DATA_BACKEND === "postgres") {
    const [{ getSql }, { createRepository }] = await Promise.all([import("./db/client.js"), import("./db/repository.js")]);
    return createRepository(getSql(), context.user || null);
  }
  return context.getBase44().asServiceRole;
}
