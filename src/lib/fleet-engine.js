/**
 * Fleet KPI engine.
 * Availability and utilisation are always derived from actual delay records,
 * with overlapping intervals merged so downtime is never double counted.
 */
import { resolveShift, toMinutes, zonedParts, fromZoned, DEFAULT_TIMEZONE } from "./shift.js";

export const DEFAULT_CONFIG = {
  site_name: "Surface Processing Operations",
  timezone: "Africa/Johannesburg",
  scheduled_hours_mode: "calendar",
  planned_maintenance_treatment: "availability_loss",
  procedural_treatment: "utilisation_loss",
  external_treatment: "external_separate",
  exclude_inactive_equipment: true,
  operational_areas: [],
  departments: [],
  breakdown_alert_minutes: 240,
  external_alert_minutes: 180,
  repeat_breakdown_count: 2,
  repeat_breakdown_window_days: 7,
  video_wall_refresh_seconds: 30,
};

export const TONE_BY_CATEGORY = {
  availability_loss: "danger",
  utilisation_loss: "warning",
  procedural: "primary",
  external_influence: "external",
};

export const LABEL_BY_CATEGORY = {
  availability_loss: "Availability loss",
  utilisation_loss: "Utilisation loss",
  procedural: "Procedural",
  external_influence: "External influence",
};

const DAY = 86400000;

const startOfDay = (d) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
};

const addDays = (d, n) => new Date(d.getTime() + n * DAY);

export function shiftWindow(date, shift, timeZone = DEFAULT_TIMEZONE) {
  const s = toMinutes(shift.start_time);
  const e = toMinutes(shift.end_time);
  const p = zonedParts(date, timeZone);
  const start = fromZoned({ ...p, hour: Math.floor(s / 60), minute: s % 60 }, timeZone);
  const end = fromZoned({ ...p, hour: Math.floor(e / 60), minute: e % 60 }, timeZone);
  if (end <= start) end.setTime(end.getTime() + DAY);
  return { start, end };
}

/**
 * The most recent window for one specific shift, `offset` cycles back.
 * The current window is clipped at `now` so availability is never measured
 * against hours that have not happened yet.
 */
export function shiftPeriod(shift, now = new Date(), timeZone = DEFAULT_TIMEZONE, offset = 0) {
  const s = toMinutes(shift.start_time);
  const e = toMinutes(shift.end_time);
  const durMinutes = s === e ? 1440 : e > s ? e - s : 1440 - s + e;
  const dur = durMinutes * 60000;
  const p = zonedParts(now, timeZone);
  let start = fromZoned({ ...p, hour: Math.floor(s / 60), minute: s % 60 }, timeZone).getTime();
  if (now.getTime() < start) start -= dur;
  start += offset * dur;
  const end = start + dur;
  return {
    from: new Date(start),
    to: new Date(Math.min(now.getTime(), end)),
    end: new Date(end),
    label: shift.name || "Shift",
  };
}

