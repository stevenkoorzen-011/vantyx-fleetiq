import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  AlertTriangle,
  CloudLightning,
  Clock,
  Loader2,
  Radio,
  Truck,
  Wrench,
  ArrowRight,
  CheckCircle2,
} from "lucide-react";
import Panel from "@/components/dashboard/Panel";
import StatusPill, { TonePill } from "@/components/fleet/StatusPill";
import BookingWizard from "@/components/dispatch/BookingWizard";
import CloseDelayDialog from "@/components/delays/CloseDelayDialog";
import { useSnapshot, clockTime, minutesSince, CATEGORY_LABEL, TONE_BY_CATEGORY } from "@/lib/use-fleet";
import { resolveShift, formatMinutes } from "@/lib/shift";
import { cn } from "@/lib/utils";

const ACTIONS = [
  {
    key: "book",
    label: "Book Delay",
    hint: "Any reason — mechanical, plant, radio, STRATA",
    icon: Wrench,
    cls: "border-primary/30 bg-primary/10 hover:border-primary/60 hover:bg-primary/15",
    iconCls: "bg-primary/15 text-primary ring-primary/30",
  },
];

function DispatchPage() {
  const { data, isLoading } = useSnapshot();
  const [wizard, setWizard] = useState(null);
  const [closing, setClosing] = useState(null);

  const shift = resolveShift(new Date(), data?.shifts || [], data?.config?.timezone);
  const equipment = data?.equipment || [];
  const open = data?.openDelays || [];

  const counts = {
    operating: equipment.filter((e) => e.live_status === "operating").length,
    available: equipment.filter((e) => e.live_status === "available").length,
    breakdown: equipment.filter((e) => e.live_status === "breakdown").length,
    delay: equipment.filter((e) => e.live_status === "delay").length,
    external: equipment.filter((e) => e.live_status === "external").length,
  };

  const standing = [...open].sort((a, b) => Date.parse(a.start_time) - Date.parse(b.start_time));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-primary">Dispatch</p>
          <h1 className="mt-1.5 font-heading text-2xl font-semibold text-white sm:text-3xl">Dispatch Dashboard</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {data?.site?.name || "No site selected"} · {shift?.name || "Shift not configured"} ·{" "}
            {new Date().toLocaleDateString("en-GB", { weekday: "long", day: "2-digit", month: "long" })}
          </p>
        </div>
        {isLoading && (
          <span className="flex items-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Syncing fleet
          </span>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {ACTIONS.map((a) => {
          const Icon = a.icon;
          return (
            <button
              key={a.key}
              onClick={() => setWizard(a.key)}
              className={cn(
                "group flex items-center gap-4 rounded-2xl border p-4 text-left transition-all duration-200",
                a.cls
              )}
            >
              <span className={cn("grid h-12 w-12 shrink-0 place-items-center rounded-xl ring-1", a.iconCls)}>
                <Icon className="h-6 w-6" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-heading text-base font-semibold text-white">{a.label}</span>
                <span className="block truncate text-xs text-muted-foreground">{a.hint}</span>
              </span>
              <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-1 group-hover:text-white" />
            </button>
          );
        })}
        <Link
          to="/external"
          className="group flex items-center gap-4 rounded-2xl border border-external/30 bg-external/10 p-4 text-left transition-all duration-200 hover:border-external/60 hover:bg-external/15"
        >
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-external/15 text-external ring-1 ring-external/30">
            <CloudLightning className="h-6 w-6" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-heading text-base font-semibold text-white">Book External Influence</span>
            <span className="block truncate text-xs text-muted-foreground">Plant, crusher, weather — many machines</span>
          </span>
          <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-1 group-hover:text-white" />
        </Link>
        <Link
          to="/fleet"
          className="group flex items-center gap-4 rounded-2xl border border-border bg-white/[0.03] p-4 text-left transition-all duration-200 hover:border-primary/50 hover:bg-primary/5"
        >
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-primary/15 text-primary ring-1 ring-primary/30">
            <Truck className="h-6 w-6" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-heading text-base font-semibold text-white">Fleet Overview</span>
            <span className="block truncate text-xs text-muted-foreground">Live status of every machine</span>
          </span>
          <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-1 group-hover:text-white" />
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <MiniStat label="Operating" value={counts.operating} tone="success" />
        <MiniStat label="Standby" value={counts.available} tone="primary" />
        <MiniStat label="Breakdown" value={counts.breakdown} tone="danger" />
        <MiniStat label="Operational" value={counts.delay} tone="warning" />
        <MiniStat label="External" value={counts.external} tone="external" />
        <MiniStat label="Standing" value={standing.length} tone="muted" />
      </div>

      <Panel
        title="Currently standing"
        subtitle="Open breakdowns, delays and external influences"
        action={
          <Link
            to="/delays"
            className="rounded-lg border border-border/80 px-3 py-1.5 text-xs font-medium text-muted-foreground hover:border-primary/50 hover:text-white"
          >
            Manage all
          </Link>
        }
        bodyClassName="px-0 py-0"
      >
        {standing.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-12 text-center">
            <CheckCircle2 className="h-8 w-8 text-success/70" />
            <p className="text-sm font-medium text-white">No active delays</p>
            <p className="text-xs text-muted-foreground">Every reporting machine is operating or available.</p>
          </div>
        ) : (
          <div className="divide-y divide-border/60">
            {standing.map((d) => (
              <div key={d.id} className="flex flex-wrap items-center gap-3 px-5 py-3 transition-colors hover:bg-white/[0.02]">
                <span className="num w-16 shrink-0 font-heading text-sm font-semibold text-white">{d.machine_no}</span>
                <span className="hidden w-32 shrink-0 truncate text-xs text-muted-foreground sm:block">
                  {d.category_name || d.category_code}
                </span>
                <span className="min-w-0 flex-1 truncate text-sm text-white">{d.delay_description}</span>
                <TonePill tone={TONE_BY_CATEGORY[d.main_category]}>
                  {d.delay_category_name || CATEGORY_LABEL[d.main_category]}
                </TonePill>
                <span className="num hidden w-14 shrink-0 text-right text-xs text-muted-foreground md:block">
                  {clockTime(d.start_time)}
                </span>
                <span className="num w-20 shrink-0 text-right text-sm font-semibold text-white">
                  {formatMinutes(minutesSince(d.start_time))}
                </span>
                <button
                  onClick={() => setClosing(d)}
                  className="shrink-0 rounded-lg border border-success/40 bg-success/10 px-2.5 py-1.5 text-[11px] font-semibold text-success transition-colors hover:bg-success/20"
                >
                  Close
                </button>
              </div>
            ))}
          </div>
        )}
      </Panel>

      <Panel title="Fleet at a glance" subtitle="Live status by equipment type" bodyClassName="px-4 py-4">
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {(data?.categories || []).map((c) => {
            const list = equipment.filter((e) => e.category_code === c.code);
            if (!list.length) return null;
            return (
              <div key={c.code} className="rounded-xl border border-border/70 bg-white/[0.02] p-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold uppercase tracking-wider text-white">{c.code}</p>
                  <p className="num text-xs text-muted-foreground">{list.length} units</p>
                </div>
                <div className="mt-2 flex flex-wrap gap-1">
                  {list.map((m) => (
                    <span
                      key={m.id}
                      title={`${m.machine_no} — ${m.live_status}`}
                      className={cn(
                        "num rounded px-1.5 py-0.5 text-[10px] font-semibold ring-1",
                        m.live_status === "breakdown"
                          ? "bg-danger/15 text-danger ring-danger/30"
                          : m.live_status === "external"
                          ? "bg-external/15 text-external ring-external/30"
                          : m.live_status === "delay"
                          ? "bg-warning/15 text-warning ring-warning/30"
                          : m.live_status === "available"
                          ? "bg-info/15 text-info ring-info/30"
                          : "bg-success/12 text-success ring-success/25"
                      )}
                    >
                      {m.machine_no}
                    </span>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </Panel>

      <BookingWizard open={!!wizard} onOpenChange={(v) => setWizard(v ? wizard : null)} snapshot={data} />
      <CloseDelayDialog delay={closing} onOpenChange={(v) => !v && setClosing(null)} />
    </div>
  );
}

export const Route = createFileRoute("/_authed/dispatch")({
  ssr: false,
  head: () => ({ meta: [{ title: "Dispatch Dashboard — Vantyx FLEETIQ" }] }),
  component: DispatchPage,
});

function MiniStat({ label, value, tone }) {
  const map = {
    success: "text-success",
    primary: "text-primary",
    danger: "text-danger",
    warning: "text-warning",
    external: "text-external",
    muted: "text-white",
  };
  return (
    <div className="rounded-xl border border-border/70 bg-white/[0.02] px-3 py-2.5">
      <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">{label}</p>
      <p className={cn("num font-heading text-xl font-semibold", map[tone])}>{value}</p>
    </div>
  );
}