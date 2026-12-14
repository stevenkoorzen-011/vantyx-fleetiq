/** Shift + timezone helpers — shared by the top bar, booking flows, scheduler and KPI engine. */

export const DEFAULT_TIMEZONE = "Africa/Johannesburg";

export const DEFAULT_SHIFTS = [
  { name: "Day Shift", code: "DAY", start_time: "06:00", end_time: "18:00", crosses_midnight: false, active: true },
  { name: "Night Shift", code: "NIGHT", start_time: "18:00", end_time: "06:00", crosses_midnight: true, active: true },
];

export function toMinutes(hhmm) {
  if (!hhmm || typeof hhmm !== "string") return 0;
  const [h, m] = hhmm.split(":").map((v) => parseInt(v, 10));
  return (h || 0) * 60 + (m || 0);
}

/** Wall-clock parts of an instant in a specific timezone. */
export function zonedParts(date, timeZone = DEFAULT_TIMEZONE) {
  const dtf = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const parts = {};
  dtf.formatToParts(date).forEach(({ type, value }) => {
    parts[type] = value;
  });
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: parts.hour === "24" ? 0 : Number(parts.hour),
    minute: Number(parts.minute),
    second: Number(parts.second),
  };
}

function zoneOffsetMs(date, timeZone) {
  const p = zonedParts(date, timeZone);
  const asUTC = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUTC - Math.floor(date.getTime() / 1000) * 1000;
}

/** The instant at which the given wall-clock time occurs in the timezone. */
export function fromZoned({ year, month, day, hour = 0, minute = 0 }, timeZone = DEFAULT_TIMEZONE) {
  const guess = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  const offset = zoneOffsetMs(new Date(guess), timeZone);
  return new Date(guess - offset);
}

export function zoneMinutes(date, timeZone = DEFAULT_TIMEZONE) {
  const p = zonedParts(date, timeZone);
  return p.hour * 60 + p.minute;
}

/** Returns the shift whose window contains `date`, or null. Handles windows crossing midnight. */
export function resolveShift(date, shifts = DEFAULT_SHIFTS, timeZone = DEFAULT_TIMEZONE) {
  const list = (shifts && shifts.length ? shifts : DEFAULT_SHIFTS).filter((s) => s.active !== false);
  const minutes = zoneMinutes(date, timeZone);
  for (const shift of list) {
    const start = toMinutes(shift.start_time);
    const end = toMinutes(shift.end_time);
    if (start === end) continue;
    if (start < end) {
      if (minutes >= start && minutes < end) return shift;
    } else if (minutes >= start || minutes < end) {
      return shift;
    }
  }
  return list[0] || null;
}

export function shiftDurationHours(shift) {
  if (!shift) return 12;
  const start = toMinutes(shift.start_time);
  const end = toMinutes(shift.end_time);
  const diff = start < end ? end - start : 24 * 60 - start + end;
  return Math.round((diff / 60) * 100) / 100 || 12;
}

export function formatMinutes(total) {
  const mins = Math.max(0, Math.round(total || 0));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m}m`;
  return `${h}h ${String(m).padStart(2, "0")}m`;
}

export function formatHours(hours) {
  return formatMinutes((hours || 0) * 60);
}