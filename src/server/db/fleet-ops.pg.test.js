/**
 * Runs the unchanged business logic in src/lib/fleet-ops.js against the PostgreSQL
 * repository, to prove the repository behaves like the Base44 entities for real flows.
 */
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { connect } from "./client.js";
import { createRepository } from "./repository.js";
import { loadFleet, runSchedules, syncEquipmentStatus } from "../../lib/fleet-ops.js";

const DB_URL = process.env.TEST_DATABASE_URL;
const MIGRATION = readFileSync(new URL("../../../db/migrations/001_init.sql", import.meta.url), "utf8");

describe.skipIf(!DB_URL)("fleet operations on PostgreSQL (needs TEST_DATABASE_URL)", () => {
  let sql;
  let svc;
  let dt1;
  let dt2;
  let breakdownCode;

  beforeAll(async () => {
    sql = connect(DB_URL, { max: 2 });
    await sql.unsafe("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
    await sql.unsafe(MIGRATION);
    svc = createRepository(sql, { id: "admin-1", email: "admin@example.com", full_name: "Admin" });
    const e = svc.entities;

    await e.Site.create({ code: "SITE-01", name: "Primary Plant" });
    await e.KpiConfig.create({ config_key: "SITE-01", site_code: "SITE-01" });
    await e.ShiftConfig.bulkCreate([
      { name: "Day Shift", code: "DAY", site_code: "SITE-01", start_time: "06:00", end_time: "18:00" },
      { name: "Night Shift", code: "NIGHT", site_code: "SITE-01", start_time: "18:00", end_time: "06:00", crosses_midnight: true },
    ]);
    await e.DelayCategory.bulkCreate([
      { code: "MECH", name: "Mechanical", mechanical: true, reporting_treatment: "availability_loss" },
      { code: "PROC", name: "Procedural" },
    ]);
    [breakdownCode] = await e.DelayCode.bulkCreate([
      { code: "MECH-BD", description: "Breakdown", delay_category_code: "MECH", main_category: "availability_loss" },
      { code: "PROC-TBT", description: "Toolbox Talk", delay_category_code: "PROC", main_category: "procedural" },
    ]);
    [dt1, dt2] = await e.Equipment.bulkCreate([
      { machine_no: "DT-01", category_code: "DT", category_name: "Dump Truck", site_code: "SITE-01" },
      { machine_no: "DT-02", category_code: "DT", category_name: "Dump Truck", site_code: "SITE-01" },
      { machine_no: "FL-01", category_code: "FL", category_name: "Front Loader", site_code: "SITE-01" },
    ]);
    const toolbox = (await e.DelayCode.filter({ code: "PROC-TBT" }))[0];
    await e.ProceduralSchedule.create({
      name: "Toolbox Talk",
      site_code: "SITE-01",
      delay_code_id: toolbox.id,
      start_time: "06:30",
      duration_minutes: 20,
      fleet_codes: ["DT"],
      recurrence: "daily",
    });
  });
  afterAll(() => sql?.end());

  it("loads the fleet for a site with its config and shifts", async () => {
    const fleet = await loadFleet(svc, "SITE-01");
    expect(fleet.site.code).toBe("SITE-01");
    expect(fleet.equipment).toHaveLength(3);
    expect(fleet.shifts.map((s) => s.code)).toEqual(["DAY", "NIGHT"]);
    expect(fleet.config.external_treatment).toBe("external_separate");
  });

  it("generates scheduled procedural delays once per machine, and is idempotent", async () => {
    const date = "2026-12-10T12:00:00Z"; // a past day, so 06:30 SAST has happened
    const first = await runSchedules(svc, { date, siteCode: "SITE-01", actor: { full_name: "Scheduler" } });
    expect(first).toMatchObject({ created: 2, skipped: 0 });
    const second = await runSchedules(svc, { date, siteCode: "SITE-01" });
    expect(second).toMatchObject({ created: 0, skipped: 2 });

    const recs = await svc.entities.DelayRecord.filter({ source: "scheduled" });
    expect(recs.map((r) => r.machine_no).sort()).toEqual(["DT-01", "DT-02"]);
    expect(recs[0]).toMatchObject({
      start_time: "2026-12-10T04:30:00.000Z", // 06:30 SAST
      end_time: "2026-12-10T04:50:00.000Z",
      status: "closed",
      main_category: "procedural",
    });
    expect(await svc.entities.AuditLog.filter({ action: "schedules.generated" })).toHaveLength(1);
  });

  it("derives live status from open bookings and production", async () => {
    await svc.entities.DelayRecord.create({
      equipment_id: dt1.id,
      machine_no: "DT-01",
      site_code: "SITE-01",
      delay_code_id: breakdownCode.id,
      delay_description: "Breakdown",
      main_category: "availability_loss",
      start_time: "2026-12-14T05:00:00.000Z",
      status: "open",
    });
    expect(await syncEquipmentStatus(svc, dt1.id)).toBe("breakdown");
    expect(await svc.entities.Equipment.get(dt1.id)).toMatchObject({ live_status: "breakdown", live_delay_reason: "Breakdown" });

    await svc.entities.ProductionSession.create({
      equipment_id: dt2.id,
      machine_no: "DT-02",
      operator_name: "J Smith",
      operator_number: "1001",
      start_time: "2026-12-14T05:00:00.000Z",
      status: "running",
    });
    expect(await syncEquipmentStatus(svc, dt2.id)).toBe("operating");
    expect(await svc.entities.Equipment.get(dt2.id)).toMatchObject({ operator_name: "J Smith", live_status: "operating" });
  });
});
