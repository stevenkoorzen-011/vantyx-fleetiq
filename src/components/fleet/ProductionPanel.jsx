import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Play, Square } from "lucide-react";
import { startProduction, stopProduction } from "@/lib/server-fns-production";
import { clockTime, minutesSince } from "@/lib/use-fleet";
import { formatMinutes } from "@/lib/shift";
import StartProductionDialog from "./StartProductionDialog";
import StopProductionDialog from "./StopProductionDialog";

const BLOCKING = ["breakdown", "delay", "external"];

export default function ProductionPanel({ machine }) {
  const queryClient = useQueryClient();
  const startFn = useServerFn(startProduction);
  const stopFn = useServerFn(stopProduction);
  const [dialog, setDialog] = useState(null);

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["fleet-snapshot"] });
    queryClient.invalidateQueries({ queryKey: ["machine-history"] });
    queryClient.invalidateQueries({ queryKey: ["machine-timeline"] });
  };

  const start = useMutation({
    mutationFn: (payload) => startFn({ data: { equipmentId: machine.id, ...payload } }),
    onSuccess: (res) => {
      if (!res?.ok) {
        toast.error(res?.message || "Production could not be started");
        return;
      }
      refresh();
      setDialog(null);
      toast.success(`${res.machineNo} in production with ${res.operatorName}`);
    },
    onError: (e) => toast.error(e?.message || "Production could not be started"),
  });

  const stop = useMutation({
    mutationFn: (payload) => stopFn({ data: { equipmentId: machine.id, ...payload } }),
    onSuccess: (res) => {
      if (!res?.ok) {
        toast.error(res?.message || "The machine could not be stopped");
        return;
      }
      refresh();
      setDialog(null);
      toast.success(`${res.machineNo} stopped — ${res.engineHoursUsed} engine hours logged`);
    },
    onError: (e) => toast.error(e?.message || "The machine could not be stopped"),
  });

  const inProduction = !!machine.operator_name;
  const blocked = BLOCKING.includes(machine.live_status);

  return (
    <div className="rounded-xl border border-border/70 bg-white/[0.02] p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Production</p>
        <span
          className={
            inProduction
              ? "rounded-md bg-success/12 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-success ring-1 ring-success/30"
              : "rounded-md bg-white/5 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground ring-1 ring-white/10"
          }
        >
          {inProduction ? "In production" : "Standing"}
        </span>
      </div>

      {inProduction ? (
        <>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Stat label="Operator" value={machine.operator_name} />
            <Stat label="Company no" value={machine.operator_number || "—"} />
            <Stat
              label="Since"
              value={`${clockTime(machine.production_start)} · ${formatMinutes(minutesSince(machine.production_start))}`}
            />
            <Stat label="Engine hours" value={machine.engine_hours ?? 0} />
          </div>
          <button
            onClick={() => setDialog("stop")}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-primary/15 px-3 py-2.5 text-xs font-semibold text-primary ring-1 ring-primary/30 hover:bg-primary/25"
          >
            <Square className="h-3.5 w-3.5" /> Stop machine & log engine hours
          </button>
        </>
      ) : (
        <>
          <p className="mt-1 text-xs text-muted-foreground">
            {blocked
              ? "Clear the active delay before an operator can take this machine."
              : "No operator has taken this machine."}
          </p>
          <button
            disabled={blocked}
            onClick={() => setDialog("start")}
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-success/15 px-3 py-2.5 text-xs font-semibold text-success ring-1 ring-success/30 hover:bg-success/25 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Play className="h-3.5 w-3.5" /> Start production
          </button>
        </>
      )}

      <StartProductionDialog
        open={dialog === "start"}
        onOpenChange={(v) => !v && setDialog(null)}
        machine={machine}
        pending={start.isPending}
        onSubmit={(payload) => start.mutate(payload)}
      />
      <StopProductionDialog
        open={dialog === "stop"}
        onOpenChange={(v) => !v && setDialog(null)}
        machine={machine}
        pending={stop.isPending}
        onSubmit={(payload) => stop.mutate(payload)}
      />
    </div>
  );
}

function Stat({ label, value }) {
  return (
    <div className="rounded-lg bg-white/[0.03] px-2 py-1.5">
      <p className="text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className="num mt-0.5 truncate text-xs font-medium text-white">{value}</p>
    </div>
  );
}