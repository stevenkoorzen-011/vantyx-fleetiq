import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, PencilLine, History } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { correctDelay } from "@/lib/server-fns";
import { localInputValue } from "@/lib/use-fleet";

const toInput = (iso) => {
  if (!iso) return localInputValue();
  const d = new Date(iso);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export default function CorrectDelayDialog({ delay, onOpenChange, delayCodes = [], categories = [] }) {
  const queryClient = useQueryClient();
  const [start, setStart] = useState(localInputValue());
  const [end, setEnd] = useState("");
  const [codeId, setCodeId] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (delay) {
      setStart(toInput(delay.start_time));
      setEnd(delay.end_time ? toInput(delay.end_time) : "");
      setCodeId(delay.delay_code_id || "");
      setReason("");
      setError("");
    }
  }, [delay]);

  const mutation = useMutation({
    mutationFn: (payload) => correctDelay({ data: payload }),
    onSuccess: (res) => {
      if (!res?.ok) {
        setError(res?.message || "The correction could not be saved.");
        return;
      }
      queryClient.invalidateQueries({ queryKey: ["fleet-snapshot"] });
      queryClient.invalidateQueries({ queryKey: ["fleet-analytics"] });
      queryClient.invalidateQueries({ queryKey: ["machine-history"] });
      queryClient.invalidateQueries({ queryKey: ["closed-delays"] });
      queryClient.invalidateQueries({ queryKey: ["machine-timeline"] });
      toast.success("Correction saved to the audit trail");
      onOpenChange(false);
    },
    onError: (err) => setError(err?.message || "The correction could not be saved."),
  });

  if (!delay) return null;

  const grouped = categories
    .filter((c) => c.active !== false)
    .map((c) => ({ ...c, codes: delayCodes.filter((d) => d.active !== false && d.delay_category_code === c.code) }))
    .filter((c) => c.codes.length);
  const ungrouped = delayCodes.filter((d) => d.active !== false && !categories.some((c) => c.code === d.delay_category_code));
  const changing = codeId && codeId !== delay.delay_code_id;

  return (
    <Dialog open={!!delay} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-hidden border-border bg-card sm:max-w-[520px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base text-white">
            <PencilLine className="h-4 w-4 text-primary" /> Correct delay — {delay.machine_no}
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            The original booking time is preserved. Reclassifying keeps the original reason on record.
          </DialogDescription>
        </DialogHeader>

        <div className="scroll-thin max-h-[64vh] space-y-3 overflow-y-auto pr-1">
          <div className="rounded-xl border border-border/80 bg-white/[0.02] px-3 py-2.5">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Current booking
            </p>
            <p className="mt-1 text-sm text-white">
              {delay.delay_description}
              <span className="text-muted-foreground">
                {" "}
                · {delay.delay_category_name || delay.subcategory || "Unclassified"}
              </span>
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Booked{" "}
              {new Date(delay.start_time).toLocaleString("en-GB", {
                day: "2-digit",
                month: "short",
                hour: "2-digit",
                minute: "2-digit",
              })}
              {delay.booked_by_name ? ` by ${delay.booked_by_name}` : ""}
            </p>
            {delay.original_delay_description && (
              <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-warning">
                <History className="h-3 w-3" /> Originally booked as {delay.original_delay_description}
                {delay.reclassified_by_name ? ` (${delay.reclassified_by_name})` : ""}
              </p>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Start time</label>
              <input
                type="datetime-local"
                value={start}
                onChange={(e) => setStart(e.target.value)}
                className="h-10 w-full rounded-xl border border-border bg-white/[0.03] px-3 text-sm text-white focus:border-primary/60 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">End time (optional)</label>
              <input
                type="datetime-local"
                value={end}
                onChange={(e) => setEnd(e.target.value)}
                className="h-10 w-full rounded-xl border border-border bg-white/[0.03] px-3 text-sm text-white focus:border-primary/60 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Delay reason / classification</label>
            <select
              value={codeId}
              onChange={(e) => setCodeId(e.target.value)}
              className="h-10 w-full rounded-xl border border-border bg-white/[0.03] px-3 text-sm text-white focus:border-primary/60 focus:outline-none"
            >
              <option value="" className="bg-card">
                Keep current — {delay.delay_description}
              </option>
              {grouped.map((c) => (
                <optgroup key={c.code} label={c.name} className="bg-card">
                  {c.codes.map((d) => (
                    <option key={d.id} value={d.id} className="bg-card">
                      {d.description}
                    </option>
                  ))}
                </optgroup>
              ))}
              {ungrouped.length > 0 && (
                <optgroup label="Other" className="bg-card">
                  {ungrouped.map((d) => (
                    <option key={d.id} value={d.id} className="bg-card">
                      {d.description}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
            {changing && (
              <p className="mt-1.5 text-[11px] text-primary">
                Reclassification: {delay.delay_description} → {delayCodes.find((d) => d.id === codeId)?.description}
              </p>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
              Reason for correction {changing && <span className="text-muted-foreground/60">(e.g. cause confirmed by maintenance)</span>}
            </label>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={2}
              placeholder="Maintenance confirmed an electrical fault at 06:45"
              className="w-full rounded-xl border border-border bg-white/[0.03] px-3 py-2 text-sm text-white placeholder:text-muted-foreground/60 focus:border-primary/60 focus:outline-none"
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
              onClick={() =>
                mutation.mutate({
                  delayId: delay.id,
                  startTime: new Date(start).toISOString(),
                  endTime: end ? new Date(end).toISOString() : undefined,
                  delayCodeId: codeId || undefined,
                  reason,
                })
              }
              className="flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary/90 disabled:opacity-60"
            >
              {mutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Save correction
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}