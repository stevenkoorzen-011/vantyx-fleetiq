import { useQuery } from "@tanstack/react-query";
import { Loader2, Wrench, History } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import StatusPill, { TonePill } from "./StatusPill";
import MachineTimeline from "./timeline/MachineTimeline";
import ProductionPanel from "./ProductionPanel";
import RemoveMachineButton from "./RemoveMachineButton";
import { useAuth } from "@/lib/AuthContext";
import { clockTime, dateTimeLabel, minutesSince, CATEGORY_LABEL, TONE_BY_CATEGORY } from "@/lib/use-fleet";
import { formatMinutes } from "@/lib/shift";
import { records } from "@/lib/server-fns-records";

export default function MachineDetailDialog({ machine, snapshot, onOpenChange, onBook }) {
  const { user } = useAuth();
  const { data: history, isLoading } = useQuery({
    queryKey: ["machine-history", machine?.id],
    enabled: !!machine,
    queryFn: async () => {
      const res = await records("DelayRecord").filter(
        { equipment_id: machine.id },
        { sort: "-start_time", limit: 60 }
      );
      return res?.items || [];
    },
  });

  if (!machine) return null;
  // Read the live record so production and status changes show without reopening.
  const current = (snapshot?.equipment || []).find((e) => e.id === machine.id) || machine;
  const active = (history || []).filter((r) => r.status !== "closed");
  const closed = (history || []).filter((r) => r.status === "closed");

  return (
    <Dialog open={!!machine} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] max-w-[95vw] overflow-hidden border-border bg-card sm:max-w-[1080px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base text-white">
            <span className="num font-heading text-lg">{current.machine_no}</span>
            <StatusPill status={current.live_status} />
            {current.live_delay_reason && (
              <span className="min-w-0 truncate text-xs font-normal text-muted-foreground">
                {current.live_delay_reason}
                <span className="num ml-1.5 text-white">
                  {formatMinutes(minutesSince(current.live_delay_start))}
                </span>
              </span>
            )}
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            {current.category_name || current.category_code} · {current.operational_area || "No area set"} ·{" "}
            {current.department || "No department"}
          </DialogDescription>
        </DialogHeader>

        <div className="scroll-thin max-h-[74vh] space-y-3 overflow-y-auto pr-1">
          {active.length > 0 && (
            <div className="rounded-xl border border-danger/30 bg-danger/[0.07] p-3">
              <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-danger">Standing now</p>
              {active.map((r) => (
                <div key={r.id} className="flex items-center gap-2 py-1">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-white">{r.delay_description}</p>
                    <p className="num text-[10px] text-muted-foreground">
                      since {clockTime(r.start_time)} · {formatMinutes(minutesSince(r.start_time))}
                    </p>
                  </div>
                  <TonePill tone={TONE_BY_CATEGORY[r.main_category]}>
                    {r.delay_category_name || CATEGORY_LABEL[r.main_category]}
                  </TonePill>
                </div>
              ))}
            </div>
          )}

          <ProductionPanel machine={current} />

          <MachineTimeline machine={machine} snapshot={snapshot} />

          <div>
            <p className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
              <History className="h-3 w-3" /> Delay history
            </p>
            {isLoading ? (
              <p className="flex items-center gap-2 py-6 text-xs text-muted-foreground">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading history
              </p>
            ) : closed.length === 0 ? (
              <p className="py-6 text-xs text-muted-foreground">No closed delays recorded for this machine yet.</p>
            ) : (
              <div className="divide-y divide-border/60 rounded-xl border border-border/70">
                {closed.slice(0, 12).map((r) => (
                  <div key={r.id} className="flex items-center gap-2 px-3 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs text-white">{r.delay_description}</p>
                      <p className="num truncate text-[10px] text-muted-foreground">
                        {dateTimeLabel(r.start_time)} · {r.delay_category_name || CATEGORY_LABEL[r.main_category]}
                      </p>
                    </div>
                    <span className="num text-xs text-white">{formatMinutes(r.duration_minutes)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex gap-2">
            <button
              onClick={() => onBook(current)}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-primary/15 px-3 py-2.5 text-xs font-semibold text-primary ring-1 ring-primary/30 hover:bg-primary/25"
            >
              <Wrench className="h-3.5 w-3.5" /> Book a delay for {current.machine_no}
            </button>
            {user?.role === "admin" && <RemoveMachineButton machine={current} />}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}