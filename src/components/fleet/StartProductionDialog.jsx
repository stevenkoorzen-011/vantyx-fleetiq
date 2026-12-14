import { useEffect, useState } from "react";
import { Loader2, Play } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Field, Input } from "@/components/admin/Field";

export default function StartProductionDialog({ open, onOpenChange, machine, pending, onSubmit }) {
  const [operatorName, setOperatorName] = useState("");
  const [operatorNumber, setOperatorNumber] = useState("");
  const [engineHours, setEngineHours] = useState("0");

  useEffect(() => {
    if (!open) return;
    setOperatorName("");
    setOperatorNumber("");
    setEngineHours(String(machine?.engine_hours ?? 0));
  }, [open, machine?.id, machine?.engine_hours]);

  const valid = operatorName.trim().length >= 2 && operatorNumber.trim().length > 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="border-border bg-card sm:max-w-[460px]">
        <DialogHeader>
          <DialogTitle className="text-base text-white">Start production — {machine?.machine_no}</DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Capture who is taking the machine. It stays in production until it is stopped.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <Field label="Operator name">
            <Input
              value={operatorName}
              onChange={(e) => setOperatorName(e.target.value)}
              placeholder="J. Mokoena"
            />
          </Field>
          <Field label="Company number">
            <Input
              value={operatorNumber}
              onChange={(e) => setOperatorNumber(e.target.value)}
              placeholder="EMP-1043"
            />
          </Field>
          <Field label="Engine hours at start">
            <Input type="number" value={engineHours} onChange={(e) => setEngineHours(e.target.value)} />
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
            onClick={() =>
              onSubmit({
                operatorName: operatorName.trim(),
                operatorNumber: operatorNumber.trim(),
                engineHours: Number(engineHours) || 0,
              })
            }
            className="flex items-center gap-2 rounded-xl bg-success px-4 py-2 text-sm font-semibold text-[hsl(220_45%_5%)] hover:bg-success/90 disabled:opacity-50"
          >
            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
            Start production
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}