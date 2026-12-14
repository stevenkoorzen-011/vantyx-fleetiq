import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus, Loader2, ArrowLeft, Pencil } from "lucide-react";
import Panel from "@/components/dashboard/Panel";
import AdminGuard from "@/components/admin/AdminGuard";
import { Field, Input, Select, Toggle } from "@/components/admin/Field";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { base44 } from "@/api/base44Client";
import { useSnapshot } from "@/lib/use-fleet";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/admin/shifts")({
  ssr: false,
  head: () => ({ meta: [{ title: "Shifts & Schedules — Vantyx FLEETIQ" }] }),
  component: () => (
    <AdminGuard>
      <ShiftsAdmin />
    </AdminGuard>
  ),
});

const RECURRENCE = [
  { id: "every_shift", label: "Every shift" },
  { id: "daily", label: "Daily" },
  { id: "weekly", label: "Weekly" },
  { id: "monthly", label: "Monthly" },
  { id: "selected_days", label: "Selected days" },
];

function ShiftsAdmin() {
  const { data } = useSnapshot();
  const queryClient = useQueryClient();
  const [shiftForm, setShiftForm] = useState(null);
  const [schedForm, setSchedForm] = useState(null);

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["fleet-snapshot"] });
    queryClient.invalidateQueries({ queryKey: ["procedural-schedules"] });
  };

  const { data: schedules = [] } = useQuery({
    queryKey: ["procedural-schedules", data?.site?.code],
    enabled: !!data?.site?.code,
    queryFn: async () => {
      const res = await base44.entities.ProceduralSchedule.filter(
        { site_code: data.site.code },
        { sort: "start_time", limit: 100 }
      );
      return res?.items || [];
    },
  });

  const saveShift = useMutation({
    mutationFn: (payload) => {
      const body = { ...payload, site_code: data?.site?.code, crosses_midnight: payload.start_time >= payload.end_time };
      if (payload.id) {
        const { id, ...rest } = body;
        return base44.entities.ShiftConfig.update(id, rest);
      }
      return base44.entities.ShiftConfig.create(body);
    },
    onSuccess: () => {
      invalidate();
      toast.success("Shift saved");
      setShiftForm(null);
    },
    onError: (e) => toast.error(e?.message || "Shift could not be saved"),
  });

  const saveSchedule = useMutation({
    mutationFn: (payload) => {
      const code = (data?.delayCodes || []).find((c) => c.id === payload.delay_code_id);
      const body = {
        ...payload,
        site_code: data?.site?.code,
        delay_code: code?.code,
        delay_description: code?.description,
        duration_minutes: Number(payload.duration_minutes) || 30,
      };
      if (payload.id) {
        const { id, ...rest } = body;
        return base44.entities.ProceduralSchedule.update(id, rest);
      }
      return base44.entities.ProceduralSchedule.create(body);
    },
    onSuccess: () => {
      invalidate();
      toast.success("Schedule saved");
      setSchedForm(null);
    },
    onError: (e) => toast.error(e?.message || "Schedule could not be saved"),
  });

  const proceduralCodes = (data?.delayCodes || []).filter(
    (c) => c.main_category === "procedural" && c.active !== false
  );

  return (
    <div className="space-y-5">
      <div>
        <Link to="/admin" className="mb-2 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-white">
          <ArrowLeft className="h-3.5 w-3.5" /> Administration
        </Link>
        <h1 className="font-heading text-2xl font-semibold text-white">Shifts & procedural schedules</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Shift windows drive automatic shift allocation. Schedules generate procedural delays each day.
        </p>
      </div>

      <Panel
        title="Shift configuration"
        subtitle="Shifts crossing midnight are supported"
        action={
          <button
            onClick={() => setShiftForm({ name: "", code: "", start_time: "06:00", end_time: "18:00", active: true })}
            className="flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-white hover:bg-primary/90"
          >
            <Plus className="h-3.5 w-3.5" /> Add shift
          </button>
        }
        bodyClassName="px-0 py-0"
      >
        <div className="divide-y divide-border/60">
          {(data?.shifts || []).map((s) => (
            <div key={s.id} className="flex items-center gap-3 px-5 py-3">
              <span className="num w-16 text-xs font-semibold text-primary">{s.code}</span>
              <span className="flex-1 text-sm text-white">{s.name}</span>
              <span className="num text-xs text-muted-foreground">
                {s.start_time} → {s.end_time}
              </span>
              <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
                {s.crosses_midnight ? "Crosses midnight" : "Same day"}
              </span>
              <button
                onClick={() => setShiftForm(s)}
                className="grid h-7 w-7 place-items-center rounded-lg border border-border text-muted-foreground hover:text-white"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      </Panel>

      <Panel
        title="Procedural schedules"
        subtitle="Automatic generation of planned delays"
        action={
          <button
            onClick={() =>
              setSchedForm({
                name: "",
                delay_code_id: proceduralCodes[0]?.id || "",
                fleet_codes: [],
                start_time: "06:00",
                duration_minutes: 30,
                recurrence: "daily",
                active: true,
                require_confirmation: false,
              })
            }
            className="flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-white hover:bg-primary/90"
          >
            <Plus className="h-3.5 w-3.5" /> Add schedule
          </button>
        }
        bodyClassName="px-0 py-0"
      >
        <div className="divide-y divide-border/60">
          {schedules.map((s) => (
            <div key={s.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
              <span className="min-w-0 flex-1 truncate text-sm text-white">{s.name}</span>
              <span className="text-xs text-muted-foreground">{s.delay_description}</span>
              <span className="num text-xs text-white">{s.start_time}</span>
              <span className="text-xs text-muted-foreground">
                {RECURRENCE.find((r) => r.id === s.recurrence)?.label || s.recurrence}
              </span>
              <span className="text-xs text-muted-foreground">{(s.fleet_codes || []).join(", ") || "All fleets"}</span>
              <span
                className={cn(
                  "rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ring-1",
                  s.active === false ? "bg-white/5 text-muted-foreground ring-white/10" : "bg-success/12 text-success ring-success/30"
                )}
              >
                {s.active === false ? "Paused" : "Active"}
              </span>
              <button
                onClick={() => setSchedForm(s)}
                className="grid h-7 w-7 place-items-center rounded-lg border border-border text-muted-foreground hover:text-white"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
          {schedules.length === 0 && (
            <p className="px-5 py-8 text-center text-sm text-muted-foreground">No schedules configured for this site.</p>
          )}
        </div>
      </Panel>

      <Dialog open={!!shiftForm} onOpenChange={(v) => !v && setShiftForm(null)}>
        <DialogContent className="border-border bg-card sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle className="text-base text-white">{shiftForm?.id ? "Edit shift" : "Add shift"}</DialogTitle>
          </DialogHeader>
          {shiftForm && (
            <div className="space-y-3">
              <Field label="Shift name">
                <Input value={shiftForm.name} onChange={(e) => setShiftForm({ ...shiftForm, name: e.target.value })} placeholder="Day Shift" />
              </Field>
              <Field label="Shift code">
                <Input value={shiftForm.code} onChange={(e) => setShiftForm({ ...shiftForm, code: e.target.value.toUpperCase() })} placeholder="DAY" />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Start time">
                  <Input type="time" value={shiftForm.start_time} onChange={(e) => setShiftForm({ ...shiftForm, start_time: e.target.value })} />
                </Field>
                <Field label="End time">
                  <Input type="time" value={shiftForm.end_time} onChange={(e) => setShiftForm({ ...shiftForm, end_time: e.target.value })} />
                </Field>
              </div>
              <Toggle
                checked={shiftForm.active !== false}
                onChange={(v) => setShiftForm({ ...shiftForm, active: v })}
                label="Active"
              />
              <div className="flex justify-end gap-2">
                <button onClick={() => setShiftForm(null)} className="rounded-xl border border-border px-3 py-2 text-sm text-muted-foreground hover:text-white">
                  Cancel
                </button>
                <button
                  disabled={!shiftForm.name || saveShift.isPending}
                  onClick={() => saveShift.mutate(shiftForm)}
                  className="flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary/90 disabled:opacity-50"
                >
                  {saveShift.isPending && <Loader2 className="h-4 w-4 animate-spin" />} Save
                </button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!schedForm} onOpenChange={(v) => !v && setSchedForm(null)}>
        <DialogContent className="border-border bg-card sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle className="text-base text-white">
              {schedForm?.id ? "Edit schedule" : "Add procedural schedule"}
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Generation is idempotent — running it twice never duplicates a booking.
            </DialogDescription>
          </DialogHeader>
          {schedForm && (
            <div className="space-y-3">
              <Field label="Schedule name">
                <Input value={schedForm.name} onChange={(e) => setSchedForm({ ...schedForm, name: e.target.value })} placeholder="Pre-start Inspection" />
              </Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Delay code">
                  <Select
                    value={schedForm.delay_code_id}
                    onChange={(e) => setSchedForm({ ...schedForm, delay_code_id: e.target.value })}
                  >
                    <option value="" className="bg-card">Select…</option>
                    {proceduralCodes.map((c) => (
                      <option key={c.id} value={c.id} className="bg-card">
                        {c.description}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Start time">
                  <Input type="time" value={schedForm.start_time} onChange={(e) => setSchedForm({ ...schedForm, start_time: e.target.value })} />
                </Field>
                <Field label="Duration (minutes)">
                  <Input
                    type="number"
                    value={schedForm.duration_minutes}
                    onChange={(e) => setSchedForm({ ...schedForm, duration_minutes: Number(e.target.value) })}
                  />
                </Field>
                <Field label="Recurrence">
                  <Select value={schedForm.recurrence} onChange={(e) => setSchedForm({ ...schedForm, recurrence: e.target.value })}>
                    {RECURRENCE.map((r) => (
                      <option key={r.id} value={r.id} className="bg-card">
                        {r.label}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
              <Field label="Applicable fleets" hint="Leave empty to skip; select every fleet the schedule applies to">
                <div className="flex flex-wrap gap-1.5">
                  {(data?.categories || []).map((c) => {
                    const on = (schedForm.fleet_codes || []).includes(c.code);
                    return (
                      <button
                        key={c.code}
                        onClick={() =>
                          setSchedForm({
                            ...schedForm,
                            fleet_codes: on
                              ? schedForm.fleet_codes.filter((x) => x !== c.code)
                              : [...(schedForm.fleet_codes || []), c.code],
                          })
                        }
                        className={cn(
                          "rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors",
                          on ? "bg-primary text-white" : "bg-white/5 text-muted-foreground hover:text-white"
                        )}
                      >
                        {c.code}
                      </button>
                    );
                  })}
                </div>
              </Field>
              <div className="flex flex-wrap gap-4">
                <Toggle
                  checked={schedForm.active !== false}
                  onChange={(v) => setSchedForm({ ...schedForm, active: v })}
                  label="Active"
                />
                <Toggle
                  checked={!!schedForm.require_confirmation}
                  onChange={(v) => setSchedForm({ ...schedForm, require_confirmation: v })}
                  label="Require confirmation before closing"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button onClick={() => setSchedForm(null)} className="rounded-xl border border-border px-3 py-2 text-sm text-muted-foreground hover:text-white">
                  Cancel
                </button>
                <button
                  disabled={!schedForm.name || !schedForm.delay_code_id || saveSchedule.isPending}
                  onClick={() => saveSchedule.mutate(schedForm)}
                  className="flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary/90 disabled:opacity-50"
                >
                  {saveSchedule.isPending && <Loader2 className="h-4 w-4 animate-spin" />} Save schedule
                </button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}