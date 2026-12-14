import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Search, LayoutGrid, Rows3, Loader2, Plus } from "lucide-react";
import Panel from "@/components/dashboard/Panel";
import MachineCard from "@/components/fleet/MachineCard";
import MachineDetailDialog from "@/components/fleet/MachineDetailDialog";
import AddMachineDialog from "@/components/fleet/AddMachineDialog";
import BookingWizard from "@/components/dispatch/BookingWizard";
import { useAuth } from "@/lib/AuthContext";
import { useSnapshot } from "@/lib/use-fleet";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/fleet")({
  ssr: false,
  validateSearch: (search) => ({ q: typeof search?.q === "string" ? search.q : undefined }),
  head: () => ({ meta: [{ title: "Fleet Overview — Vantyx FLEETIQ" }] }),
  component: FleetPage,
});

const FILTERS = [
  { id: "all", label: "All" },
  { id: "operating", label: "Operating" },
  { id: "available", label: "Standby" },
  { id: "breakdown", label: "Breakdown" },
  { id: "delay", label: "Delay" },
  { id: "external", label: "External" },
  { id: "inactive", label: "Inactive" },
];

function FleetPage() {
  const { data, isLoading } = useSnapshot();
  const { user } = useAuth();
  const search = Route.useSearch();
  const [query, setQuery] = useState(search?.q || "");
  const [filter, setFilter] = useState("all");
  const [compact, setCompact] = useState(false);
  const [selected, setSelected] = useState(null);
  const [booking, setBooking] = useState(null);
  const [adding, setAdding] = useState(false);

  const equipment = data?.equipment || [];
  const categories = data?.categories || [];

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    return categories
      .map((c) => ({
        ...c,
        machines: equipment
          .filter((m) => m.category_code === c.code)
          .filter((m) => (filter === "all" ? true : (m.lifecycle_status === "inactive" ? "inactive" : m.live_status) === filter))
          .filter((m) => (q ? m.machine_no.toLowerCase().includes(q) : true))
          .sort((a, b) => a.machine_no.localeCompare(b.machine_no)),
      }))
      .filter((g) => g.machines.length > 0);
  }, [categories, equipment, filter, query]);

  const totals = FILTERS.reduce((acc, f) => {
    acc[f.id] = equipment.filter((m) =>
      f.id === "all" ? true : (m.lifecycle_status === "inactive" ? "inactive" : m.live_status) === f.id
    ).length;
    return acc;
  }, {});

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-primary">Live board</p>
          <h1 className="mt-1.5 font-heading text-2xl font-semibold text-white sm:text-3xl">Fleet Overview</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {data?.site?.name || "Site"} · {equipment.length} machines registered
          </p>
        </div>
        <div className="flex items-center gap-2">
          {user?.role === "admin" && (
            <button
              onClick={() => setAdding(true)}
              className="flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-white hover:bg-primary/90"
            >
              <Plus className="h-4 w-4" /> Add machine
            </button>
          )}
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Machine number…"
              className="h-9 w-44 rounded-lg border border-border/80 bg-white/[0.03] pl-9 pr-3 text-sm text-white placeholder:text-muted-foreground/70 focus:border-primary/60 focus:outline-none"
            />
          </div>
          <button
            onClick={() => setCompact((v) => !v)}
            className="grid h-9 w-9 place-items-center rounded-lg border border-border/80 bg-white/[0.03] text-muted-foreground hover:text-white"
            title={compact ? "Expanded view" : "Compact view"}
          >
            {compact ? <LayoutGrid className="h-4 w-4" /> : <Rows3 className="h-4 w-4" />}
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            onClick={() => setFilter(f.id)}
            className={cn(
              "flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors",
              filter === f.id ? "bg-primary text-white" : "bg-white/5 text-muted-foreground hover:text-white"
            )}
          >
            {f.label}
            <span className={cn("num rounded px-1 text-[10px]", filter === f.id ? "bg-white/20" : "bg-white/10")}>
              {totals[f.id] || 0}
            </span>
          </button>
        ))}
      </div>

      {isLoading && !data ? (
        <div className="flex items-center gap-2 py-16 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading fleet status
        </div>
      ) : groups.length === 0 ? (
        <Panel title="No machines match" subtitle="Adjust the search or filter">
          <p className="py-8 text-center text-sm text-muted-foreground">
            Nothing to show. Register equipment in Administration to populate the board.
          </p>
        </Panel>
      ) : (
        <div className="space-y-4">
          {groups.map((group) => (
            <section key={group.code} className="panel p-4">
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <h3 className="font-heading text-sm font-semibold text-white">{group.name}</h3>
                  <span className="rounded-md bg-white/5 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {group.code}
                  </span>
                </div>
                <p className="num text-xs text-muted-foreground">{group.machines.length} units</p>
              </div>
              <div
                className={cn(
                  "grid gap-2",
                  compact
                    ? "grid-cols-6 sm:grid-cols-10 lg:grid-cols-12"
                    : "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6"
                )}
              >
                {group.machines.map((m) => (
                  <MachineCard key={m.id} machine={m} compact={compact} onClick={() => setSelected(m)} />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      <MachineDetailDialog
        machine={selected}
        snapshot={data}
        onOpenChange={(v) => !v && setSelected(null)}
        onBook={(machine, mode) => {
          setSelected(null);
          setBooking({ machine, mode });
        }}
      />
      <BookingWizard
        open={!!booking}
        onOpenChange={(v) => !v && setBooking(null)}
        mode={booking?.mode || "availability_loss"}
        preselectMachine={booking?.machine}
        snapshot={data}
      />
      <AddMachineDialog open={adding} onOpenChange={setAdding} snapshot={data} />
    </div>
  );
}