export function periodRange(input = {}, shifts = [], now = new Date(), timeZone = DEFAULT_TIMEZONE) {
  const preset = input.preset || "shift";
  const shiftList = shifts && shifts.length ? shifts : [{ name: "Day Shift", start_time: "06:00", end_time: "18:00" }];

  const dayStart = (date) => {
    const p = zonedParts(date, timeZone);
    return fromZoned({ ...p, hour: 0, minute: 0 }, timeZone);
  };
  const daysAgoStart = (days) => dayStart(new Date(now.getTime() - days * DAY));

  if (preset === "custom" && input.from && input.to) {
    const f = String(input.from).split("-").map(Number);
    const t = String(input.to).split("-").map(Number);
    const from = fromZoned({ year: f[0], month: f[1], day: f[2], hour: 0, minute: 0 }, timeZone);
    const toStart = fromZoned({ year: t[0], month: t[1], day: t[2], hour: 0, minute: 0 }, timeZone);
    return { from, to: new Date(toStart.getTime() + DAY - 1), label: "Custom range", preset };
  }
  if (preset === "today") {
    return { from: dayStart(now), to: now, label: "Today", preset };
  }
  if (preset === "yesterday") {
    const y = daysAgoStart(1);
    return { from: y, to: new Date(y.getTime() + DAY - 1), label: "Yesterday", preset };
  }
  if (preset === "7d") {
    return { from: daysAgoStart(6), to: now, label: "Last 7 days", preset };
  }
  if (preset === "30d") {
    return { from: daysAgoStart(29), to: now, label: "Last 30 days", preset };
  }
  if (preset === "prev_shift") {
    const shift = resolveShift(now, shiftList, timeZone);
    const cur = shiftWindow(now, shift, timeZone);
    if (now < cur.start) {
      cur.start.setTime(cur.start.getTime() - DAY);
      cur.end.setTime(cur.end.getTime() - DAY);
    }
    const prevShift = shiftList.find((s) => s.code !== shift.code) || shift;
    const dur = cur.end.getTime() - cur.start.getTime();
    return {
      from: new Date(cur.start.getTime() - dur),
      to: new Date(cur.start.getTime() - 1),
      label: `Previous shift — ${prevShift.name}`,
      preset,
    };
  }
  const shift = resolveShift(now, shiftList, timeZone);
  const win = shiftWindow(now, shift, timeZone);
  if (now < win.start) {
    win.start.setTime(win.start.getTime() - DAY);
    win.end.setTime(win.end.getTime() - DAY);
  }
  return { from: win.start, to: now, label: `Current shift — ${shift.name}`, preset };
}

export function treatmentOf(rec, config) {
  const cfg = { ...DEFAULT_CONFIG, ...(config || {}) };
  if (rec.main_category === "external_influence") {
    if (cfg.external_treatment === "availability_loss") return "availability_loss";
    if (cfg.external_treatment === "exclude") return "exclude";
    return "external";
  }
  if (rec.main_category === "procedural") {
    return cfg.procedural_treatment === "exclude" ? "exclude" : "utilisation_loss";
  }
  if (rec.main_category === "utilisation_loss") return "utilisation_loss";
  if (rec.scheduled && cfg.planned_maintenance_treatment === "exclude") return "exclude";
  if (rec.reporting_treatment === "exclude") return "exclude";
  return "availability_loss";
}

export function unionMinutes(intervals) {
  if (!intervals.length) return 0;
  const sorted = intervals.slice().sort((a, b) => a[0] - b[0]);
  let total = 0;
  let cs = sorted[0][0];
  let ce = sorted[0][1];
  for (let i = 1; i < sorted.length; i += 1) {
    const [s, e] = sorted[i];
    if (s > ce) {
      total += ce - cs;
      cs = s;
      ce = e;
    } else if (e > ce) {
      ce = e;
    }
  }
  total += ce - cs;
  return total / 60000;
}

/** Number of separate periods left after merging overlapping or touching intervals. */
export function segmentCount(intervals) {
  const sorted = intervals.slice().sort((x, y) => x[0] - y[0]);
  let count = 0;
  let end = -Infinity;
  for (const [s, e] of sorted) {
    if (s > end) count += 1;
    end = Math.max(end, e);
  }
  return count;
}

export function recordInterval(rec, fromMs, toMs, nowMs) {
  const start = Date.parse(rec.start_time);
  if (!Number.isFinite(start)) return null;
  const rawEnd = rec.end_time ? Date.parse(rec.end_time) : nowMs;
  const end = Number.isFinite(rawEnd) ? rawEnd : nowMs;
  const s = Math.max(start, fromMs);
  const e = Math.min(end, toMs);
  if (e <= s) return null;
  return [s, e];
}

