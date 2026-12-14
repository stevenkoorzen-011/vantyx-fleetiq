import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Search, CheckCircle2, PencilLine, Loader2, ArrowDownWideNarrow } from "lucide-react";
import Panel from "@/components/dashboard/Panel";
import { TonePill } from "@/components/fleet/StatusPill";
import CloseDelayDialog from "@/components/delays/CloseDelayDialog";
import CorrectDelayDialog from "@/components/delays/CorrectDelayDialog";
import {
  useSnapshot,
  clockTime,
  dateTimeLabel,
  minutesSince,
  CATEGORY_LABEL,
  TONE_BY_CATEGORY,
} from "@/lib/use-fleet";
import { formatMinutes } from "@/lib/shift";
import { cn } from "@/lib/utils";
import { records } from "@/lib/server-fns-records";

export const Route = createFileRoute("/_authed/delays")({
  ssr: false,
  head: () => ({ meta: [{ title: "Active Delays — Vantyx FLEETIQ" }] }),
  component: DelaysPage,
});

const CATS = [
  { id: "all", label: "All" },
  { id: "availability_loss", label: "Breakdowns" },
  { id: "utilisation_loss", label: "Operational" },
  { id: "procedural", label: "Procedural" },
  { id: "external_influence", label: "External" },
];

