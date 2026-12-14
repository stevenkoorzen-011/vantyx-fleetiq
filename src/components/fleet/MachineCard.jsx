import { cn } from "@/lib/utils";
import { statusMeta } from "./StatusPill";
import { clockTime, minutesSince } from "@/lib/use-fleet";
import { formatMinutes } from "@/lib/shift";

export default function MachineCard({ machine, compact, onClick }) {
  const meta = statusMeta(machine.live_status);
  const active = machine.live_status !== "operating" && machine.live_status !== "available";

  if (compact) {
    return (
      <button
        onClick={onClick}
        title={`${machine.machine_no} — ${meta.label}`}
        className={cn(
          "group flex flex-col items-center gap-1 rounded-lg border px-1.5 py-1.5 transition-all hover:scale-[1.03]",
          machine.live_status === "breakdown"
            ? "border-danger/40 bg-danger/10"
            : machine.live_status === "external"
            ? "border-external/40 bg-external/10"
            : machine.live_status === "delay"
            ? "border-warning/40 bg-warning/10"
            : machine.live_status === "available"
            ? "border-info/40 bg-info/10"
            : "border-success/30 bg-success/[0.07]"
        )}
      >
        <span className={cn("h-1.5 w-1.5 rounded-full", meta.dot)} />
        <span className="num text-[10px] font-semibold text-white">{machine.machine_no}</span>
      </button>
    );
  }

  return (
    <button
      onClick={onClick}
      className={cn(
        "group relative w-full overflow-hidden rounded-xl border p-3 text-left transition-all duration-200 hover:border-white/30",
        machine.live_status === "breakdown"
          ? "border-danger/35 bg-danger/[0.08]"
          : machine.live_status === "external"
          ? "border-external/35 bg-external/[0.08]"
          : machine.live_status === "delay"
          ? "border-warning/35 bg-warning/[0.08]"
          : machine.live_status === "available"
          ? "border-info/35 bg-info/[0.07]"
          : "border-success/25 bg-success/[0.05]"
      )}
    >
      <span className={cn("absolute inset-y-0 left-0 w-[3px]", meta.dot)} />
      <div className="flex items-start justify-between gap-2 pl-1.5">
        <div className="min-w-0">
          <p className="num font-heading text-sm font-semibold text-white">{machine.machine_no}</p>
          <p className="truncate text-[10px] uppercase tracking-wider text-muted-foreground">
            {machine.category_name || machine.category_code}
          </p>
        </div>
        <span className={cn("mt-1 h-2 w-2 shrink-0 rounded-full", meta.dot, active && "animate-pulse-soft")} />
      </div>
      <div className="mt-2 pl-1.5">
        <p className="text-[11px] font-medium uppercase tracking-wider" style={{ color: `hsl(var(--${machine.live_status === "operating" ? "success" : machine.live_status === "available" ? "info" : machine.live_status === "breakdown" ? "danger" : machine.live_status === "external" ? "external" : "warning"}))` }}>
          {meta.label}
        </p>
        {active && machine.live_delay_reason ? (
          <>
            <p className="mt-0.5 truncate text-xs text-white/90">{machine.live_delay_reason}</p>
            <p className="num mt-0.5 text-[10px] text-muted-foreground">
              {clockTime(machine.live_delay_start)} · {formatMinutes(minutesSince(machine.live_delay_start))}
            </p>
          </>
        ) : machine.operator_name ? (
          <>
            <p className="mt-0.5 truncate text-xs text-white/90">{machine.operator_name}</p>
            <p className="num mt-0.5 truncate text-[10px] text-muted-foreground">
              {machine.operator_number} · {clockTime(machine.production_start)}
            </p>
          </>
        ) : (
          <p className="mt-0.5 text-[10px] text-muted-foreground">
            {machine.live_status === "available" ? "Standing — no operator" : machine.operational_area || "No active delay"}
          </p>
        )}
      </div>
    </button>
  );
}