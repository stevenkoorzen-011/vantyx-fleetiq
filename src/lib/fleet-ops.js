/**
 * Shared operational helpers used by both the app's server functions and the
 * scheduled workflow route, so schedule generation has a single implementation.
 */
import { DEFAULT_CONFIG } from "./fleet-engine";
import { resolveShift, zonedParts, fromZoned, DEFAULT_TIMEZONE } from "./shift";

export const asArray = (res) => (Array.isArray(res) ? res : res?.items || []);
export const nowIso = () => new Date().toISOString();
export const minutesBetween = (a, b) => Math.max(0, Math.round((Date.parse(b) - Date.parse(a)) / 60000));

export async function loadFleet(svc, siteCode) {
  const [sitesRes, configsRes, shiftsRes, categoriesRes, codesRes, delayCatsRes, equipmentRes] = await Promise.all([
    svc.entities.Site.list(),
    svc.entities.KpiConfig.list(),
    svc.entities.ShiftConfig.list(),
    svc.entities.EquipmentCategory.list(),
    svc.entities.DelayCode.list(),
    svc.entities.DelayCategory.list(),
    svc.entities.Equipment.list({ sort: "machine_no", limit: 500 }),
  ]);

  const sites = asArray(sitesRes)
    .filter((s) => s.active !== false)
    .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
  const site = sites.find((s) => s.code === siteCode) || sites[0] || null;
  const code = site?.code;

  const shifts = asArray(shiftsRes)
    .filter((s) => s.active !== false && (!code || !s.site_code || s.site_code === code))
    .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));

  const config =
    asArray(configsRes).find((c) => c.site_code === code) ||
    asArray(configsRes)[0] || { ...DEFAULT_CONFIG, site_code: code };

  const equipment = asArray(equipmentRes).filter((e) => !code || !e.site_code || e.site_code === code);
  const categories = asArray(categoriesRes).sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
  const delayCategories = asArray(delayCatsRes).sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
  const catOrder = new Map(delayCategories.map((c, i) => [c.code, i]));
  const delayCodes = asArray(codesRes).sort(
    (a, b) =>
      (catOrder.get(a.delay_category_code) ?? 99) - (catOrder.get(b.delay_category_code) ?? 99) ||
      (b.priority || 0) - (a.priority || 0) ||
      (a.description || "").localeCompare(b.description || "")
  );

  return {
    sites,
    site,
    config: { ...DEFAULT_CONFIG, ...config },
    shifts,
    categories,
    delayCategories,
    delayCodes,
    equipment,
  };
}

function priorityStatus(openRecords, inProduction) {
  if (openRecords.some((r) => r.main_category === "availability_loss")) return "breakdown";
  if (openRecords.some((r) => r.main_category === "external_influence")) return "external";
  if (openRecords.some((r) => r.main_category === "utilisation_loss" || r.main_category === "procedural"))
    return "delay";
  // A machine only counts as operating while an operator has it in production.
  return inProduction ? "operating" : "available";
}

export async function syncEquipmentStatus(svc, equipmentId) {
  const [openRes, sessionRes] = await Promise.all([
    svc.entities.DelayRecord.filter({ equipment_id: equipmentId, status: { $ne: "closed" } }, { limit: 20 }),
    svc.entities.ProductionSession.filter({ equipment_id: equipmentId, status: "running" }, { limit: 1 }),
  ]);
  const open = asArray(openRes);
  const session = asArray(sessionRes)[0] || null;
  const status = priorityStatus(open, !!session);
  const primary =
    open.find((r) => r.main_category === "availability_loss") ||
    open.find((r) => r.main_category === "external_influence") ||
    open[0] ||
    null;
  await svc.entities.Equipment.update(equipmentId, {
    live_status: status,
    live_delay_reason: primary ? primary.delay_description : "",
    live_delay_start: primary ? primary.start_time : "",
    current_delay_id: primary ? primary.id : "",
    ...(session
      ? {
          operator_name: session.operator_name || "",
          operator_number: session.operator_number || "",
          production_start: session.start_time || "",
          current_session_id: session.id,
        }
      : {}),
  });
  return status;
}

export async function audit(svc, user, payload) {
  await svc.entities.AuditLog.create({
    actor_name: user?.full_name || user?.email || "Unknown",
    actor_email: user?.email || "",
    ...payload,
  });
}

function isDue(schedule, date) {
  if (schedule.active === false) return false;
  const iso = date.toISOString().slice(0, 10);
  if (schedule.effective_from && iso < schedule.effective_from) return false;
  if (schedule.effective_to && iso > schedule.effective_to) return false;
  const weekday = date.getDay();
  switch (schedule.recurrence) {
    case "weekly":
    case "selected_days":
      return (schedule.days_of_week || []).includes(weekday);
    case "monthly":
      return date.getDate() === 1;
    default:
      return true;
  }
}

