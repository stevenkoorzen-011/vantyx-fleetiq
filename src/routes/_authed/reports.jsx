import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Download, Printer, FileText, Loader2 } from "lucide-react";
import Panel from "@/components/dashboard/Panel";
import PeriodFilter from "@/components/dashboard/PeriodFilter";
import { TonePill } from "@/components/fleet/StatusPill";
import { getPeriodRecords } from "@/lib/server-fns";
import { useAnalytics, usePeriod, useActiveSite, CATEGORY_LABEL, TONE_BY_CATEGORY, dateTimeLabel } from "@/lib/use-fleet";
import { downloadCsv, printReport } from "@/lib/export";
import { formatMinutes } from "@/lib/shift";
import VantyxLogo from "@/components/brand/VantyxLogo";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/reports")({
  ssr: false,
  head: () => ({ meta: [{ title: "Reports — Vantyx FLEETIQ" }] }),
  component: ReportsPage,
});

const TYPES = [
  { id: "shift", label: "Shift Report", preset: "shift", blurb: "Current shift performance and events" },
  { id: "daily", label: "Daily Report", preset: "today", blurb: "Today's fleet performance summary" },
  { id: "weekly", label: "Weekly Report", preset: "7d", blurb: "Seven-day trend and breakdown frequency" },
  { id: "monthly", label: "Monthly Report", preset: "30d", blurb: "Thirty-day reliability and fleet comparison" },
];