function scheduledMinutesFor(periodMinutes, config, shifts) {
  if ((config?.scheduled_hours_mode || DEFAULT_CONFIG.scheduled_hours_mode) !== "shift") return periodMinutes;
  const list = shifts && shifts.length ? shifts : [{ start_time: "06:00", end_time: "18:00" }];
  const perDay = list.reduce((sum, s) => {
    const st = toMinutes(s.start_time);
    const en = toMinutes(s.end_time);
    return sum + (st < en ? en - st : 1440 - st + en);
  }, 0);
  const days = periodMinutes / 1440;
  return Math.min(periodMinutes, perDay * days);
}

/** Core calculation for one set of machines over one window. */
function computeWindow(records, machines, fromMs, toMs, config, shifts, nowMs) {
  const periodMinutes = Math.max(1, (toMs - fromMs) / 60000);
  const scheduledPerMachine = scheduledMinutesFor(periodMinutes, config, shifts);

  const perMachine = new Map();
  machines.forEach((m) => {
    perMachine.set(m.id, { machine: m, avail: [], util: [], ext: [], breakdownIvs: [], all: [] });
  });

  records.forEach((rec) => {
    const bucket = perMachine.get(rec.equipment_id);
    if (!bucket) return;
    const iv = recordInterval(rec, fromMs, toMs, nowMs);
    if (!iv) return;
    bucket.all.push(iv);
    const treatment = treatmentOf(rec, config);
    if (treatment === "availability_loss") {
      bucket.avail.push(iv);
      if (rec.main_category === "availability_loss") bucket.breakdownIvs.push(iv);
    } else if (treatment === "utilisation_loss") {
      bucket.util.push(iv);
    } else if (treatment === "external") {
      bucket.ext.push(iv);
    }
  });

  let availLoss = 0;
  let utilLoss = 0;
  let extMinutes = 0;
  let breakdowns = 0;
  const rows = [];

  perMachine.forEach((b) => {
    const a = unionMinutes(b.avail);
    // Utilisation loss only counts while the machine was available: time already
    // lost to availability is never charged a second time.
    const u = unionMinutes([...b.avail, ...b.util]) - a;
    const e = unionMinutes(b.ext);
    // Overlapping breakdown bookings on one machine are one breakdown event.
    const bd = segmentCount(b.breakdownIvs);
    availLoss += a;
    utilLoss += u;
    extMinutes += e;
    breakdowns += bd;
    const scheduled = scheduledPerMachine;
    const available = Math.max(0, scheduled - a);
    rows.push({
      machine_no: b.machine.machine_no,
      category_code: b.machine.category_code,
      category_name: b.machine.category_name,
      availability: scheduled ? Math.round(((scheduled - a) / scheduled) * 1000) / 10 : 0,
      utilisation: available ? Math.round(((available - u) / available) * 1000) / 10 : 0,
      availability_loss_hours: Math.round((a / 60) * 10) / 10,
      utilisation_loss_hours: Math.round((u / 60) * 10) / 10,
      external_hours: Math.round((e / 60) * 10) / 10,
      breakdowns: bd,
    });
  });

  const totalScheduled = scheduledPerMachine * machines.length;
  const availability = totalScheduled ? ((totalScheduled - availLoss) / totalScheduled) * 100 : 0;
  const availableMinutes = Math.max(0, totalScheduled - availLoss);
  const utilisation = availableMinutes ? ((availableMinutes - utilLoss) / availableMinutes) * 100 : 0;

  return {
    periodMinutes,
    totalScheduled,
    availLoss,
    utilLoss,
    extMinutes,
    breakdowns,
    availability: Math.round(availability * 10) / 10,
    utilisation: Math.round(utilisation * 10) / 10,
    rows,
  };
}

