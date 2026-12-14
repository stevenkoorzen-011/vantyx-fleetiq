import { formatMinutes } from "@/lib/shift";
import { cn } from "@/lib/utils";

function Card({ label, value, tone = "text-white", hint }) {
  return (
    <div className="rounded-lg border border-border/70 bg-white/[0.02] px-2.5 py-1.5">
      <p className="truncate text-[9px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">{label}</p>
      <p className={cn("num font-heading text-sm font-semibold leading-tight", tone)}>{value}</p>
      {hint && <p className="truncate text-[9px] text-muted-foreground/80">{hint}</p>}
    </div>
  );
}

const pct = (value) => (value == null ? "—" : `${value}%`);

export default function ShiftSummary({ summary, periodMinutes }) {
  const s = summary;
  if (!s) return null;

  const availabilityTone =
    s.availability == null ? "text-muted-foreground" : s.availability >= 85 ? "text-success" : s.availability >= 70 ? "text-warning" : "text-danger";

  return (
    <div className="space-y-1.5">
      <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Shift performance</p>
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-6">
        <Card label="Total shift" value={formatMinutes(periodMinutes ?? s.periodMinutes)} />
        <Card
          label="Operating (logged)"
          value={formatMinutes(s.operatingMinutes)}
          tone="text-success"
          hint="operator production time"
        />
        <Card label="Mechanical" value={formatMinutes(s.buckets.mechanical)} tone="text-danger" />
        <Card label="Electrical" value={formatMinutes(s.buckets.electrical)} tone="text-danger" />
        <Card label="Operational" value={formatMinutes(s.buckets.operational)} tone="text-warning" />
        <Card label="External influence" value={formatMinutes(s.buckets.external)} tone="text-external" />
        <Card label="STRATA / comms" value={formatMinutes(s.buckets.comms)} tone="text-comms" />
        <Card label="Procedural" value={formatMinutes(s.buckets.procedural)} tone="text-procedural" />
        <Card
          label="Recorded downtime"
          value={formatMinutes(s.downtimeMinutes)}
          tone="text-white"
          hint="overlaps counted once"
        />
        <Card label="Mechanical availability" value={pct(s.availability)} tone={availabilityTone} />
        <Card label="Utilisation" value={pct(s.utilisation)} tone="text-primary" />
      </div>
      {s.excluded && (
        <p className="text-[10px] text-warning">
          This machine is excluded from reporting configuration, so availability is not calculated for it.
        </p>
      )}
    </div>
  );
}