function DelaysPage() {
  const { data } = useSnapshot();
  const [tab, setTab] = useState("active");
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState("all");
  const [dept, setDept] = useState("all");
  const [closing, setClosing] = useState(null);
  const [correcting, setCorrecting] = useState(null);

  const { data: closed = [], isLoading: loadingClosed } = useQuery({
    queryKey: ["closed-delays", data?.site?.code],
    enabled: !!data?.site?.code,
    queryFn: async () => {
      const since = new Date(Date.now() - 7 * 86400000).toISOString();
      const res = await records("DelayRecord").filter(
        { site_code: data.site.code, status: "closed", start_time: { $gte: since } },
        { sort: "-start_time", limit: 200 }
      );
      return res?.items || [];
    },
  });

  const source = tab === "active" ? data?.openDelays || [] : closed;
  const toneByCategory = useMemo(
    () => new Map((data?.delayCategories || []).map((c) => [c.code, c.tone])),
    [data]
  );

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return source
      .filter((r) => (cat === "all" ? true : r.main_category === cat))
      .filter((r) => (dept === "all" ? true : (r.department || "Unassigned") === dept))
      .filter((r) =>
        q
          ? r.machine_no?.toLowerCase().includes(q) ||
            r.delay_description?.toLowerCase().includes(q) ||
            r.delay_code?.toLowerCase().includes(q)
          : true
      )
      .sort((a, b) =>
        tab === "active" ? Date.parse(a.start_time) - Date.parse(b.start_time) : Date.parse(b.start_time) - Date.parse(a.start_time)
      );
  }, [source, query, cat, dept, tab]);

  const departments = useMemo(() => {
    const set = new Set(source.map((r) => r.department || "Unassigned"));
    return ["all", ...Array.from(set).sort()];
  }, [source]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-primary">Delay control</p>
          <h1 className="mt-1.5 font-heading text-2xl font-semibold text-white sm:text-3xl">Active Delays</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {data?.openDelays?.length || 0} standing · longest first
          </p>
        </div>
        <div className="flex gap-1 rounded-xl border border-border/70 bg-white/[0.02] p-1">
          {[
            { id: "active", label: "Active" },
            { id: "closed", label: "Closed (7d)" },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={cn(
                "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                tab === t.id ? "bg-primary text-white" : "text-muted-foreground hover:text-white"
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Machine, reason or code…"
            className="h-9 w-56 rounded-lg border border-border/80 bg-white/[0.03] pl-9 pr-3 text-sm text-white placeholder:text-muted-foreground/70 focus:border-primary/60 focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap gap-1">
          {CATS.map((c) => (
            <button
              key={c.id}
              onClick={() => setCat(c.id)}
              className={cn(
                "rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors",
                cat === c.id ? "bg-primary text-white" : "bg-white/5 text-muted-foreground hover:text-white"
              )}
            >
              {c.label}
            </button>
          ))}
        </div>
        <select
          value={dept}
          onChange={(e) => setDept(e.target.value)}
          className="h-9 rounded-lg border border-border/80 bg-white/[0.03] px-2 text-xs text-white focus:outline-none"
        >
          {departments.map((d) => (
            <option key={d} value={d} className="bg-card">
              {d === "all" ? "All departments" : d}
            </option>
          ))}
        </select>
        <span className="ml-auto flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <ArrowDownWideNarrow className="h-3.5 w-3.5" /> {tab === "active" ? "Longest standing" : "Most recent"}
        </span>
      </div>

      <Panel bodyClassName="px-0 py-0">
        <div className="hidden grid-cols-12 gap-2 border-b border-border/60 px-5 py-2.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground lg:grid">
          <span className="col-span-1">Machine</span>
          <span className="col-span-2">Type</span>
          <span className="col-span-3">Reason</span>
          <span className="col-span-2">Category</span>
          <span className="col-span-1">Dept</span>
          <span className="col-span-1">Start</span>
          <span className="col-span-1 text-right">Duration</span>
          <span className="col-span-1 text-right">Actions</span>
        </div>

        {rows.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-14 text-center">
            <CheckCircle2 className="h-8 w-8 text-success/60" />
            <p className="text-sm font-medium text-white">{tab === "active" ? "No active delays" : "No closed delays"}</p>
            <p className="text-xs text-muted-foreground">
              {tab === "active" ? "Book a delay from the Dispatch Dashboard." : "Closed delays from the last 7 days appear here."}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-border/60">
            {rows.map((r) => (
              <div
                key={r.id}
                className="grid grid-cols-2 items-center gap-2 px-5 py-3 transition-colors hover:bg-white/[0.02] lg:grid-cols-12"
              >
                <span className="num col-span-1 font-heading text-sm font-semibold text-white">{r.machine_no}</span>
                <span className="col-span-1 truncate text-xs text-muted-foreground lg:col-span-2">
                  {r.category_name || r.category_code}
                </span>
                <span className="col-span-2 flex min-w-0 items-center gap-1.5 lg:col-span-3">
                  <span className="truncate text-sm text-white">{r.delay_description}</span>
                  {r.reclassified && (
                    <span
                      title={`Originally ${r.original_delay_description || "another reason"}`}
                      className="shrink-0 rounded bg-primary/12 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-primary ring-1 ring-primary/30"
                    >
                      Reclassified
                    </span>
                  )}
                </span>
                <span className="col-span-1 flex flex-col items-start gap-1 lg:col-span-2">
                  <TonePill tone={toneByCategory.get(r.delay_category_code) || TONE_BY_CATEGORY[r.main_category]}>
                    {r.delay_category_name || CATEGORY_LABEL[r.main_category]}
                  </TonePill>
                  <span className="text-[9px] uppercase tracking-wider text-muted-foreground">
                    {CATEGORY_LABEL[r.main_category]}
                  </span>
                </span>
                <span className="col-span-1 hidden truncate text-xs text-muted-foreground lg:block">
                  {r.department || "—"}
                </span>
                <span className="num col-span-1 hidden text-xs text-muted-foreground lg:block">
                  {tab === "active" ? clockTime(r.start_time) : dateTimeLabel(r.start_time)}
                </span>
                <span className="num col-span-1 text-right text-sm font-semibold text-white">
                  {formatMinutes(tab === "active" ? minutesSince(r.start_time) : r.duration_minutes)}
                </span>
                <div className="col-span-2 flex justify-end gap-1.5 lg:col-span-1">
                  {tab === "active" ? (
                    <>
                      <button
                        onClick={() => setCorrecting(r)}
                        className="grid h-7 w-7 place-items-center rounded-lg border border-border text-muted-foreground hover:text-white"
                        title="Correct"
                      >
                        <PencilLine className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => setClosing(r)}
                        className="rounded-lg border border-success/40 bg-success/10 px-2 py-1 text-[11px] font-semibold text-success hover:bg-success/20"
                      >
                        Close
                      </button>
                    </>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => setCorrecting(r)}
                        className="grid h-7 w-7 place-items-center rounded-lg border border-border text-muted-foreground hover:text-white"
                        title="Reclassify or correct"
                      >
                        <PencilLine className="h-3.5 w-3.5" />
                      </button>
                      <span className="rounded-md bg-white/5 px-2 py-1 text-[10px] uppercase tracking-wider text-muted-foreground">
                        {r.source === "external_event" ? "External" : r.source === "scheduled" ? "Scheduled" : "Manual"}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
        {loadingClosed && tab === "closed" && (
          <p className="flex items-center gap-2 px-5 py-4 text-xs text-muted-foreground">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading closed delays
          </p>
        )}
      </Panel>

      <CloseDelayDialog delay={closing} onOpenChange={(v) => !v && setClosing(null)} />
      <CorrectDelayDialog
        delay={correcting}
        delayCodes={data?.delayCodes || []}
        categories={data?.delayCategories || []}
        onOpenChange={(v) => !v && setCorrecting(null)}
      />
    </div>
  );
}