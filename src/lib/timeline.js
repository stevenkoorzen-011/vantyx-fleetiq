/**
 * Turns a machine's delay records into contiguous, non-overlapping timeline
 * segments. Overlapping bookings are preserved: the most significant one drives
 * the main lane, the others are kept on a secondary lane.
 */

export const TIMELINE_STATUS = {
  operating: {
    label: "Operating",
    bar: "bg-success",
    dot: "bg-success",
    text: "text-success",
  },
  available: {
    label: "Available / standby",
    bar: "bg-info",
    dot: "bg-info",
    text: "text-info",
  },
  breakdown: {
    label: "Breakdown",
    bar: "bg-danger",
    dot: "bg-danger",
    text: "text-danger",
  },
  delay: {
    label: "Operational delay",
    bar: "bg-warning",
    dot: "bg-warning",
    text: "text-warning",
  },
  external: {
    label: "External influence",
    bar: "bg-external",
    dot: "bg-external",
    text: "text-external",
  },
  procedural: {
    label: "Procedural",
    bar: "bg-procedural",
    dot: "bg-procedural",
    text: "text-procedural",
  },
  comms: {
    label: "STRATA / communication",
    bar: "bg-comms",
    dot: "bg-comms",
    text: "text-comms",
  },
  unconfirmed: {
    label: "No record",
    bar: "hatch",
    dot: "bg-muted-foreground/40",
    text: "text-muted-foreground",
  },
};

export const LEGEND_ORDER = [
  "operating",
  "available",
  "breakdown",
  "delay",
  "external",
  "procedural",
  "comms",
  "unconfirmed",
];

/** Which lane colour a booking belongs to. */
export function statusOfRecord(record) {
  const code = String(record?.delay_category_code || "").toUpperCase();
  if (code === "STRATA" || code === "COMMS") return "comms";
  if (record?.main_category === "availability_loss") return "breakdown";
  if (record?.main_category === "external_influence") return "external";
  if (record?.main_category === "procedural") return "procedural";
  return "delay";
}

/** Machine-specific status outranks plant-wide standing; logged production is the base state. */
const RANK = { breakdown: 5, external: 4, comms: 3, delay: 2, procedural: 1, operating: 0 };

function push(list, start, end, item) {
  const key = item ? item.key : "__unconfirmed";
  const prev = list[list.length - 1];
  if (prev && prev.recordKey === key && prev.end === start) {
    prev.end = end;
    return;
  }
  list.push({
    key: `${key}-${start}`,
    recordKey: key,
    start,
    end,
    status: item ? item.status : "unconfirmed",
    record: item ? item.record : null,
    label: item ? item.label || "" : "",
  });
}

export function buildSegments({ records = [], sessions = [], fromMs, toMs, nowMs }) {
  const main = [];
  const secondary = [];
  if (!(toMs > fromMs)) return { main, secondary, intervals: [] };

  const intervals = [];
  records.forEach((record) => {
    const start = Date.parse(record.start_time);
    const rawEnd = record.end_time ? Date.parse(record.end_time) : nowMs;
    if (!Number.isFinite(start)) return;
    const end = Number.isFinite(rawEnd) ? rawEnd : nowMs;
    const s = Math.max(start, fromMs);
    const e = Math.min(end, toMs);
    if (e <= s) return;
    const status = statusOfRecord(record);
    intervals.push({
      start: s,
      end: e,
      status,
      key: record.id,
      record,
      label: record.delay_description || "",
      rank: RANK[status] || 1,
    });
  });

  // Logged operator production: the machine was actually working in this window.
  sessions.forEach((session) => {
    const start = Date.parse(session.start_time);
    const rawEnd = session.end_time ? Date.parse(session.end_time) : nowMs;
    if (!Number.isFinite(start)) return;
    const end = Number.isFinite(rawEnd) ? rawEnd : nowMs;
    const s = Math.max(start, fromMs);
    const e = Math.min(end, toMs);
    if (e <= s) return;
    const who = [session.operator_name, session.operator_number].filter(Boolean).join(" · ");
    intervals.push({
      start: s,
      end: e,
      status: "operating",
      key: session.id,
      record: null,
      label: who ? `Operating — ${who}` : "Operating",
      rank: RANK.operating,
    });
  });

  const points = new Set([fromMs, toMs]);
  intervals.forEach((iv) => {
    points.add(iv.start);
    points.add(iv.end);
  });
  const bounds = Array.from(points).sort((a, b) => a - b);

  for (let i = 0; i < bounds.length - 1; i += 1) {
    const s = bounds[i];
    const e = bounds[i + 1];
    if (e <= s) continue;
    const active = intervals
      .filter((iv) => iv.start < e && iv.end > s)
      .sort((a, b) => b.rank - a.rank || a.start - b.start);
    push(main, s, e, active[0] || null);
    if (active[1]) push(secondary, s, e, active[1]);
  }

  return { main, secondary, intervals };
}