#!/usr/bin/env node
/**
 * Load a Base44 snapshot into PostgreSQL, then check the copy row by row and KPI by KPI.
 *
 *   DATABASE_URL=postgres://...  node scripts/pg-import.mjs <snapshotDir> [--check-only]
 *
 * Safe to re-run: records are matched by their Base44 id and updated; nothing is deleted.
 * Run the migration (db/migrations) first. Exits with code 1 if anything does not match.
 */
import { connect } from "../src/server/db/client.js";
import { readSnapshot } from "../src/server/db/snapshot.js";
import { importSnapshot, prepareImport, reconcile } from "../src/server/db/import.js";

const [dir, flag] = process.argv.slice(2);
if (!dir) {
  console.error("Usage: node scripts/pg-import.mjs <snapshotDir> [--check-only]");
  process.exit(1);
}

const sql = connect(process.env.DATABASE_URL, { max: 1 });
try {
  const { manifest, data } = await readSnapshot(dir);
  const { rows, added } = flag === "--check-only" ? prepareImport(data) : await importSnapshot(sql, data, { source: { exported_at: manifest.exported_at, app_id: manifest.app_id } });
  const report = await reconcile(sql, rows, data);

  for (const [entity, r] of Object.entries(report.entities)) {
    console.log(`${r.ok ? "OK  " : "FAIL"} ${entity.padEnd(24)} snapshot ${r.snapshot}  postgres ${r.postgres}`);
    r.problems.forEach((p) => console.log(`       ${p}`));
    if (r.defaulted.length) console.log(`       not in Base44 for some rows, filled with the schema default: ${r.defaulted.join(", ")}`);
  }
  for (const k of report.kpis) {
    const pct = (v) => (v == null ? "-" : `${v}%`);
    console.log(`${k.ok ? "OK  " : "FAIL"} KPIs ${k.site}: availability ${pct(k.postgres.availability)}, utilisation ${pct(k.postgres.utilisation)}, scheduled ${k.postgres.scheduledHours} h` +
      ` (with the old LUNCH shift: ${pct(k.base44AsIs.availability)}, ${pct(k.base44AsIs.utilisation)}, ${k.base44AsIs.scheduledHours} h)`);
  }
  const addedIds = Object.entries(added).flatMap(([e, list]) => list.map((r) => `${e} "${r.name || r.description}"`));
  if (addedIds.length) console.log(`Added by the LUNCH mapping (kept if they already exist): ${addedIds.join(", ")}`);
  console.log(report.ok ? "\nReconcile passed." : "\nReconcile FAILED.");
  process.exitCode = report.ok ? 0 : 1;
} finally {
  await sql.end();
}
