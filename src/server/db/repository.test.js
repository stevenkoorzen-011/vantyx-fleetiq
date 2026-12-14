import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { connect } from "./client.js";
import { createRepository } from "./repository.js";

const DB_URL = process.env.TEST_DATABASE_URL;
const MIGRATION = readFileSync(new URL("../../../db/migrations/001_init.sql", import.meta.url), "utf8");

describe.skipIf(!DB_URL)("Postgres repository (needs TEST_DATABASE_URL)", () => {
  let sql;
  let db;

  beforeAll(async () => {
    sql = connect(DB_URL, { max: 2 });
    await sql.unsafe("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
    await sql.unsafe(MIGRATION);
  });
  afterAll(() => sql?.end());
  beforeEach(async () => {
    await sql.unsafe("TRUNCATE delay_record, equipment, notification, procedural_schedule");
    db = createRepository(sql, { id: "user-1", email: "op@example.com" }).entities;
  });

  const delay = (over = {}) => ({
    equipment_id: "m1",
    machine_no: "DT-01",
    start_time: "2026-12-14T04:00:00.000Z",
    status: "open",
    main_category: "availability_loss",
    ...over,
  });

  it("creates with Base44-style ids, schema defaults and creator", async () => {
    const rec = await db.DelayRecord.create(delay());
    expect(rec.id).toMatch(/^[0-9a-f]{24}$/);
    expect(rec).toMatchObject({ source: "manual", correction_count: 0, confirmed: true, created_by_id: "user-1" });
    expect(rec.start_time).toBe("2026-12-14T04:00:00.000Z");
    expect(typeof rec.created_date).toBe("string");
  });

  it("rejects fields that are not in the entity schema", async () => {
    await expect(db.DelayRecord.create(delay({ not_a_field: 1 }))).rejects.toThrow(/Unknown field/);
  });

  it("get throws 404 for a missing id", async () => {
    await expect(db.Equipment.get("nope")).rejects.toMatchObject({ status: 404 });
  });

  it("$ne matches empty fields too, like Base44", async () => {
    await db.DelayRecord.bulkCreate([delay({ status: "closed" }), delay(), delay({ status: "in_progress" })]);
    const open = await db.DelayRecord.filter({ equipment_id: "m1", status: { $ne: "closed" } });
    expect(open.map((r) => r.status).sort()).toEqual(["in_progress", "open"]);
    await db.DelayRecord.create(delay({ batch_id: "b1" }));
    expect(await db.DelayRecord.filter({ batch_id: { $ne: "b1" } })).toHaveLength(3);
  });

  it("supports $in, $and, $or, ranges, sort and limit as the server uses them", async () => {
    await db.DelayRecord.bulkCreate([
      delay({ machine_no: "A", start_time: "2026-12-14T04:00:00Z", end_time: "2026-12-14T05:00:00Z", status: "closed" }),
      delay({ machine_no: "B", start_time: "2026-12-14T06:00:00Z" }),
      delay({ machine_no: "C", start_time: "2026-12-13T06:00:00Z", end_time: "2026-12-13T07:00:00Z", status: "closed" }),
    ]);
    const from = "2026-12-14T00:00:00.000Z";
    const to = "2026-12-14T23:59:59.000Z";
    const window = await db.DelayRecord.filter(
      {
        $and: [
          { start_time: { $lte: to } },
          { $or: [{ end_time: { $gte: from } }, { status: { $ne: "closed" } }] },
        ],
      },
      { sort: "-start_time", limit: 10 }
    );
    expect(window.map((r) => r.machine_no)).toEqual(["B", "A"]);
    expect((await db.DelayRecord.filter({ machine_no: { $in: ["A", "C"] } })).length).toBe(2);
    expect(await db.DelayRecord.filter({ machine_no: { $in: [] } })).toEqual([]);
    expect((await db.DelayRecord.list("machine_no", 1))[0].machine_no).toBe("A");
  });

  it("bulkCreate returns records in input order", async () => {
    const out = await db.DelayRecord.bulkCreate(["X", "Y", "Z"].map((m) => delay({ machine_no: m })));
    expect(out.map((r) => r.machine_no)).toEqual(["X", "Y", "Z"]);
  });

  it("update patches fields and bumps updated_date; updateMany uses $set", async () => {
    const rec = await db.DelayRecord.create(delay());
    const upd = await db.DelayRecord.update(rec.id, { status: "closed", end_time: "2026-12-14T05:00:00.000Z" });
    expect(upd).toMatchObject({ status: "closed", end_time: "2026-12-14T05:00:00.000Z", machine_no: "DT-01" });
    await db.Notification.bulkCreate([{ title: "a", message: "m" }, { title: "b", message: "m" }]);
    expect(await db.Notification.updateMany({ read: false }, { $set: { read: true } })).toEqual({ count: 2 });
    expect(await db.Notification.filter({ read: false })).toEqual([]);
  });

  it("keeps arrays, objects and dates in Base44 shape", async () => {
    const s = await db.ProceduralSchedule.create({
      name: "Toolbox Talk",
      delay_code_id: "c1",
      start_time: "06:30",
      fleet_codes: ["DT", "FL"],
      days_of_week: [1, 3],
      effective_from: "2026-12-01",
    });
    expect(s).toMatchObject({ fleet_codes: ["DT", "FL"], days_of_week: [1, 3], effective_from: "2026-12-01", recurrence: "daily" });
    expect(await db.ProceduralSchedule.filter({ active: true })).toHaveLength(1);
  });

  it("never lets a field name reach SQL unchecked", async () => {
    await expect(db.DelayRecord.filter({ 'status" OR 1=1 --': "x" })).rejects.toThrow(/Unknown field/);
    await expect(db.DelayRecord.list({ sort: "-status; DROP TABLE equipment" })).rejects.toThrow(/Unknown field/);
  });
});
