import { describe, expect, it } from "vitest";
import { computeKpis } from "./fleet-engine";

// One 12-hour day shift on 14 Dec 2026, 06:00-18:00 SAST (04:00-16:00 UTC).
const FROM = new Date("2026-12-14T04:00:00Z");
const TO = new Date("2026-12-14T16:00:00Z");
const at = (hhmm) => `2026-12-14T${hhmm}:00Z`; // UTC wall time

const machine = (id, extra = {}) => ({
  id,
  machine_no: id,
  category_code: "DT",
  category_name: "Dump Truck",
  lifecycle_status: "active",
  live_status: "available",
  ...extra,
});
const rec = (main_category, start, end, extra = {}) => ({
  equipment_id: "DT-01",
  main_category,
  start_time: at(start),
  end_time: end ? at(end) : undefined,
  ...extra,
});

function kpis(records, { equipment = [machine("DT-01")], config = {}, shifts = [], now = TO } = {}) {
  return computeKpis({ records, equipment, period: { from: FROM, to: TO, label: "Day" }, config, shifts, now });
}

describe("KPI engine: behaviour preserved from Base44", () => {
  it("3 h breakdown in a 12 h shift gives 75% availability, 100% utilisation", () => {
    const r = kpis([rec("availability_loss", "06:00", "09:00")]);
    expect(r.kpis.availability).toBe(75);
    expect(r.kpis.utilisation).toBe(100);
    expect(r.calculation.availabilityLossHours).toBe(3);
    expect(r.reliability).toMatchObject({ breakdownCount: 1, mttr: 3, mtbf: 9 });
  });

  it("overlapping breakdown bookings are merged for availability", () => {
    const r = kpis([rec("availability_loss", "06:00", "09:00"), rec("availability_loss", "07:00", "08:00")]);
    expect(r.kpis.availability).toBe(75);
    expect(r.calculation.availabilityLossHours).toBe(3);
  });

  it("3 h operational delay is utilisation loss only", () => {
    const r = kpis([rec("utilisation_loss", "06:00", "09:00")]);
    expect(r.kpis.availability).toBe(100);
    expect(r.kpis.utilisation).toBe(75);
  });

  it("external influence is reported separately by default", () => {
    const r = kpis([rec("external_influence", "06:00", "09:00")]);
    expect(r.kpis.availability).toBe(100);
    expect(r.kpis.utilisation).toBe(100);
    expect(r.kpis.externalHours).toBe(3);
  });

  it("external influence can be configured as availability loss or excluded", () => {
    const records = [rec("external_influence", "06:00", "09:00")];
    expect(kpis(records, { config: { external_treatment: "availability_loss" } }).kpis.availability).toBe(75);
    expect(kpis(records, { config: { external_treatment: "exclude" } }).kpis.externalHours).toBe(0);
  });

  it("procedural delays are utilisation loss unless excluded", () => {
    const records = [rec("procedural", "06:00", "07:12")];
    expect(kpis(records).kpis.utilisation).toBe(90);
    expect(kpis(records, { config: { procedural_treatment: "exclude" } }).kpis.utilisation).toBe(100);
  });

  it("planned maintenance can be excluded from availability", () => {
    const records = [rec("availability_loss", "06:00", "09:00", { scheduled: true })];
    expect(kpis(records).kpis.availability).toBe(75);
    expect(kpis(records, { config: { planned_maintenance_treatment: "exclude" } }).kpis.availability).toBe(100);
  });

  it("an open booking runs until now and is clipped to the window", () => {
    const r = kpis([rec("availability_loss", "02:00")], { now: new Date(at("07:00")) });
    expect(r.calculation.availabilityLossHours).toBe(3);
  });

  it("inactive and excluded machines are left out of the fleet figures", () => {
    const equipment = [
      machine("DT-01"),
      machine("DT-02", { lifecycle_status: "inactive", live_status: "inactive" }),
      machine("DT-03", { reporting_include: false }),
    ];
    const r = kpis([rec("availability_loss", "06:00", "09:00")], { equipment });
    expect(r.calculation.machineCount).toBe(1);
    expect(r.kpis.availability).toBe(75);
  });

  it("fleet availability is weighted across machines", () => {
    const equipment = [machine("DT-01"), machine("DT-02")];
    const r = kpis([rec("availability_loss", "06:00", "12:00")], { equipment });
    expect(r.kpis.availability).toBe(75); // 6 h lost of 24 machine-hours
  });

  it("live counts: only a breakdown removes mechanical availability", () => {
    const equipment = [
      machine("A", { live_status: "operating" }),
      machine("B", { live_status: "breakdown" }),
      machine("C", { live_status: "delay" }),
      machine("D", { live_status: "external" }),
    ];
    const r = kpis([], { equipment });
    expect(r.kpis).toMatchObject({ totalFleet: 4, breakdown: 1, mechanicallyAvailable: 3, operating: 1 });
  });
});

describe("KPI engine: defects fixed during migration (approved 14 Dec 2026)", () => {
  it("a delay that overlaps a breakdown does not reduce utilisation twice", () => {
    // Base44 version returned 66.7%: the 3 h delay was counted while the machine was already down.
    const r = kpis([rec("availability_loss", "06:00", "09:00"), rec("utilisation_loss", "06:00", "09:00")]);
    expect(r.kpis.availability).toBe(75);
    expect(r.kpis.utilisation).toBe(100);
    expect(r.calculation.utilisationLossHours).toBe(0);
  });

  it("only the part of a delay outside the breakdown counts as utilisation loss", () => {
    const r = kpis([rec("availability_loss", "06:00", "09:00"), rec("utilisation_loss", "08:00", "10:00")]);
    expect(r.calculation.utilisationLossHours).toBe(1);
    expect(r.kpis.utilisation).toBe(88.9); // 8 h used of 9 h available
  });

  it("overlapping breakdown bookings count as one breakdown for MTTR and MTBF", () => {
    // Base44 version returned MTTR 1.5 h (two breakdowns).
    const r = kpis([rec("availability_loss", "06:00", "09:00"), rec("availability_loss", "07:00", "08:00")]);
    expect(r.reliability).toMatchObject({ breakdownCount: 1, mttr: 3, mtbf: 9 });
    expect(r.machineRows[0].breakdowns).toBe(1);
  });

  it("separate breakdowns are still counted separately", () => {
    const r = kpis([rec("availability_loss", "06:00", "07:00"), rec("availability_loss", "10:00", "12:00")]);
    expect(r.reliability).toMatchObject({ breakdownCount: 2, mttr: 1.5 });
  });
});