function ReportsPage() {
  const [type, setType] = useState(TYPES[0]);
  const [period, setPeriod] = usePeriod("shift");
  const [siteCode] = useActiveSite();
  const { data: analytics } = useAnalytics(period);

  const { data: detail, isLoading } = useQuery({
    queryKey: ["report-records", siteCode, period.preset, period.from, period.to],
    queryFn: () =>
      getPeriodRecords({
        data: {
          siteCode: siteCode || undefined,
          preset: period.preset,
          from: period.from || undefined,
          to: period.to || undefined,
          limit: 800,
        },
      }),
  });

  const records = detail?.records || [];
  const events = detail?.events || [];
  const k = analytics?.kpis;

  const choose = (t) => {
    setType(t);
    setPeriod({ preset: t.preset, from: "", to: "" });
  };

  const exportCsv = () => {
    const rows = records.map((r) => ({
      Machine: r.machine_no,
      Fleet: r.category_code,
      Reason: r.delay_description,
      "Delay category": r.delay_category_name || r.subcategory || "",
      Category: CATEGORY_LABEL[r.main_category] || r.main_category,
      Department: r.department,
      Shift: r.shift_name,
      Start: dateTimeLabel(r.start_time),
      End: r.end_time ? dateTimeLabel(r.end_time) : "Open",
      "Duration (min)": r.status === "closed" ? r.duration_minutes : "",
      Status: r.status,
      Source: r.source,
    }));
    downloadCsv(`vantyx-fleetiq-${type.id}-${new Date().toISOString().slice(0, 10)}.csv`, rows);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between print:hidden">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-primary">Reporting</p>
          <h1 className="mt-1.5 font-heading text-2xl font-semibold text-white sm:text-3xl">Reports</h1>
          <p className="mt-1 text-sm text-muted-foreground">{type.blurb}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <PeriodFilter value={period} onChange={setPeriod} />
          <button
            onClick={exportCsv}
            className="flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-muted-foreground hover:text-white"
          >
            <Download className="h-3.5 w-3.5" /> CSV / Excel
          </button>
          <button
            onClick={printReport}
            className="flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-white hover:bg-primary/90"
          >
            <Printer className="h-3.5 w-3.5" /> Print / PDF
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5 print:hidden">
        {TYPES.map((t) => (
          <button
            key={t.id}
            onClick={() => choose(t)}
            className={cn(
              "flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
              type.id === t.id ? "bg-primary text-white" : "bg-white/5 text-muted-foreground hover:text-white"
            )}
          >
            <FileText className="h-3.5 w-3.5" /> {t.label}
          </button>
        ))}
      </div>

      <div className="panel overflow-hidden">
        <div className="border-b border-border/60 bg-white/[0.02] px-6 py-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <VantyxLogo width={128} className="mb-2.5" />
              <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-primary">Vantyx FLEETIQ</p>
              <h2 className="mt-1 font-heading text-xl font-semibold text-white">
                {type.label} — {detail?.site?.name || analytics?.site?.name || "Site"}
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {detail?.period?.label || analytics?.period?.label} · generated{" "}
                {new Date().toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}
              </p>
            </div>
            {isLoading && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 px-6 py-5 sm:grid-cols-3 lg:grid-cols-6">
          <Summary label="Total fleet" value={k?.totalFleet ?? "—"} />
          <Summary label="Availability" value={k ? `${k.availability}%` : "—"} tone="primary" />
          <Summary label="Utilisation" value={k ? `${k.utilisation}%` : "—"} tone="success" />
          <Summary label="Delay hours" value={k?.delayHours ?? "—"} tone="warning" />
          <Summary label="Breakdowns" value={k?.breakdown ?? "—"} tone="danger" />
          <Summary label="External" value={k?.external ?? "—"} tone="external" />
        </div>

        <Section title="Fleet summary by equipment type">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border/60 text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
                <th className="px-6 py-2 text-left font-semibold">Fleet</th>
                <th className="px-3 py-2 text-right font-semibold">Availability</th>
                <th className="px-6 py-2 text-right font-semibold">Utilisation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {(analytics?.availabilityByType || []).map((row, i) => {
                const util = analytics?.utilisationByType?.[i];
                return (
                  <tr key={row.name}>
                    <td className="px-6 py-2 text-white">{row.name}</td>
                    <td className="num px-3 py-2 text-right text-white">{row.value}%</td>
                    <td className="num px-6 py-2 text-right text-white">{util?.value ?? "—"}%</td>
                  </tr>
                );
              })}
              {(analytics?.availabilityByType || []).length === 0 && (
                <tr>
                  <td colSpan={3} className="px-6 py-6 text-center text-xs text-muted-foreground">
                    No equipment data for this period.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </Section>

        <Section title="Top delay reasons">
          <div className="grid gap-x-8 gap-y-1.5 px-6 py-3 sm:grid-cols-2">
            {(analytics?.topReasons || []).map((r) => (
              <div key={r.reason} className="flex items-baseline justify-between gap-3">
                <span className="truncate text-xs text-white">{r.reason}</span>
                <span className="num shrink-0 text-xs text-muted-foreground">{r.hours} h</span>
              </div>
            ))}
            {(analytics?.topReasons || []).length === 0 && (
              <p className="text-xs text-muted-foreground">No delays recorded.</p>
            )}
          </div>
        </Section>

        <Section title={`Delay register (${records.length} records)`}>
          <div className="max-h-[360px] overflow-auto">
            <table className="w-full min-w-[680px] text-sm">
              <thead className="sticky top-0 bg-card">
                <tr className="border-b border-border/60 text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
                  <th className="px-6 py-2 text-left font-semibold">Machine</th>
                  <th className="px-3 py-2 text-left font-semibold">Reason</th>
                  <th className="px-3 py-2 text-left font-semibold">Delay category</th>
                  <th className="px-3 py-2 text-left font-semibold">Classification</th>
                  <th className="px-3 py-2 text-left font-semibold">Shift</th>
                  <th className="px-3 py-2 text-right font-semibold">Duration</th>
                  <th className="px-6 py-2 text-right font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {records.slice(0, 200).map((r) => (
                  <tr key={r.id}>
                    <td className="num px-6 py-1.5 font-semibold text-white">{r.machine_no}</td>
                    <td className="px-3 py-1.5 text-xs text-white/85">{r.delay_description}</td>
                    <td className="px-3 py-1.5">
                      <TonePill tone={TONE_BY_CATEGORY[r.main_category]}>
                        {r.delay_category_name || r.subcategory || "Unclassified"}
                      </TonePill>
                    </td>
                    <td className="px-3 py-1.5 text-[11px] text-muted-foreground">
                      {CATEGORY_LABEL[r.main_category] || r.main_category}
                      {r.reclassified && <span className="ml-1 text-primary">· reclassified</span>}
                    </td>
                    <td className="px-3 py-1.5 text-xs text-muted-foreground">{r.shift_name || "—"}</td>
                    <td className="num px-3 py-1.5 text-right text-xs text-white">
                      {r.status === "closed" ? formatMinutes(r.duration_minutes) : "open"}
                    </td>
                    <td className="px-6 py-1.5 text-right text-xs capitalize text-muted-foreground">{r.status}</td>
                  </tr>
                ))}
                {records.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-6 py-8 text-center text-xs text-muted-foreground">
                      No delay records in this period.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Section>

        <Section title="External influences">
          {events.length === 0 ? (
            <p className="px-6 py-3 text-xs text-muted-foreground">No external events in this period.</p>
          ) : (
            <div className="divide-y divide-border/50">
              {events.map((e) => (
                <div key={e.id} className="flex flex-wrap items-center gap-3 px-6 py-2">
                  <span className="min-w-0 flex-1 truncate text-xs text-white">{e.title}</span>
                  <span className="num text-xs text-muted-foreground">{dateTimeLabel(e.start_time)}</span>
                  <span className="num text-xs text-muted-foreground">{e.affected_machine_count || 0} machines</span>
                  <span className="num w-16 text-right text-xs font-semibold text-white">
                    {formatMinutes(e.duration_minutes)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Section>

        <Section title="Coordinator comments">
          {records.filter((r) => r.comments).length === 0 ? (
            <p className="px-6 py-3 text-xs text-muted-foreground">No comments recorded in this period.</p>
          ) : (
            <div className="space-y-1.5 px-6 py-3">
              {records
                .filter((r) => r.comments)
                .slice(0, 20)
                .map((r) => (
                  <p key={r.id} className="text-xs text-muted-foreground">
                    <span className="num font-semibold text-white">{r.machine_no}</span> — {r.comments}
                  </p>
                ))}
            </div>
          )}
        </Section>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 bg-white/[0.02] px-6 py-3 text-[10px] uppercase tracking-[0.18em] text-muted-foreground/70">
          <span>Vantyx FLEETIQ · Mining Fleet Intelligence &amp; Performance Management</span>
          <span>Powered by Vantyx Systems</span>
        </div>
      </div>
    </div>
  );
}

function Summary({ label, value, tone = "muted" }) {
  const map = {
    primary: "text-primary",
    success: "text-success",
    warning: "text-warning",
    danger: "text-danger",
    external: "text-external",
    muted: "text-white",
  };
  return (
    <div className="rounded-xl border border-border/70 bg-white/[0.02] px-3 py-2">
      <p className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className={cn("num font-heading text-lg font-semibold", map[tone])}>{value}</p>
    </div>
  );
}

function Section({ title, children }) {
  return (
    <div className="border-t border-border/60">
      <p className="px-6 pt-4 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">{title}</p>
      <div className="pb-4">{children}</div>
    </div>
  );
}