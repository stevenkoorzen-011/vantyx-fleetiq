import { cn } from "@/lib/utils";

const INDICATOR = {
  on: { label: "On target", chip: "text-success bg-success/12 ring-success/30", bar: "bg-success", value: "text-success" },
  below: { label: "Below target", chip: "text-warning bg-warning/12 ring-warning/30", bar: "bg-warning", value: "text-warning" },
  critical: { label: "Critical", chip: "text-danger bg-danger/12 ring-danger/30", bar: "bg-danger", value: "text-danger" },
  none: { label: "No data", chip: "text-muted-foreground bg-white/5 ring-white/10", bar: "bg-muted-foreground", value: "text-muted-foreground" },
};

/** On target / below target / critical, from the fleet's configured target and floor. */
export function targetState(value, target, floor) {
  if (value === null || value === undefined) return "none";
  if (value >= target) return "on";
  if (value >= floor) return "below";
  return "critical";
}

export default function FleetAvailabilityCards({ fleets = [] }) {
  return (
    <section>
      <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[10px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">
          Fleet availability · mechanical
        </h2>
        <span className="text-[10px] text-muted-foreground">
          Target and critical floor are configured per fleet in Administration
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        {fleets.map((f) => {
          const meta = INDICATOR[f.state] || INDICATOR.none;
          return (
            <article key={f.code} className="panel px-4 py-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="num text-[10px] font-semibold uppercase tracking-[0.18em] text-primary">{f.code}</p>
                  <h3 className="truncate text-xs font-medium text-white/85">{f.name}</h3>
                </div>
                <span
                  className={cn(
                    "shrink-0 rounded-md px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider ring-1",
                    meta.chip
                  )}
                >
                  {meta.label}
                </span>
              </div>

              <p className={cn("num mt-1.5 font-heading text-4xl font-semibold leading-none", meta.value)}>
                {f.availability === null || f.availability === undefined ? "—" : `${f.availability}%`}
              </p>

              <div className="relative mt-2 h-1.5 overflow-hidden rounded-full bg-white/8">
                <div
                  className={cn("h-full rounded-full transition-all duration-700", meta.bar)}
                  style={{ width: `${Math.min(100, Math.max(2, f.availability || 0))}%` }}
                />
                <span
                  className="absolute inset-y-0 w-px bg-white/60"
                  style={{ left: `${Math.min(99, Math.max(1, f.target))}%` }}
                  aria-hidden="true"
                />
              </div>

              <div className="mt-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[10px] uppercase tracking-wider text-muted-foreground">
                <span>
                  Total <span className="num font-semibold text-white">{f.total}</span>
                </span>
                <span>
                  Op <span className="num font-semibold text-success">{f.operating}</span>
                </span>
                <span>
                  Standby <span className="num font-semibold text-info">{f.available ?? 0}</span>
                </span>
                <span>
                  Unavail <span className="num font-semibold text-danger">{f.unavailable ?? 0}</span>
                </span>
              </div>
              <p className="mt-1 text-[10px] text-muted-foreground">
                Target {f.target}% · floor {f.floor}%
              </p>
            </article>
          );
        })}
      </div>
    </section>
  );
}