import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CloudLightning, Plus, X, Loader2, Timer, Truck, CheckCircle2 } from "lucide-react";
import Panel from "@/components/dashboard/Panel";
import { TonePill } from "@/components/fleet/StatusPill";
import ExternalBookingDialog from "@/components/external/ExternalBookingDialog";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { closeExternalEvent, removeImpact } from "@/lib/server-fns";
import { useSnapshot, clockTime, dateTimeLabel, minutesSince, localInputValue } from "@/lib/use-fleet";
import { formatMinutes } from "@/lib/shift";

export const Route = createFileRoute("/_authed/external")({
  ssr: false,
  head: () => ({ meta: [{ title: "External Influences — Vantyx FLEETIQ" }] }),
  component: ExternalPage,
});

function ExternalPage() {
  const { data } = useSnapshot();
  const queryClient = useQueryClient();
  const [booking, setBooking] = useState(null);
  const [closing, setClosing] = useState(null);
  const [end, setEnd] = useState(localInputValue());

  const events = data?.externalEvents || [];
  const active = events.filter((e) => e.status === "open");
  const history = events.filter((e) => e.status === "closed").slice(0, 12);
  const impacts = data?.openImpacts || [];
  const quickCodes = (data?.delayCodes || [])
    .filter((c) => c.main_category === "external_influence" && c.active !== false)
    .sort((a, b) => (b.priority || 0) - (a.priority || 0))
    .slice(0, 5);

  const closeMutation = useMutation({
    mutationFn: (payload) => closeExternalEvent({ data: payload }),
    onSuccess: (res) => {
      if (!res?.ok) {
        toast.error(res?.message || "The event could not be closed.");
        return;
      }
      queryClient.invalidateQueries({ queryKey: ["fleet-snapshot"] });
      queryClient.invalidateQueries({ queryKey: ["fleet-analytics"] });
      toast.success(`External influence closed — ${res.machineHours} machine-hours recorded`);
      setClosing(null);
    },
  });

  const releaseMutation = useMutation({
    mutationFn: (impactId) => removeImpact({ data: { impactId } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["fleet-snapshot"] });
      toast.success("Machine released from the external event");
    },
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-external">External control</p>
          <h1 className="mt-1.5 font-heading text-2xl font-semibold text-white sm:text-3xl">External Influences</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {active.length} active · recorded separately from equipment breakdowns
          </p>
        </div>
        <button
          onClick={() => setBooking({ codeId: null })}
          className="flex items-center gap-2 rounded-xl bg-external px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-external/90"
        >
          <Plus className="h-4 w-4" /> New external influence
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {quickCodes.map((c) => (
          <button
            key={c.id}
            onClick={() => setBooking({ codeId: c.id })}
            className="group flex items-center gap-2 rounded-xl border border-external/30 bg-external/[0.08] px-3 py-2 text-xs font-semibold text-white transition-colors hover:border-external/60 hover:bg-external/15"
          >
            <Plus className="h-3.5 w-3.5 text-external" />
            {c.description}
          </button>
        ))}
      </div>

      {active.length === 0 ? (
        <Panel>
          <div className="flex flex-col items-center gap-2 py-10 text-center">
            <CheckCircle2 className="h-8 w-8 text-success/60" />
            <p className="text-sm font-medium text-white">No active external influences</p>
            <p className="text-xs text-muted-foreground">Plant, crusher, weather and access restrictions will appear here.</p>
          </div>
        </Panel>
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {active.map((event) => {
            const eventImpacts = impacts.filter((i) => i.event_id === event.id && i.status === "open");
            return (
              <div key={event.id} className="panel animate-fade-rise overflow-hidden">
                <div className="flex items-start justify-between gap-3 border-b border-border/60 px-5 py-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <CloudLightning className="h-4 w-4 shrink-0 text-external" />
                      <h3 className="truncate font-heading text-sm font-semibold text-white">{event.title}</h3>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">
                      {event.operational_area || "All areas"} · {event.department || "No department"} · started{" "}
                      {clockTime(event.start_time)}
                    </p>
                  </div>
                  <TonePill tone="external">Open</TonePill>
                </div>

                <div className="grid grid-cols-3 gap-2 border-b border-border/60 px-5 py-3">
                  <Metric icon={Timer} label="Event duration" value={formatMinutes(minutesSince(event.start_time))} />
                  <Metric icon={Truck} label="Machines" value={eventImpacts.length} />
                  <Metric
                    icon={CloudLightning}
                    label="Machine-hours"
                    value={`${(eventImpacts.reduce((s, i) => s + minutesSince(i.start_time), 0) / 60).toFixed(1)}`}
                  />
                </div>

                <div className="px-5 py-3">
                  <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                    Affected machines — release individually
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {eventImpacts.map((i) => (
                      <span
                        key={i.id}
                        className="group flex items-center gap-1 rounded-lg border border-external/25 bg-external/[0.08] px-2 py-1"
                      >
                        <span className="num text-[11px] font-semibold text-white">{i.machine_no}</span>
                        <button
                          onClick={() => releaseMutation.mutate(i.id)}
                          title="Release this machine"
                          className="text-muted-foreground hover:text-danger"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                    {eventImpacts.length === 0 && (
                      <span className="text-xs text-muted-foreground">All machines released — close the event.</span>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-border/60 bg-white/[0.02] px-5 py-3">
                  <p className="text-[11px] text-muted-foreground">{event.description || "No description recorded"}</p>
                  <button
                    onClick={() => {
                      setEnd(localInputValue());
                      setClosing(event);
                    }}
                    className="shrink-0 rounded-lg bg-external/15 px-3 py-1.5 text-[11px] font-semibold text-external ring-1 ring-external/30 hover:bg-external/25"
                  >
                    Close external influence
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Panel title="External influence history" subtitle="Most recent closed events" bodyClassName="px-0 py-0">
        {history.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-muted-foreground">No closed external events yet.</p>
        ) : (
          <div className="divide-y divide-border/60">
            {history.map((e) => (
              <div key={e.id} className="flex flex-wrap items-center gap-3 px-5 py-2.5">
                <span className="min-w-0 flex-1 truncate text-sm text-white">{e.title}</span>
                <span className="num hidden w-32 shrink-0 text-xs text-muted-foreground sm:block">
                  {dateTimeLabel(e.start_time)}
                </span>
                <span className="num w-24 shrink-0 text-right text-xs text-muted-foreground">
                  {e.affected_machine_count || 0} machines
                </span>
                <span className="num w-24 shrink-0 text-right text-sm font-semibold text-white">
                  {formatMinutes(e.duration_minutes)}
                </span>
                <span className="num w-24 shrink-0 text-right text-xs text-external">
                  {e.affected_machine_hours || 0} mh
                </span>
              </div>
            ))}
          </div>
        )}
      </Panel>

      <ExternalBookingDialog
        open={!!booking}
        onOpenChange={(v) => !v && setBooking(null)}
        snapshot={data}
        defaultCodeId={booking?.codeId}
      />

      <Dialog open={!!closing} onOpenChange={(v) => !v && setClosing(null)}>
        <DialogContent className="border-border bg-card sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle className="text-base text-white">Close — {closing?.title}</DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Confirm the restoration time. Every linked machine impact closes at this time.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Restoration time</label>
              <input
                type="datetime-local"
                value={end}
                onChange={(e) => setEnd(e.target.value)}
                className="h-10 w-full rounded-xl border border-border bg-white/[0.03] px-3 text-sm text-white focus:border-primary/60 focus:outline-none"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setClosing(null)}
                className="rounded-xl border border-border px-3 py-2 text-sm text-muted-foreground hover:text-white"
              >
                Cancel
              </button>
              <button
                disabled={closeMutation.isPending}
                onClick={() =>
                  closeMutation.mutate({ eventId: closing.id, endTime: new Date(end).toISOString() })
                }
                className="flex items-center gap-2 rounded-xl bg-external px-4 py-2 text-sm font-semibold text-white hover:bg-external/90 disabled:opacity-60"
              >
                {closeMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                Close event
              </button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Metric({ icon: Icon, label, value }) {
  return (
    <div>
      <p className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-muted-foreground">
        <Icon className="h-3 w-3" /> {label}
      </p>
      <p className="num font-heading text-sm font-semibold text-white">{value}</p>
    </div>
  );
}