import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, Loader2, Save } from "lucide-react";
import Panel from "@/components/dashboard/Panel";
import AdminGuard from "@/components/admin/AdminGuard";
import { Field, Input, Select, Toggle } from "@/components/admin/Field";
import { base44 } from "@/api/base44Client";
import { useSnapshot } from "@/lib/use-fleet";

export const Route = createFileRoute("/_authed/admin/rules")({
  ssr: false,
  head: () => ({ meta: [{ title: "KPI Rules — Vantyx FLEETIQ" }] }),
  component: () => (
    <AdminGuard>
      <RulesAdmin />
    </AdminGuard>
  ),
});

function RulesAdmin() {
  const { data } = useSnapshot();
  const queryClient = useQueryClient();
  const [form, setForm] = useState(null);

  useEffect(() => {
    if (data?.config) setForm({ ...data.config });
  }, [data?.config]);

  const save = useMutation({
    mutationFn: (payload) => {
      const body = { ...payload, config_key: payload.site_code || data?.site?.code };
      if (payload.id) {
        const { id, ...rest } = body;
        return base44.entities.KpiConfig.update(id, rest);
      }
      return base44.entities.KpiConfig.create(body);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["fleet-snapshot"] });
      queryClient.invalidateQueries({ queryKey: ["fleet-analytics"] });
      toast.success("Reporting rules saved — historical records keep their original values");
    },
    onError: (e) => toast.error(e?.message || "Rules could not be saved"),
  });

  const saveSite = useMutation({
    mutationFn: (payload) => base44.entities.Site.update(data.site.id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["fleet-snapshot"] });
      toast.success("Site settings saved");
    },
    onError: (e) => toast.error(e?.message || "Site could not be saved"),
  });

  if (!form) return <p className="py-10 text-sm text-muted-foreground">Loading configuration…</p>;

  const set = (patch) => setForm({ ...form, ...patch });

  return (
    <div className="space-y-5">
      <div>
        <Link to="/admin" className="mb-2 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-white">
          <ArrowLeft className="h-3.5 w-3.5" /> Administration
        </Link>
        <h1 className="font-heading text-2xl font-semibold text-white">KPI rules, alerts & sites</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          These rules decide how every availability and utilisation figure is calculated for {data?.site?.name}.
        </p>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="Availability & utilisation rules" subtitle="Applied to every calculation on this site">
          <div className="space-y-3">
            <Field
              label="Scheduled hours basis"
              hint="Calendar uses all hours in the period; shift uses only configured shift windows."
            >
              <Select value={form.scheduled_hours_mode} onChange={(e) => set({ scheduled_hours_mode: e.target.value })}>
                <option value="calendar" className="bg-card">Calendar hours (24/7)</option>
                <option value="shift" className="bg-card">Shift hours only</option>
              </Select>
            </Field>
            <Field label="Planned maintenance treatment">
              <Select
                value={form.planned_maintenance_treatment}
                onChange={(e) => set({ planned_maintenance_treatment: e.target.value })}
              >
                <option value="availability_loss" className="bg-card">Count as availability loss</option>
                <option value="exclude" className="bg-card">Exclude from availability</option>
              </Select>
            </Field>
            <Field label="Procedural delay treatment">
              <Select value={form.procedural_treatment} onChange={(e) => set({ procedural_treatment: e.target.value })}>
                <option value="utilisation_loss" className="bg-card">Count as utilisation loss</option>
                <option value="exclude" className="bg-card">Exclude from utilisation</option>
              </Select>
            </Field>
            <Field
              label="External influence treatment"
              hint="Site-approved KPI rule. External hours are reported separately by default."
            >
              <Select value={form.external_treatment} onChange={(e) => set({ external_treatment: e.target.value })}>
                <option value="external_separate" className="bg-card">Report separately (recommended)</option>
                <option value="availability_loss" className="bg-card">Count as availability loss</option>
                <option value="exclude" className="bg-card">Exclude entirely</option>
              </Select>
            </Field>
            <Toggle
              checked={form.exclude_inactive_equipment !== false}
              onChange={(v) => set({ exclude_inactive_equipment: v })}
              label="Exclude inactive equipment from KPIs"
            />
          </div>
        </Panel>

        <Panel title="Notifications & video wall" subtitle="Thresholds that keep the control room informed">
          <div className="space-y-3">
            <Field label="Breakdown alert threshold (minutes)" hint="Alert when a breakdown runs longer than this.">
              <Input
                type="number"
                value={form.breakdown_alert_minutes}
                onChange={(e) => set({ breakdown_alert_minutes: Number(e.target.value) })}
              />
            </Field>
            <Field label="External influence alert threshold (minutes)">
              <Input
                type="number"
                value={form.external_alert_minutes}
                onChange={(e) => set({ external_alert_minutes: Number(e.target.value) })}
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Repeat breakdown count">
                <Input
                  type="number"
                  value={form.repeat_breakdown_count}
                  onChange={(e) => set({ repeat_breakdown_count: Number(e.target.value) })}
                />
              </Field>
              <Field label="Within days">
                <Input
                  type="number"
                  value={form.repeat_breakdown_window_days}
                  onChange={(e) => set({ repeat_breakdown_window_days: Number(e.target.value) })}
                />
              </Field>
            </div>
            <Field label="Video wall refresh (seconds)">
              <Input
                type="number"
                value={form.video_wall_refresh_seconds}
                onChange={(e) => set({ video_wall_refresh_seconds: Number(e.target.value) })}
              />
            </Field>
          </div>
        </Panel>
      </div>

      <div className="flex justify-end">
        <button
          disabled={save.isPending}
          onClick={() => save.mutate(form)}
          className="flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white hover:bg-primary/90 disabled:opacity-60"
        >
          {save.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Save reporting rules
        </button>
      </div>

      <Panel title="Site settings" subtitle="Names, timezone and operational areas">
        {data?.site && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Site name">
              <Input
                defaultValue={data.site.name}
                onBlur={(e) => saveSite.mutate({ name: e.target.value })}
              />
            </Field>
            <Field label="Location">
              <Input
                defaultValue={data.site.location || ""}
                onBlur={(e) => saveSite.mutate({ location: e.target.value })}
              />
            </Field>
            <Field label="Timezone">
              <Input
                defaultValue={data.site.timezone || "Africa/Johannesburg"}
                onBlur={(e) => saveSite.mutate({ timezone: e.target.value })}
              />
            </Field>
            <Field label="Operational areas" hint="Comma separated">
              <Input
                defaultValue={(data.site.operational_areas || []).join(", ")}
                onBlur={(e) =>
                  saveSite.mutate({
                    operational_areas: e.target.value
                      .split(",")
                      .map((s) => s.trim())
                      .filter(Boolean),
                  })
                }
              />
            </Field>
          </div>
        )}
      </Panel>
    </div>
  );
}