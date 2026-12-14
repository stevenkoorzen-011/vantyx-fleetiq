import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, CheckCircle2 } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { closeDelay } from "@/lib/server-fns";
import { localInputValue } from "@/lib/use-fleet";
import { formatMinutes } from "@/lib/shift";

export default function CloseDelayDialog({ delay, onOpenChange }) {
  const queryClient = useQueryClient();
  const [end, setEnd] = useState(localInputValue());
  const [comments, setComments] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (delay) {
      setEnd(localInputValue());
      setComments("");
      setError("");
    }
  }, [delay]);

  const mutation = useMutation({
    mutationFn: (payload) => closeDelay({ data: payload }),
    onSuccess: (res) => {
      if (!res?.ok) {
        setError(res?.message || "This delay could not be closed.");
        return;
      }
      queryClient.invalidateQueries({ queryKey: ["fleet-snapshot"] });
      queryClient.invalidateQueries({ queryKey: ["fleet-analytics"] });
      queryClient.invalidateQueries({ queryKey: ["machine-timeline"] });
      queryClient.invalidateQueries({ queryKey: ["machine-history"] });
      toast.success(`${delay.machine_no} released — ${formatMinutes(res.duration)} recorded`);
      onOpenChange(false);
    },
    onError: (err) => setError(err?.message || "This delay could not be closed. Please retry."),
  });

  if (!delay) return null;
  const duration = Math.max(0, (new Date(end).getTime() - new Date(delay.start_time).getTime()) / 60000);

  return (
    <Dialog open={!!delay} onOpenChange={onOpenChange}>
      <DialogContent className="border-border bg-card sm:max-w-[460px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base text-white">
            <CheckCircle2 className="h-4 w-4 text-success" /> Close delay — {delay.machine_no}
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            {delay.delay_description} · started{" "}
            {new Date(delay.start_time).toLocaleString("en-GB", {
              day: "2-digit",
              month: "short",
              hour: "2-digit",
              minute: "2-digit",
            })}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Restoration time</label>
            <input
              type="datetime-local"
              value={end}
              onChange={(e) => setEnd(e.target.value)}
              className="h-10 w-full rounded-xl border border-border bg-white/[0.03] px-3 text-sm text-white focus:border-primary/60 focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
            <p className="mt-1.5 text-xs text-muted-foreground">
              Recorded duration: <span className="font-semibold text-white">{formatMinutes(duration)}</span>
            </p>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
              Closing comments <span className="text-muted-foreground/60">(optional)</span>
            </label>
            <textarea
              value={comments}
              onChange={(e) => setComments(e.target.value)}
              rows={2}
              placeholder="Repair completed, part replaced…"
              className="w-full rounded-xl border border-border bg-white/[0.03] px-3 py-2 text-sm text-white placeholder:text-muted-foreground/60 focus:border-primary/60 focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
          </div>

          {error && <p className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-xs text-danger">{error}</p>}

          <div className="flex justify-end gap-2">
            <button
              onClick={() => onOpenChange(false)}
              className="rounded-xl border border-border px-3 py-2 text-sm text-muted-foreground hover:text-white"
            >
              Cancel
            </button>
            <button
              disabled={mutation.isPending}
              onClick={() => mutation.mutate({ delayId: delay.id, endTime: new Date(end).toISOString(), comments })}
              className="flex items-center gap-2 rounded-xl bg-success px-4 py-2 text-sm font-semibold text-background hover:bg-success/90 disabled:opacity-60"
            >
              {mutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Close delay
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}