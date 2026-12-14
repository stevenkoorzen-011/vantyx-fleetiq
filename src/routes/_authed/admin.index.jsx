import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Truck, Tags, Gauge, Clock, ListChecks, ScrollText, ChevronRight, Building2, AlertTriangle, Layers } from "lucide-react";
import { useSnapshot } from "@/lib/use-fleet";
import { base44 } from "@/api/base44Client";

export const Route = createFileRoute("/_authed/admin/")({
  ssr: false,
  head: () => ({ meta: [{ title: "Administration — Vantyx FLEETIQ" }] }),
  component: AdminHome,
});

function AdminHome() {
  const { data } = useSnapshot();

  const { data: extra } = useQuery({
    queryKey: ["admin-counts", data?.site?.code],
    queryFn: async () => {
      const [schedules, audit] = await Promise.all([
        base44.entities.ProceduralSchedule.list({ limit: 100 }),
        base44.entities.AuditLog.list({ sort: "-created_date", limit: 100 }),
      ]);
      return { schedules: schedules?.items?.length || 0, audit: audit?.items?.length || 0 };
    },
  });

  const starterCount = (data?.equipment || []).filter((e) => e.is_starter).length;

  const cards = [
    {
      to: "/admin/equipment",
      icon: Truck,
      title: "Equipment & categories",
      desc: `${data?.equipment?.length || 0} machines · ${data?.categories?.length || 0} categories`,
      tone: "primary",
    },
    {
      to: "/admin/classification",
      icon: Tags,
      title: "Delay classification",
      desc: `${data?.delayCodes?.length || 0} delay codes configured`,
      tone: "warning",
    },
    {
      to: "/admin/categories",
      icon: Layers,
      title: "Delay categories",
      desc: `${data?.delayCategories?.length || 0} categories · mechanical to environmental`,
      tone: "danger",
    },
    {
      to: "/admin/shifts",
      icon: Clock,
      title: "Shifts & procedural schedules",
      desc: `${data?.shifts?.length || 0} shifts · ${extra?.schedules || 0} schedules`,
      tone: "success",
    },
    {
      to: "/admin/rules",
      icon: Gauge,
      title: "KPI rules, alerts & sites",
      desc: "Reporting formulas, thresholds, sites",
      tone: "external",
    },
    {
      to: "/admin/audit",
      icon: ScrollText,
      title: "Audit trail",
      desc: `${extra?.audit || 0} recent entries`,
      tone: "muted",
    },
  ];

  const toneMap = {
    danger: "text-danger bg-danger/12 ring-danger/30",
    primary: "text-primary bg-primary/12 ring-primary/30",
    warning: "text-warning bg-warning/12 ring-warning/30",
    success: "text-success bg-success/12 ring-success/30",
    external: "text-external bg-external/12 ring-external/30",
    muted: "text-muted-foreground bg-white/5 ring-white/10",
  };

  return (
    <div className="space-y-5">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-primary">System</p>
        <h1 className="mt-1.5 font-heading text-2xl font-semibold text-white sm:text-3xl">Administration</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Configure equipment, classification, shifts and reporting rules. Every change is logged.
        </p>
      </div>

      {starterCount > 0 && (
        <div className="flex items-start gap-3 rounded-xl border border-warning/35 bg-warning/[0.08] px-4 py-3">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
          <div>
            <p className="text-sm font-medium text-white">Starter fleet in place</p>
            <p className="text-xs text-muted-foreground">
              {starterCount} machines are starter records so the system works out of the box. Replace their machine
              numbers, models and areas with your site equipment.
            </p>
            <Link
              to="/admin/equipment"
              className="mt-1.5 inline-block text-xs font-semibold text-warning hover:underline"
            >
              Update equipment →
            </Link>
          </div>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <Link
              key={c.to}
              to={c.to}
              className="panel group flex items-center gap-4 p-4 transition-colors hover:border-white/20"
            >
              <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ring-1 ${toneMap[c.tone]}`}>
                <Icon className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-heading text-sm font-semibold text-white">{c.title}</span>
                <span className="block truncate text-xs text-muted-foreground">{c.desc}</span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
            </Link>
          );
        })}
      </div>

      <div className="panel p-5">
        <h2 className="flex items-center gap-2 font-heading text-sm font-semibold text-white">
          <Building2 className="h-4 w-4 text-primary" /> Sites
        </h2>
        <div className="mt-3 divide-y divide-border/60">
          {(data?.sites || []).map((s) => (
            <div key={s.code} className="flex items-center gap-3 py-2">
              <span className="num w-20 text-xs font-semibold text-white">{s.code}</span>
              <span className="flex-1 truncate text-sm text-white">{s.name}</span>
              <span className="text-xs text-muted-foreground">
                {(data?.equipment || []).filter((e) => e.site_code === s.code).length} machines
              </span>
            </div>
          ))}
        </div>
        <p className="mt-3 text-[11px] text-muted-foreground">
          Switch the active site from the top bar. Reporting is always scoped to one site at a time.
        </p>
      </div>

      <div className="panel p-5">
        <h2 className="flex items-center gap-2 font-heading text-sm font-semibold text-white">
          <ListChecks className="h-4 w-4 text-primary" /> User roles
        </h2>
        <p className="mt-2 text-xs text-muted-foreground">
          Every signed-in user can book and close delays, manage external influences and view reports. Administrators
          additionally manage equipment, delay codes, schedules, KPI rules and can review the audit trail. Invite your
          team from App Users and set the administrator role for control-room leads.
        </p>
      </div>
    </div>
  );
}