const TONES = {
  primary: "text-primary bg-primary/12 ring-primary/30",
  success: "text-success bg-success/12 ring-success/30",
  warning: "text-warning bg-warning/12 ring-warning/30",
  danger: "text-danger bg-danger/12 ring-danger/30",
  external: "text-external bg-external/12 ring-external/30",
  muted: "text-muted-foreground bg-white/5 ring-white/10",
};

const BARS = {
  primary: "bg-primary",
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-danger",
  external: "bg-external",
  muted: "bg-muted-foreground",
};

export default function KpiCard({ label, value, unit, tone = "primary", icon: Icon, hint, progress }) {
  return (
    <div className="panel group relative overflow-hidden p-4 transition-colors hover:border-white/15">
      <div className="flex items-start justify-between gap-2">
        <p className="text-[11px] font-medium uppercase leading-tight tracking-[0.12em] text-muted-foreground">
          {label}
        </p>
        {Icon && (
          <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ring-1 ${TONES[tone]}`}>
            <Icon className="h-4 w-4" />
          </span>
        )}
      </div>
      <div className="mt-3 flex items-baseline gap-1">
        <span className="num font-heading text-3xl font-semibold text-white">{value}</span>
        {unit && <span className="text-sm font-medium text-muted-foreground">{unit}</span>}
      </div>
      {typeof progress === "number" && (
        <div className="mt-3 h-1 overflow-hidden rounded-full bg-white/8">
          <div
            className={`h-full rounded-full transition-[width] duration-700 ${BARS[tone]}`}
            style={{ width: `${Math.max(0, Math.min(100, progress))}%` }}
          />
        </div>
      )}
      {hint && <p className="mt-2 text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  );
}