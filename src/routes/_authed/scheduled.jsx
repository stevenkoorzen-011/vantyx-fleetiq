import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, PlayCircle, CheckCircle2 } from "lucide-react";
import Panel from "@/components/dashboard/Panel";
import { TonePill } from "@/components/fleet/StatusPill";
import { generateSchedules } from "@/lib/server-fns";
import { useSnapshot } from "@/lib/use-fleet";
import { formatMinutes } from "@/lib/shift";
import { records } from "@/lib/server-fns-records";

export const Route = createFileRoute("/_authed/scheduled")({
  ssr: false,
  head: () => ({ meta: [{ title: "Scheduled Delays — Vantyx FLEETIQ" }] }),
  component: ScheduledPage,
});

const RECURRENCE_LABEL = {
  every_shift: "Every shift",
  daily: "Daily",
  weekly: "Weekly",
  monthly: "Monthly",
  selected_days: "Selected days",
};

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function ScheduledPage() {
  const { data } = useSnapshot();
  const queryClient = useQueryClient();
  const [result, setResult] = useState(null);

  const { data: schedules = [], isLoading } = useQuery({
    queryKey: ["procedural-schedules", data?.site?.code],
    enabled: !!data?.site?.code,
    queryFn: async () => {
      const res = await records("ProceduralSchedule").filter(
        { site_code: data.site.code },
        { sort: "start_time", limit: 100 }
      );
      return res?.items || [];
    },
  });

  const mutation = useMutation({
    mutationFn: () => generateSchedules({ data: { siteCode: data?.site?.code } }),
    onSuccess: (res) => {
      setResult(res);
      queryClient.invalidateQueries({ queryKey: ["fleet-snapshot"] });
      queryClient.invalidateQueries({ queryKey: ["fleet-analytics"] });
      toast.success(`${res.created} procedural delays generated for today`);
    },
    onError: () => toast.error("Schedules could not be generated. Please retry."),
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-primary">Automation</p>
          <h1 className="mt-1.5 font-heading text-2xl font-semibold text-white sm:text-3xl">Scheduled Delays</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Recurring procedural delays generated from configured schedules
          </p>
        </div>
        <button
          disabled={mutation.isPending}
          onClick={() => mutation.mutate()}
          className="flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white hover:bg-primary/90 disabled:opacity-60"
        >
          {mutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <PlayCircle className="h-4 w-4" />}
          Generate for today
        </button>
      </div>

      {result && (
        <div className="flex items-center gap-2 rounded-xl border border-success/40 bg-success/10 px-4 py-2.5 text-xs text-success">
          <CheckCircle2 className="h-4 w-4" />
          {result.created} bookings created, {result.skipped} already existed · {result.scheduleCount} schedules evaluated
        </div>
      )}

      <Panel title="Active schedules" subtitle="Configured in Administration" bodyClassName="px-0 py-0">
        {schedules.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-muted-foreground">
            No schedules loaded. Open Administration → Procedural schedules to configure one.
          </p>
        ) : (
          <div className="divide-y divide-border/60">
            {schedules.map((s) => (
              <div key={s.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                <span className="min-w-0 flex-1 truncate text-sm font-medium text-white">{s.name}</span>
                <TonePill tone="primary">{RECURRENCE_LABEL[s.recurrence] || s.recurrence}</TonePill>
                <span className="num text-xs text-muted-foreground">{s.start_time}</span>
                <span className="num w-20 text-right text-xs text-white">{formatMinutes(s.duration_minutes)}</span>
              </div>
            ))}
          </div>
        )}
      </Panel>
    </div>
  );
}