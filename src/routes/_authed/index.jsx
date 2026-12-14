import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  CloudLightning,
  Clock,
  Gauge,
  Loader2,
  Radio,
  Timer,
  Truck,
  Wrench,
} from "lucide-react";
import KpiCard from "@/components/dashboard/KpiCard";
import Panel from "@/components/dashboard/Panel";
import PeriodFilter from "@/components/dashboard/PeriodFilter";
import BarByTypeChart from "@/components/dashboard/BarByTypeChart";
import DelayDonut from "@/components/dashboard/DelayDonut";
import TopReasonsList from "@/components/dashboard/TopReasonsList";
import TrendChart from "@/components/dashboard/TrendChart";
import CategoryDowntime from "@/components/dashboard/CategoryDowntime";
import { TonePill } from "@/components/fleet/StatusPill";
import { useAnalytics, useSnapshot, usePeriod, TONE_COLOR, CATEGORY_LABEL, TONE_BY_CATEGORY, minutesSince } from "@/lib/use-fleet";
import { formatMinutes } from "@/lib/shift";

export const Route = createFileRoute("/_authed/")({
  ssr: false,
  head: () => ({ meta: [{ title: "Command Centre — Vantyx FLEETIQ" }] }),
  component: CommandCentrePage,
});

function CommandCentrePage() {
  const [period, setPeriod] = usePeriod("shift");
  const [machineId, setMachineId] = useState("");
  const [equipCat, setEquipCat] = useState("");
  const [shiftCode, setShiftCode] = useState("");
  const { data, isLoading, isError } = useAnalytics(period, {
    equipmentId: machineId || undefined,
    equipmentCategory: equipCat || undefined,
    shiftCode: shiftCode || undefined,
  });
  const { data: snapshot } = useSnapshot();

  const k = data?.kpis;
  const downtime = data?.downtimeByCategory || [];
  const filtered = !!(machineId || equipCat || shiftCode);
  const open = [...(snapshot?.openDelays || [])].sort((a, b) => Date.parse(a.start_time) - Date.parse(b.start_time));

  const distribution = (data?.delayDistribution || []).map((d) => ({ ...d, color: TONE_COLOR[d.tone] || TONE_COLOR.muted }));
  const reasons = (data?.topReasons || []).map((r) => ({ ...r, color: TONE_COLOR[r.tone] || TONE_COLOR.muted }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="h-1.5 w-1.5 animate-pulse-soft rounded-full bg-success" />
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-success">Live</p>
            {isLoading && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" />}
          </div>
          <h1 className="mt-2 font-heading text-2xl font-semibold text-white sm:text-3xl">Command Centre</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {data?.site?.name || snapshot?.site?.name || "Fleet"} · {data?.period?.label || "Current shift"}
          </p>
        </div>
        <PeriodFilter value={period} onChange={setPeriod} />
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border/60 bg-white/[0.02] px-3 py-2">
        <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Filter</span>
        <select
          value={machineId}
          onChange={(e) => setMachineId(e.target.value)}
          className="h-8 rounded-lg border border-border/80 bg-white/[0.03] px-2 text-xs text-white focus:outline-none"
        >
          <option value="" className="bg-card">All machines</option>
          {(snapshot?.equipment || []).map((m) => (
            <option key={m.id} value={m.id} className="bg-card">
              {m.machine_no}
            </option>
          ))}
        </select>
        <select
          value={equipCat}
          onChange={(e) => setEquipCat(e.target.value)}
          className="h-8 rounded-lg border border-border/80 bg-white/[0.03] px-2 text-xs text-white focus:outline-none"
        >
          <option value="" className="bg-card">All equipment types</option>
          {(snapshot?.categories || []).map((c) => (
            <option key={c.code} value={c.code} className="bg-card">
              {c.name || c.code}
            </option>
          ))}
        </select>
        <select
          value={shiftCode}
          onChange={(e) => setShiftCode(e.target.value)}
          className="h-8 rounded-lg border border-border/80 bg-white/[0.03] px-2 text-xs text-white focus:outline-none"
        >
          <option value="" className="bg-card">All shifts</option>
          {(snapshot?.shifts || []).map((s) => (
            <option key={s.id || s.code} value={s.code} className="bg-card">
              {s.name}
            </option>
          ))}
        </select>
        {filtered && (
          <button
            onClick={() => {
              setMachineId("");
              setEquipCat("");
              setShiftCode("");
            }}
            className="rounded-lg border border-border/80 px-2 py-1 text-[11px] text-muted-foreground hover:text-white"
          >
            Clear
          </button>
        )}
        <span className="ml-auto text-[11px] text-muted-foreground">
          {data ? `${data.calculation?.machineCount ?? 0} machines in view` : ""}
        </span>
      </div>

      {isError && (
        <div className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">
          Fleet performance could not be loaded. Adjust the period or refresh the page.
        </div>
      )}

      {!data && isLoading ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
          {Array.from({ length: 10 }).map((_, i) => (
            <div key={i} className="h-[104px] animate-pulse rounded-2xl border border-border/60 bg-white/[0.03]" />
          ))}
        </div>
      ) : k ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
          <KpiCard label="Total Fleet" value={k.totalFleet} tone="primary" icon={Truck} hint="Active reporting machines" />
          <KpiCard label="Operating" value={k.operating} tone="success" icon={Activity} hint="Productive right now" />
          <KpiCard label="Available / standby" value={k.available} tone="primary" icon={CheckCircle2} hint="Ready, not operating" />
          <KpiCard label="On Breakdown" value={k.breakdown} tone="danger" icon={Wrench} hint="Mechanical & electrical" />
          <KpiCard label="Operational Delay" value={k.operational} tone="warning" icon={Clock} hint="Available, not producing" />
          <KpiCard label="External Influence" value={k.external} tone="external" icon={CloudLightning} hint="Plant & environment" />
          <KpiCard
            label="Mechanical Availability"
            value={k.availability}
            unit="%"
            tone="primary"
            icon={Gauge}
            progress={k.availability}
            hint="Scheduled hrs less availability loss"
          />
          <KpiCard
            label="Utilisation"
            value={k.utilisation}
            unit="%"
            tone="success"
            icon={Activity}
            progress={k.utilisation}
            hint="Productive vs available hours"
          />
          <KpiCard label="Total Delay Hours" value={k.delayHours} unit="h" tone="warning" icon={Timer} hint={data.period.label} />
          <KpiCard label="Active Breakdowns" value={k.activeBreakdowns} tone="danger" icon={AlertTriangle} hint="Open now" />
        </div>
      ) : null}

      {data?.calculation && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 rounded-xl border border-border/60 bg-white/[0.02] px-4 py-2.5 text-[11px] text-muted-foreground">
          <span className="font-semibold uppercase tracking-[0.14em] text-muted-foreground/80">Calculation</span>
          <span>{data.calculation.machineCount} machines</span>
          <span>{data.calculation.scheduledHours} scheduled hrs</span>
          <span className="text-danger">{data.calculation.availabilityLossHours} availability-loss hrs</span>
          <span className="text-warning">{data.calculation.utilisationLossHours} utilisation-loss hrs</span>
          <span className="text-external">{data.calculation.externalHours} external hrs</span>
          <span className="capitalize">Scheduled basis: {data.calculation.scheduledHoursMode}</span>
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-3">
        <Panel title="Fleet Availability by Equipment Type" subtitle="Percentage of scheduled hours">
          <BarByTypeChart data={data?.availabilityByType || []} tone="primary" suffix="%" />
        </Panel>
        <Panel title="Fleet Utilisation by Equipment Type" subtitle="Productive hours against available hours">
          <BarByTypeChart data={data?.utilisationByType || []} tone="success" suffix="%" />
        </Panel>
        <Panel title="Delay Distribution" subtitle="Hours by delay classification">
          {distribution.length ? (
            <DelayDonut data={distribution} centerValue={k?.delayHours ?? 0} centerLabel="Delay hrs" />
          ) : (
            <p className="py-14 text-center text-sm text-muted-foreground">No delays recorded in this period.</p>
          )}
        </Panel>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Panel title="Fleet Performance Trend" subtitle="Availability and utilisation across the period" className="xl:col-span-2">
          {data?.trend?.length ? (
            <TrendChart data={data.trend} />
          ) : (
            <p className="py-20 text-center text-sm text-muted-foreground">Not enough data in this period yet.</p>
          )}
        </Panel>
        <Panel title="Top Delay Reasons" subtitle="Ranked by total hours">
          {reasons.length ? (
            <TopReasonsList data={reasons} />
          ) : (
            <p className="py-14 text-center text-sm text-muted-foreground">No delays recorded in this period.</p>
          )}
        </Panel>
      </div>

      <Panel
        title="Downtime by Delay Category"
        subtitle="Mechanical, electrical, plant, STRATA, communication and the rest"
      >
        {downtime.length ? (
          <CategoryDowntime data={downtime} />
        ) : (
          <p className="py-12 text-center text-sm text-muted-foreground">No downtime recorded in this period.</p>
        )}
      </Panel>

      <Panel
        title="Longest Active Delays"
        subtitle="Machines currently standing"
        action={
          <Link
            to="/delays"
            className="rounded-lg border border-border/80 px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:border-primary/50 hover:text-white"
          >
            View all
          </Link>
        }
        bodyClassName="px-0 py-0"
      >
        {open.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-12 text-center">
            <CheckCircle2 className="h-8 w-8 text-success/70" />
            <p className="text-sm font-medium text-white">Nothing standing</p>
            <p className="text-xs text-muted-foreground">All reporting machines are operating or available.</p>
          </div>
        ) : (
          <div className="divide-y divide-border/60">
            {open.slice(0, 6).map((d) => (
              <div key={d.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                <span className="num w-16 shrink-0 font-heading text-sm font-semibold text-white">{d.machine_no}</span>
                <span className="hidden w-40 shrink-0 truncate text-xs text-muted-foreground sm:block">
                  {d.category_name || d.category_code}
                </span>
                <span className="min-w-0 flex-1 truncate text-sm text-white">{d.delay_description}</span>
                <TonePill tone={TONE_BY_CATEGORY[d.main_category]}>{CATEGORY_LABEL[d.main_category]}</TonePill>
                <span className="num w-20 shrink-0 text-right text-sm font-semibold text-white">
                  {formatMinutes(minutesSince(d.start_time))}
                </span>
              </div>
            ))}
          </div>
        )}
        <div className="flex items-center justify-between border-t border-border/60 px-5 py-3">
          <p className="text-xs text-muted-foreground">
            {k ? `${k.totalFleet} reporting machines at ${data?.site?.name || "this site"}` : "Loading fleet"}
          </p>
          <Link
            to="/dispatch"
            className="flex items-center gap-2 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-primary/90"
          >
            <Radio className="h-3.5 w-3.5" /> Book a delay
          </Link>
        </div>
      </Panel>
    </div>
  );
}