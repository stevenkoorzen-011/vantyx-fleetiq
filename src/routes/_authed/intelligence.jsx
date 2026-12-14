import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ArrowUpDown, Gauge, Activity, Wrench, CloudLightning, CalendarClock, Loader2 } from "lucide-react";
import Panel from "@/components/dashboard/Panel";
import PeriodFilter from "@/components/dashboard/PeriodFilter";
import BarByTypeChart from "@/components/dashboard/BarByTypeChart";
import TrendChart from "@/components/dashboard/TrendChart";
import TopReasonsList from "@/components/dashboard/TopReasonsList";
import { useAnalytics, usePeriod, TONE_COLOR } from "@/lib/use-fleet";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/intelligence")({
  ssr: false,
  head: () => ({ meta: [{ title: "Fleet Intelligence — Vantyx FLEETIQ" }] }),
  component: IntelligencePage,
});

function IntelligencePage() {
  const [period, setPeriod] = usePeriod("7d");
  const { data, isLoading } = useAnalytics(period);
  const [sort, setSort] = useState({ key: "availability", dir: "asc" });

  const rows = useMemo(() => {
    const list = [...(data?.machineRows || [])];
    return list.sort((a, b) => {
      const av = a[sort.key];
      const bv = b[sort.key];
      if (typeof av === "string") return sort.dir === "asc" ? av.localeCompare(bv) : bv.localeCompare(av);
      return sort.dir === "asc" ? av - bv : bv - av;
    });
  }, [data, sort]);

  const toggleSort = (key) =>
    setSort((s) => ({ key, dir: s.key === key && s.dir === "asc" ? "desc" : "asc" }));

  const breakdownReasons = (data?.topReasons || [])
    .filter((r) => r.category === "Availability loss")
    .map((r) => ({ ...r, color: TONE_COLOR.danger }));

  const externalHours = data?.calculation?.externalHours || 0;
  const proceduralHours =
    (data?.delayDistribution || []).find((d) => d.name === "Procedural")?.value || 0;
  const operationalHours =
    (data?.delayDistribution || []).find((d) => d.name === "Utilisation loss")?.value || 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-primary">Analysis</p>
          <h1 className="mt-1.5 font-heading text-2xl font-semibold text-white sm:text-3xl">Fleet Intelligence</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {data?.period?.label || "Period"} · {data?.calculation?.machineCount || 0} reporting machines
          </p>
        </div>
        <PeriodFilter value={period} onChange={setPeriod} />
      </div>

      {isLoading && !data && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Calculating fleet performance
        </p>
      )}

      <div className="grid gap-4 xl:grid-cols-3">
        <Panel title="Availability by fleet" subtitle="Mechanical availability per equipment type">
          <BarByTypeChart data={data?.availabilityByType || []} tone="primary" suffix="%" />
        </Panel>
        <Panel title="Utilisation by fleet" subtitle="Productive hours against available hours">
          <BarByTypeChart data={data?.utilisationByType || []} tone="success" suffix="%" />
        </Panel>
        <Panel title="Reliability indicators" subtitle="Derived from availability-loss records">
          <div className="grid grid-cols-2 gap-3">
            <Metric icon={Wrench} label="Breakdowns" value={data?.reliability?.breakdownCount ?? "—"} tone="danger" />
            <Metric
              icon={Gauge}
              label="MTTR"
              value={data?.reliability?.mttr != null ? `${data.reliability.mttr} h` : "Unavailable"}
              tone="warning"
            />
            <Metric
              icon={Activity}
              label="MTBF"
              value={data?.reliability?.mtbf != null ? `${data.reliability.mtbf} h` : "Unavailable"}
              tone="primary"
            />
            <Metric icon={CloudLightning} label="External hrs" value={`${externalHours} h`} tone="external" />
          </div>
          <p className="mt-3 text-[11px] text-muted-foreground">
            MTBF and MTTR are only shown when breakdown records exist for the period — they are never estimated.
          </p>
        </Panel>
      </div>

      <Panel title="Availability & utilisation trend" subtitle="Across the selected period">
        {data?.trend?.length ? (
          <TrendChart data={data.trend} />
        ) : (
          <p className="py-16 text-center text-sm text-muted-foreground">No data in this period.</p>
        )}
      </Panel>

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="Breakdown analysis" subtitle="Top availability-loss reasons by hours">
          {breakdownReasons.length ? (
            <TopReasonsList data={breakdownReasons} />
          ) : (
            <p className="py-12 text-center text-sm text-muted-foreground">No breakdowns recorded in this period.</p>
          )}
        </Panel>
        <Panel title="Delay composition" subtitle="Where the lost hours sit">
          <div className="space-y-3">
            <CompositionRow label="Availability loss" hours={data?.calculation?.availabilityLossHours || 0} tone="danger" />
            <CompositionRow label="Utilisation loss (operational)" hours={operationalHours} tone="warning" />
            <CompositionRow label="Procedural delays" hours={proceduralHours} tone="primary" />
            <CompositionRow label="External influence" hours={externalHours} tone="external" />
          </div>
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-border/70 bg-white/[0.02] px-3 py-2">
            <CalendarClock className="h-3.5 w-3.5 text-muted-foreground" />
            <p className="text-[11px] text-muted-foreground">
              External influence is reported separately and is not treated as a mechanical availability loss unless the
              site KPI rule says so.
            </p>
          </div>
        </Panel>
      </div>

      <Panel title="Machine performance" subtitle="Click a column to sort" bodyClassName="px-0 py-0">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead>
              <tr className="border-b border-border/60 text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
                {[
                  { key: "machine_no", label: "Machine", align: "left" },
                  { key: "category_code", label: "Fleet", align: "left" },
                  { key: "availability", label: "Availability", align: "right" },
                  { key: "utilisation", label: "Utilisation", align: "right" },
                  { key: "availability_loss_hours", label: "Downtime h", align: "right" },
                  { key: "utilisation_loss_hours", label: "Idle h", align: "right" },
                  { key: "external_hours", label: "External h", align: "right" },
                  { key: "breakdowns", label: "Breakdowns", align: "right" },
                ].map((col) => (
                  <th key={col.key} className={cn("px-4 py-2.5 font-semibold", col.align === "right" && "text-right")}>
                    <button onClick={() => toggleSort(col.key)} className="inline-flex items-center gap-1 hover:text-white">
                      {col.label}
                      <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {rows.map((r) => (
                <tr key={r.machine_no} className="hover:bg-white/[0.02]">
                  <td className="num px-4 py-2 font-heading font-semibold text-white">{r.machine_no}</td>
                  <td className="px-4 py-2 text-xs text-muted-foreground">{r.category_code}</td>
                  <td className={cn("num px-4 py-2 text-right", r.availability < 85 ? "text-danger" : "text-white")}>
                    {r.availability}%
                  </td>
                  <td className={cn("num px-4 py-2 text-right", r.utilisation < 70 ? "text-warning" : "text-white")}>
                    {r.utilisation}%
                  </td>
                  <td className="num px-4 py-2 text-right text-xs text-muted-foreground">{r.availability_loss_hours}</td>
                  <td className="num px-4 py-2 text-right text-xs text-muted-foreground">{r.utilisation_loss_hours}</td>
                  <td className="num px-4 py-2 text-right text-xs text-external">{r.external_hours}</td>
                  <td className="num px-4 py-2 text-right text-xs text-white">{r.breakdowns}</td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-sm text-muted-foreground">
                    No machine data for this period.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}

function Metric({ icon: Icon, label, value, tone }) {
  const map = {
    danger: "text-danger bg-danger/12 ring-danger/30",
    warning: "text-warning bg-warning/12 ring-warning/30",
    primary: "text-primary bg-primary/12 ring-primary/30",
    external: "text-external bg-external/12 ring-external/30",
  };
  return (
    <div className="rounded-xl border border-border/70 bg-white/[0.02] p-3">
      <span className={cn("grid h-7 w-7 place-items-center rounded-lg ring-1", map[tone])}>
        <Icon className="h-3.5 w-3.5" />
      </span>
      <p className="mt-2 text-[10px] uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className="num font-heading text-base font-semibold text-white">{value}</p>
    </div>
  );
}

function CompositionRow({ label, hours, tone }) {
  const color = TONE_COLOR[tone];
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <span className="text-xs text-white">{label}</span>
        <span className="num text-xs font-semibold text-white">{hours} h</span>
      </div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
        <div
          className="h-full rounded-full transition-[width] duration-700"
          style={{ width: `${Math.min(100, (hours / Math.max(1, hours * 2)) * 100)}%`, background: color }}
        />
      </div>
    </div>
  );
}