import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Search, Loader2 } from "lucide-react";
import Panel from "@/components/dashboard/Panel";
import AdminGuard from "@/components/admin/AdminGuard";
import { dateTimeLabel } from "@/lib/use-fleet";
import { records } from "@/lib/server-fns-records";

export const Route = createFileRoute("/_authed/admin/audit")({
  ssr: false,
  head: () => ({ meta: [{ title: "Audit Trail — Vantyx FLEETIQ" }] }),
  component: () => (
    <AdminGuard>
      <AuditPage />
    </AdminGuard>
  ),
});

function AuditPage() {
  const [query, setQuery] = useState("");

  const { data: logs = [], isLoading } = useQuery({
    queryKey: ["audit-log"],
    queryFn: async () => {
      const res = await records("AuditLog").list({ sort: "-created_date", limit: 200 });
      return res?.items || [];
    },
  });

  const rows = logs.filter((l) =>
    query
      ? [l.action, l.description, l.actor_name, l.machine_no]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(query.toLowerCase())
      : true
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Link to="/admin" className="mb-2 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-white">
            <ArrowLeft className="h-3.5 w-3.5" /> Administration
          </Link>
          <h1 className="font-heading text-2xl font-semibold text-white">Audit trail</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Every booking, closure, correction and configuration change is recorded
          </p>
        </div>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search actions, machines, users…"
            className="h-9 w-64 rounded-lg border border-border/80 bg-white/[0.03] pl-9 pr-3 text-sm text-white focus:border-primary/60 focus:outline-none"
          />
        </div>
      </div>

      <Panel bodyClassName="px-0 py-0">
        {isLoading ? (
          <p className="flex items-center gap-2 px-5 py-10 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading audit entries
          </p>
        ) : rows.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-muted-foreground">No audit entries yet.</p>
        ) : (
          <div className="divide-y divide-border/50">
            {rows.map((l) => (
              <div key={l.id} className="flex flex-wrap items-center gap-3 px-5 py-2.5">
                <span className="w-40 shrink-0 truncate text-[11px] font-semibold uppercase tracking-wider text-primary">
                  {l.action}
                </span>
                <span className="min-w-0 flex-1 truncate text-sm text-white">{l.description || "—"}</span>
                <span className="num hidden w-16 shrink-0 text-xs text-muted-foreground sm:block">{l.machine_no || ""}</span>
                <span className="w-32 shrink-0 truncate text-xs text-muted-foreground">{l.actor_name}</span>
                <span className="num w-32 shrink-0 text-right text-xs text-muted-foreground">
                  {dateTimeLabel(l.created_date)}
                </span>
              </div>
            ))}
          </div>
        )}
      </Panel>
    </div>
  );
}