import { Info } from "lucide-react";

// Live machine counts. Only a breakdown removes mechanical availability, so the
// four machine states below always add up to the fleet total.
const STATE_CARDS = [
  { key: "totalFleet", label: "Total TMMs", tone: "text-white" },
  { key: "operating", label: "Operating", tone: "text-success" },
  { key: "mechanicallyAvailable", label: "Mechanically available", tone: "text-success" },
  { key: "available", label: "Available / standby", tone: "text-info" },
  { key: "breakdown", label: "Mechanically unavailable", tone: "text-danger" },
  { key: "operational", label: "Operational delays", tone: "text-warning" },
  { key: "external", label: "External influence", tone: "text-external" },
];

// Shift percentages, calculated over the reporting period — not a live snapshot.
const RATE_CARDS = [
  { key: "availability", label: "Fleet availability", tone: "text-primary" },
  { key: "utilisation", label: "Fleet utilisation", tone: "text-primary" },
];

const round1 = (n) => Math.round(n * 10) / 10;

function Card({ label, value, tone, suffix, hint, accent = false }) {
  const known = value !== null && value !== undefined;
  return (
    <div className={`panel px-3 py-2.5 ${accent ? "border-primary/30 bg-primary/[0.06]" : ""}`}>
      <p className="min-h-[24px] text-[10px] font-semibold uppercase leading-[1.15] tracking-[0.12em] text-muted-foreground">
        {label}
      </p>
      <p className={`num mt-1 font-heading text-3xl font-semibold leading-none ${tone}`}>
        {known ? value : "—"}
        {known && suffix ? <span className="ml-0.5 text-lg font-medium text-muted-foreground">{suffix}</span> : null}
      </p>
      {hint ? <p className="mt-1 truncate text-[9px] uppercase tracking-wider text-muted-foreground/80">{hint}</p> : null}
    </div>
  );
}

/**
 * Top band of the wall: seven live machine counts plus the two shift
 * percentages, with the calculation basis stated underneath so a count of six
 * operating machines beside 95.2% availability is never read as a contradiction.
 */
export default function WallKpis({ kpis, shiftLabel, calculation }) {
  const scheduled = calculation?.scheduledHours;
  const availLoss = calculation?.availabilityLossHours;
  const utilLoss = calculation?.utilisationLossHours;
  const availableHours = scheduled != null && availLoss != null ? round1(scheduled - availLoss) : null;
  const hasBasis = scheduled != null && availLoss != null;

  return (
    <section>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-9">
        {STATE_CARDS.map((card) => (
          <Card key={card.key} label={card.label} value={kpis?.[card.key]} tone={card.tone} />
        ))}
        {RATE_CARDS.map((card) => (
          <Card
            key={card.key}
            label={card.label}
            value={kpis?.[card.key]}
            tone={card.tone}
            suffix="%"
            hint={shiftLabel || "selected shift"}
            accent
          />
        ))}
      </div>

      <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[10px] text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <Info className="h-3 w-3 shrink-0 text-primary" aria-hidden="true" />
          Machine counts are live now; the two percentages cover the selected shift.
        </span>
        {hasBasis ? (
          <span className="num">
            Availability = ({scheduled} h scheduled − {availLoss} h loss) ÷ {scheduled} h
            <span className="mx-2 text-border">|</span>
            Utilisation = ({availableHours} h available − {utilLoss} h loss) ÷ {availableHours} h
          </span>
        ) : (
          <span>Calculation basis unavailable for this period.</span>
        )}
      </p>
    </section>
  );
}