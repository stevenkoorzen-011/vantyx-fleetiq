/**
 * Base44 snapshot → PostgreSQL import: exact copy, safe re-runs, the LUNCH mapping,
 * and checksum protection. Fixture rows copy the shape of real Base44 records.
 */
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { connect } from "./client.js";
import { importSnapshot, reconcile } from "./import.js";
import { readSnapshot, writeSnapshot } from "./snapshot.js";

const DB_URL = process.env.TEST_DATABASE_URL;
const MIGRATION = readFileSync(new URL("../../../db/migrations/001_init.sql", import.meta.url), "utf8");

const ts = "2026-12-14T04:54:23.637000"; // Base44 writes its own timestamps without a zone
const base = (id) => ({ id, created_date: ts, updated_date: ts, created_by_id: "6b1f75d5cd0da790926c2e11", is_sample: false });

const fixture = () => ({
  Site: [{ ...base("s1"), code: "SITE-01", name: "Primary Plant" }],
  KpiConfig: [{ ...base("k1"), config_key: "SITE-01", site_code: "SITE-01" }],
  ShiftConfig: [
    { ...base("sh1"), name: "Day Shift", code: "DAY", site_code: "SITE-01", start_time: "06:00", end_time: "18:00", crosses_midnight: false, active: true, sort_order: 1 },
    { ...base("sh2"), name: "Day shift", code: "LUNCH", site_code: "SITE-01", start_time: "11:30", end_time: "12:00", crosses_midnight: false, active: true, sort_order: 0 },
  ],
  DelayCategory: [{ ...base("c1"), code: "PROC", name: "Procedural" }],
  DelayCode: [
    { ...base("dc1"), code: "PROC-TBT", description: "Toolbox Talk", main_category: "procedural", delay_category_code: "PROC", availability_impact: true, utilisation_impact: true, reporting_treatment: "utilisation_loss", priority: 65, active: true },
  ],
  Equipment: [{ ...base("e1"), machine_no: "DT0101", site_code: "SITE-01", category_code: "DT" }],
  ProceduralSchedule: [
    { ...base("p1"), name: "Toolbox Talk", site_code: "SITE-01", delay_code_id: "dc1", delay_code: "PROC-TBT", fleet_codes: ["DT", "FL"], machine_ids: [], start_time: "06:30", duration_minutes: 20, recurrence: "daily", effective_from: null, active: true },
  ],
  DelayRecord: [
    {
      ...base("r1"), equipment_id: "e1", machine_no: "DT0101", site_code: "SITE-01", category_code: "DT",
      delay_code_id: "dc1", delay_code: "PROC-TBT", main_category: "procedural", reporting_treatment: "utilisation_loss",
      utilisation_impact: true, availability_impact: false, start_time: "2026-12-14T04:30:00.000Z", end_time: "2026-12-14T04:50:00.000Z",
      duration_minutes: 20, status: "closed", source: "scheduled", reclassified_at: null, confirmed: true,
    },
  ],
  AuditLog: [{ ...base("a1"), action: "delay.created", entity_type: "DelayRecord", metadata: { note: "x" } }],
});

describe.skipIf(!DB_URL)("Base44 snapshot import (needs TEST_DATABASE_URL)", () => {
  let sql;
  const count = async (table) => Number((await sql.unsafe(`SELECT count(*) FROM ${table}`))[0].count);

  beforeAll(async () => {
    sql = connect(DB_URL, { max: 2 });
    await sql.unsafe("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
    await sql.unsafe(MIGRATION);
  });
  afterAll(() => sql?.end());

  it("copies every row exactly, keeps ids and UTC timestamps", async () => {
    const data = fixture();
    const { rows } = await importSnapshot(sql, data);
    const report = await reconcile(sql, rows, data);
    expect(report, JSON.stringify(report, null, 1)).toMatchObject({ ok: true });
    expect(report.kpis).toHaveLength(1);
    expect(report.entities.Equipment.defaulted).toContain("live_status");
    const [site] = await sql`SELECT created_date FROM site WHERE id = 's1'`;
    expect(site.created_date.toISOString()).toBe("2026-12-14T04:54:23.637Z");
  });

  it("maps the LUNCH shift to a daily Lunch break schedule and switches the shift off", async () => {
    const [shift] = await sql`SELECT active FROM shift_config WHERE id = 'sh2'`;
    expect(shift.active).toBe(false);
    const [lunch] = await sql`SELECT * FROM procedural_schedule WHERE name = 'Lunch break'`;
    expect(lunch).toMatchObject({ site_code: "SITE-01", start_time: "11:30", duration_minutes: 30, recurrence: "daily", fleet_codes: ["DT", "FL"], delay_code: "PROC-LUN" });
    const [code] = await sql`SELECT * FROM delay_code WHERE id = ${lunch.delay_code_id}`;
    expect(code).toMatchObject({ description: "Lunch Break", main_category: "procedural", reporting_treatment: "utilisation_loss" });
  });

  it("is safe to re-run: no duplicates, Base44 changes flow in, app edits to the lunch schedule survive", async () => {
    await sql`UPDATE procedural_schedule SET start_time = '12:00' WHERE name = 'Lunch break'`;
    const data = fixture();
    data.DelayRecord[0].comments = "edited in Base44";
    const { rows } = await importSnapshot(sql, data);
    expect((await reconcile(sql, rows, data)).ok).toBe(true);
    expect(await count("delay_record")).toBe(1);
    expect(await count("procedural_schedule")).toBe(2);
    expect(await count("delay_code")).toBe(2);
    expect(await count("audit_log")).toBe(3); // the snapshot's own entry + one per import run
    const [lunch] = await sql`SELECT start_time FROM procedural_schedule WHERE name = 'Lunch break'`;
    expect(lunch.start_time).toBe("12:00");
  });

  it("reports a row that differs", async () => {
    await sql`UPDATE delay_record SET duration_minutes = 99 WHERE id = 'r1'`;
    const data = fixture();
    const report = await reconcile(sql, (await import("./import.js")).prepareImport(data).rows, data);
    expect(report.ok).toBe(false);
    expect(report.entities.DelayRecord.problems[0]).toMatch(/duration_minutes/);
  });

  it("refuses fields the schema does not know, and writes nothing", async () => {
    const data = fixture();
    data.Site[0].surprise = 1;
    data.Site[0].name = "Should not be written";
    await expect(importSnapshot(sql, data)).rejects.toThrow(/surprise/);
    const [site] = await sql`SELECT name FROM site WHERE id = 's1'`;
    expect(site.name).toBe("Primary Plant");
  });
});

describe("snapshot files", () => {
  it("round-trips and rejects a changed file", async () => {
    const dir = await mkdtemp(join(tmpdir(), "fleetiq-snap-"));
    await writeSnapshot(dir, fixture(), { app_id: "test" });
    const { data } = await readSnapshot(dir);
    expect(data.DelayRecord[0].id).toBe("r1");
    const file = join(dir, "Site.json");
    await writeFile(file, (await readFile(file, "utf8")).replace("Primary", "Changed"));
    await expect(readSnapshot(dir)).rejects.toThrow(/checksum/);
  });
});
