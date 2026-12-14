import { useEffect, useState } from "react";
import { Loader2, Square } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Field, Input } from "@/components/admin/Field";
import { Textarea } from "@/components/ui/textarea";
import { clockTime, minutesSince } from "@/lib/use-fleet";
import { formatMinutes } from "@/lib/shift";

export default function StopProductionDialog({ open, onOpenChange, machine, pending, onSubmit }) {
  const [engineHours, setEngineHours] = useState("0");
  const [comments, setComments] = useState("");

  const startHours = Number(machine?.engine_hours ?? 0);

  useEffect(() => {
    if (!open) return;
    setEngineHours(String(machine?.engine_hours ?? 0));
    setComments("");
  }, [open, machine?.id, machine?.engine_hours]);

  const endHours = Number(engineHours);
  const used = engineHours === "" || !Number.isFinite(endHours) ? 0 : Math.round((endHours - startHours) * 10) / 10;
  const valid = engineHours !== "" && Number.isFinite(endHours) && endHours >= startHours;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="border-border bg-card sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle className="text-base text-white">Stop {machine?.machine_no}</DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            {machine?.operator_name} ({machine?.operator_number}) · since {clockTime(machine?.production_start)} ·{" "}
            {formatMinutes(minutesSince(machine?.production_start))}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Engine hours at start">
              <Input value={startHours} readOnly className="opacity-70" />
            </Field>
            <Field label="Engine hours at stop">
              <Input type="number" value={engineHours} onChange={(e) => setEngineHours(e.target.value)} />
            </Field>
          </div>
          <div className="rounded-xl border border-border/70 bg-white/[0.02] px-3 py-2">
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Hours worked</p>
            <p className="num mt-0.5 font-heading text-xl font-semibold text-white">{used} h</p>
          </div>
          <Field label="Comments">
            <Textarea
              rows={2}
              value={comments}
              onChange={(e) => setComments(e.target.value)}
              placeholder="Optional note for the shift report"
            />
          </Field>
        </div>
        <div className="flex justify-end gap-2 border-t border-border/60 pt-3">
          <button
            onClick={() => onOpenChange(false)}
            className="rounded-xl border border-border px-3 py-2 text-sm text-muted-foreground hover:text-white"
          >
            Cancel
          </button>
          <button
            disabled={!valid || pending}
            onClick={() => onSubmit({ engineHours: endHours, comments: comments.trim() })}
            className="flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary/90 disabled:opacity-50"
          >
            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Square className="h-3.5 w-3.5" />}
            Stop & log hours
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}