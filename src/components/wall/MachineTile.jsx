import { cn } from "@/lib/utils";

const TONE = {
  success: "border-success/35 bg-success/[0.08] text-success",
  info: "border-info/35 bg-info/[0.08] text-info",
  danger: "border-danger/40 bg-danger/[0.10] text-danger",
  warning: "border-warning/40 bg-warning/[0.10] text-warning",
  external: "border-external/40 bg-external/[0.10] text-external",
  procedural: "border-procedural/40 bg-procedural/[0.10] text-procedural",
  comms: "border-comms/40 bg-comms/[0.10] text-comms",
  muted: "border-border/70 bg-white/[0.02] text-muted-foreground",
};

const DOT = {
  success: "bg-success",
  info: "bg-info",
  danger: "bg-danger",
  warning: "bg-warning",
  external: "bg-external",
  procedural: "bg-procedural",
  comms: "bg-comms",
  muted: "bg-muted-foreground",
};

export const hhmm = (minutes) => {
  const m = Math.max(0, Math.round(minutes || 0));
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};

/**
 * A machine's wall state: the mechanical status stays red, while a machine that
 * is standing for an operational reason keeps its own colour and wording.
 */
export function machineState(machine, delay) {
  if (!machine) return { label: "No data", tone: "muted" };
  if (machine.lifecycle_status === "inactive") return { label: "Inactive", tone: "muted" };

  const status = machine.live_status || "operating";
  const code = delay?.delay_category_code || "";
  const name = delay?.delay_category_name || "";

  if (status === "breakdown") {
    if (code === "ELEC") return { label: "Electrical breakdown", tone: "danger" };
    return { label: name ? `${name} breakdown` : "Breakdown", tone: "danger" };
  }
  if (status === "external") return { label: name || "External influence", tone: "external" };
  if (status === "delay") {
    if (code === "STRATA" || code === "COMMS") return { label: name || "STRATA / Comms", tone: "comms" };
    if (delay?.main_category === "procedural" || code === "PROC") return { label: name || "Procedural", tone: "procedural" };
    return { label: name || "Operational delay", tone: "warning" };
  }
  if (status === "available") return { label: "Available", tone: "info" };
  if (status === "operating") return { label: "Operating", tone: "success" };
  return { label: "No data", tone: "muted" };
}

export default function MachineTile({ machine, delay, nowMs }) {
  const state = machineState(machine, delay);
  const standing = state.tone !== "success" && state.tone !== "info" && state.tone !== "muted";
  const reason = delay?.delay_description || machine.live_delay_reason || "";
  const startedAt = delay?.start_time || machine.live_delay_start;
  const minutes = standing && startedAt ? Math.max(0, Math.round((nowMs - Date.parse(startedAt)) / 60000)) : 0;

  return (
    <div className={cn("min-h-[88px] rounded-xl border px-3 py-2", TONE[state.tone] || TONE.muted)}>
      <div className="flex items-center justify-between gap-1">
        <span className="num truncate font-heading text-lg font-semibold leading-tight text-white">
          {machine.machine_no}
        </span>
        <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full", DOT[state.tone] || DOT.muted)} />
      </div>
      <p className="mt-1 truncate text-[10px] font-semibold uppercase tracking-wider">{state.label}</p>
      {standing && reason ? <p className="mt-0.5 truncate text-[11px] text-white/75">{reason}</p> : null}
      {standing && minutes > 0 ? (
        <p className="num mt-1 font-heading text-[13px] font-semibold leading-none">{hhmm(minutes)}</p>
      ) : null}
    </div>
  );
}