function bucketLabel(date, hourly, timeZone) {
  const p = zonedParts(date, timeZone);
  if (hourly) return `${String(p.hour).padStart(2, "0")}:00`;
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${String(p.day).padStart(2, "0")} ${months[p.month - 1]}`;
}

export function computeKpis({ records, equipment, period, config, shifts, now = new Date(), timeZone, delayCategories }) {
  const cfg = { ...DEFAULT_CONFIG, ...(config || {}) };
  const tz = timeZone || cfg.timezone || DEFAULT_TIMEZONE;
  const toneByCategory = new Map((delayCategories || []).map((c) => [c.code, c.tone]));
  const nowMs = now.getTime();
  const fromMs = period.from.getTime();
  const toMs = period.to.getTime();

  const machines = equipment.filter((m) => {
    if (m.lifecycle_status === "inactive" && cfg.exclude_inactive_equipment) return false;
    if (m.reporting_include === false) return false;
    return true;
  });

  const base = computeWindow(records, machines, fromMs, toMs, cfg, shifts, nowMs);

  const byCategory = new Map();
  base.rows.forEach((r) => {
    const key = r.category_code || "OTHER";
    const entry = byCategory.get(key) || { code: key, name: r.category_name || key, avail: 0, util: 0, count: 0 };
    entry.avail += r.availability;
    entry.util += r.utilisation;
    entry.count += 1;
    byCategory.set(key, entry);
  });

  const availabilityByType = [];
  const utilisationByType = [];
  Array.from(byCategory.values())
    .sort((a, b) => a.code.localeCompare(b.code))
    .forEach((c) => {
      availabilityByType.push({ name: c.code, value: Math.round((c.avail / c.count) * 10) / 10 });
      utilisationByType.push({ name: c.code, value: Math.round((c.util / c.count) * 10) / 10 });
    });

  const catHours = { availability_loss: 0, utilisation_loss: 0, procedural: 0, external_influence: 0 };
  const reasonHours = new Map();
  records.forEach((rec) => {
    const iv = recordInterval(rec, fromMs, toMs, nowMs);
    if (!iv) return;
    const mins = (iv[1] - iv[0]) / 60000;
    if (rec.main_category in catHours) catHours[rec.main_category] += mins;
    const key = rec.delay_description || rec.delay_code || "Unclassified";
    const entry = reasonHours.get(key) || { reason: key, minutes: 0, category: rec.main_category };
    entry.minutes += mins;
    reasonHours.set(key, entry);
  });

  // Hours per delay category, unioned per machine so overlapping delays are never double counted.
  const catMeta = new Map();
  const catIntervals = new Map();
  records.forEach((rec) => {
    const iv = recordInterval(rec, fromMs, toMs, nowMs);
    if (!iv) return;
    const code = rec.delay_category_code || rec.subcategory || "UNCLASSIFIED";
    if (!catMeta.has(code)) {
      catMeta.set(code, {
        name: rec.delay_category_name || rec.subcategory || "Unclassified",
        tone: toneByCategory.get(code) || TONE_BY_CATEGORY[rec.main_category] || "muted",
      });
    }
    const key = `${rec.equipment_id}|${code}`;
    const list = catIntervals.get(key) || [];
    list.push(iv);
    catIntervals.set(key, list);
  });

  const catMinutes = new Map();
  catIntervals.forEach((intervals, key) => {
    const code = key.slice(key.indexOf("|") + 1);
    catMinutes.set(code, (catMinutes.get(code) || 0) + unionMinutes(intervals));
  });

  const downtimeByCategory = Array.from(catMinutes.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([code, minutes]) => ({
      code,
      name: catMeta.get(code)?.name || code,
      hours: Math.round((minutes / 60) * 10) / 10,
      tone: catMeta.get(code)?.tone || "muted",
    }));

  const delayDistribution = Object.entries(catHours)
    .filter(([, m]) => m > 0)
    .map(([key, m]) => ({
      name: LABEL_BY_CATEGORY[key],
      value: Math.round((m / 60) * 10) / 10,
      tone: TONE_BY_CATEGORY[key],
    }));

  const topReasons = Array.from(reasonHours.values())
    .sort((a, b) => b.minutes - a.minutes)
    .slice(0, 10)
    .map((r) => ({
      reason: r.reason,
      hours: Math.round((r.minutes / 60) * 10) / 10,
      category: LABEL_BY_CATEGORY[r.category] || "Other",
      tone: TONE_BY_CATEGORY[r.category] || "muted",
    }));

  const totalMinutes = (base.availLoss + base.utilLoss + base.extMinutes) || 0;

  const hourly = toMs - fromMs <= 2 * DAY;
  const trend = [];
  const stepMs = hourly ? 3600000 : DAY;
  for (let t = fromMs; t < toMs; t += stepMs) {
    const end = Math.min(t + stepMs, toMs);
    const w = computeWindow(records, machines, t, end, cfg, shifts, nowMs);
    trend.push({
      label: bucketLabel(new Date(t), hourly, tz),
      availability: w.availability,
      utilisation: w.utilisation,
    });
  }

  const breakdownCount = base.breakdowns;
  const reliability = {
    breakdownCount,
    mttr: breakdownCount ? Math.round((base.availLoss / 60 / breakdownCount) * 10) / 10 : null,
    mtbf: breakdownCount ? Math.round(((base.totalScheduled - base.availLoss) / 60 / breakdownCount) * 10) / 10 : null,
  };

  const live = { operating: 0, available: 0, breakdown: 0, delay: 0, external: 0, inactive: 0 };
  equipment.forEach((m) => {
    const key = m.lifecycle_status === "inactive" ? "inactive" : m.live_status || "operating";
    live[key] = (live[key] || 0) + 1;
  });

  // Live machine counts are a snapshot of right now, not a shift average.
  // Only an availability-loss event (breakdown) removes mechanical availability:
  // a machine standing for an operational, external or communication reason is
  // still mechanically sound, so it counts as available.
  const activeFleet = equipment.filter((m) => m.lifecycle_status !== "inactive");
  const mechanicallyUnavailable = live.breakdown || 0;

  return {
    period: { from: period.from.toISOString(), to: period.to.toISOString(), label: period.label },
    kpis: {
      totalFleet: activeFleet.length,
      operating: live.operating || 0,
      mechanicallyAvailable: Math.max(0, activeFleet.length - mechanicallyUnavailable),
      available: live.available || 0,
      breakdown: mechanicallyUnavailable,
      operational: live.delay || 0,
      external: live.external || 0,
      inactive: live.inactive || 0,
      availability: base.availability,
      utilisation: base.utilisation,
      delayHours: Math.round((totalMinutes / 60) * 10) / 10,
      activeBreakdowns: equipment.filter((m) => m.live_status === "breakdown").length,
      externalHours: Math.round((base.extMinutes / 60) * 10) / 10,
    },
    availabilityByType,
    utilisationByType,
    delayDistribution,
    downtimeByCategory,
    topReasons,
    trend,
    machineRows: base.rows.sort((a, b) => a.machine_no.localeCompare(b.machine_no)),
    reliability,
    calculation: {
      scheduledHours: Math.round((base.totalScheduled / 60) * 10) / 10,
      availabilityLossHours: Math.round((base.availLoss / 60) * 10) / 10,
      utilisationLossHours: Math.round((base.utilLoss / 60) * 10) / 10,
      externalHours: Math.round((base.extMinutes / 60) * 10) / 10,
      machineCount: machines.length,
      scheduledHoursMode: cfg.scheduled_hours_mode,
      externalTreatment: cfg.external_treatment,
      proceduralTreatment: cfg.procedural_treatment,
      plannedMaintenanceTreatment: cfg.planned_maintenance_treatment,
    },
  };
}

export function overlaps(aStart, aEnd, bStart, bEnd) {
  return Math.max(0, Math.min(aEnd, bEnd) - Math.max(aStart, bStart));
}