/** Generates every due procedural delay for one day. Idempotent per machine/code/start time. */
export async function runSchedules(svc, { date, siteCode, actor } = {}) {
  const fleet = await loadFleet(svc, siteCode);
  const site = fleet.site?.code;
  const target = date ? new Date(date) : new Date();

  const schedules = asArray(await svc.entities.ProceduralSchedule.filter({ active: true }, { limit: 200 })).filter(
    (s) => !s.site_code || s.site_code === site
  );

  const tz = fleet.config.timezone || DEFAULT_TIMEZONE;
  const dp = zonedParts(target, tz);
  const dayStart = fromZoned({ ...dp, hour: 0, minute: 0 }, tz);
  const dayEnd = new Date(dayStart.getTime() + 86400000 - 1);

  const existing = asArray(
    await svc.entities.DelayRecord.filter(
      {
        site_code: site,
        source: "scheduled",
        start_time: { $gte: dayStart.toISOString(), $lte: dayEnd.toISOString() },
      },
      { limit: 1000 }
    )
  );

  let created = 0;
  let skipped = 0;

  for (const schedule of schedules) {
    if (!isDue(schedule, target)) continue;
    const code = fleet.delayCodes.find((c) => c.id === schedule.delay_code_id);
    if (!code) continue;

    const times = [];
    if (schedule.recurrence === "every_shift") {
      const shiftList = (schedule.shifts && schedule.shifts.length
        ? fleet.shifts.filter((s) => schedule.shifts.includes(s.code))
        : fleet.shifts
      ).filter(Boolean);
      (shiftList.length ? shiftList : [{ start_time: schedule.start_time }]).forEach((s) => {
        const [h, m] = (s.start_time || schedule.start_time).split(":").map(Number);
        times.push(fromZoned({ ...dp, hour: h || 0, minute: m || 0 }, tz));
      });
    } else {
      const [h, m] = (schedule.start_time || "06:00").split(":").map(Number);
      times.push(fromZoned({ ...dp, hour: h || 0, minute: m || 0 }, tz));
    }

    const targets = fleet.equipment.filter((e) => {
      if (e.lifecycle_status === "inactive") return false;
      if ((schedule.excluded_machine_ids || []).includes(e.id)) return false;
      if ((schedule.machine_ids || []).length) return schedule.machine_ids.includes(e.id);
      if ((schedule.fleet_codes || []).length) return schedule.fleet_codes.includes(e.category_code);
      return false;
    });

    for (const when of times) {
      // Never book a procedural delay that has not started yet.
      if (when.getTime() > Date.now()) continue;
      const startIso = when.toISOString();
      const endIso = new Date(when.getTime() + (schedule.duration_minutes || 30) * 60000).toISOString();
      const shift = resolveShift(when, fleet.shifts, tz);
      for (const machine of targets) {
        const duplicate = existing.find(
          (r) => r.equipment_id === machine.id && r.delay_code_id === code.id && r.start_time === startIso
        );
        if (duplicate) {
          skipped += 1;
          continue;
        }
        const record = await svc.entities.DelayRecord.create({
          equipment_id: machine.id,
          machine_no: machine.machine_no,
          site_code: machine.site_code || site,
          category_code: machine.category_code,
          category_name: machine.category_name,
          delay_category_code: code.delay_category_code || "",
          delay_category_name: code.delay_category_name || code.subcategory || "",
          delay_code_id: code.id,
          delay_code: code.code,
          delay_description: code.description,
          main_category: "procedural",
          subcategory: code.subcategory || "",
          department: schedule.department || code.department || "",
          availability_impact: false,
          utilisation_impact: true,
          external_flag: false,
          scheduled: true,
          reporting_treatment: "utilisation_loss",
          start_time: startIso,
          end_time: endIso,
          duration_minutes: schedule.duration_minutes || 30,
          status: schedule.require_confirmation ? "open" : "closed",
          shift_name: shift?.name || "",
          shift_code: shift?.code || "",
          comments: `Auto-generated from schedule: ${schedule.name}`,
          source: "scheduled",
          booked_by_name: "Scheduler",
          confirmed: !schedule.require_confirmation,
        });
        existing.push(record);
        created += 1;
      }
    }

    await svc.entities.ProceduralSchedule.update(schedule.id, {
      last_generated_date: new Date(target).toISOString().slice(0, 10),
    });
  }

  if (created > 0) {
    await audit(svc, actor, {
      action: "schedules.generated",
      entity_type: "ProceduralSchedule",
      description: `${created} procedural delays generated for ${new Date(target).toDateString()}`,
    });
  }

  return { ok: true, created, skipped, scheduleCount: schedules.length, site: fleet.site };
}