import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, Check, AlertTriangle, Loader2, Wrench, Layers, Truck } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import MachinePicker from "@/components/fleet/MachinePicker";
import DelayCodePicker from "@/components/fleet/DelayCodePicker";
import { TonePill } from "@/components/fleet/StatusPill";
import { bookDelay, bookDelayBulk } from "@/lib/server-fns";
import { localInputValue } from "@/lib/use-fleet";
import { resolveShift, formatMinutes } from "@/lib/shift";
import { cn } from "@/lib/utils";

const STEPS = ["Select TMM", "Select delay", "Confirm"];

export default function BookingWizard({ open, onOpenChange, snapshot, preselectMachine }) {
  const queryClient = useQueryClient();
  const [step, setStep] = useState(1);
  const [bulk, setBulk] = useState(false);
  const [machines, setMachines] = useState([]);
  const [code, setCode] = useState(null);
  const [start, setStart] = useState(localInputValue());
  const [comments, setComments] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  const categories = snapshot?.delayCategories || [];

  useEffect(() => {
    if (open) {
      setStep(preselectMachine ? 2 : 1);
      setMachines(preselectMachine ? [preselectMachine] : []);
      setBulk(false);
      setCode(null);
      setStart(localInputValue());
      setComments("");
      setError("");
      setResult(null);
    }
  }, [open]);

  const mutation = useMutation({
    mutationFn: ({ kind, payload }) =>
      kind === "bulk" ? bookDelayBulk({ data: payload }) : bookDelay({ data: payload }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["fleet-snapshot"] });
      queryClient.invalidateQueries({ queryKey: ["fleet-analytics"] });
      if (!res?.ok) {
        setError(res?.message || "The booking could not be saved.");
        return;
      }
      setResult(res);
      toast.success(
        res.created > 1
          ? `${res.created} machines booked — ${res.delayDescription}`
          : `${res.machineNo} booked — ${res.delayDescription}`
      );
    },
    onError: (err) => setError(err?.message || "The booking could not be saved. Please retry."),
  });

  const submit = () => {
    setError("");
    const base = {
      delayCodeId: code.id,
      startTime: new Date(start).toISOString(),
      comments,
      siteCode: snapshot?.site?.code,
    };
    mutation.mutate(
      bulk
        ? { kind: "bulk", payload: { ...base, equipmentIds: machines.map((m) => m.id) } }
        : { kind: "single", payload: { ...base, equipmentId: machines[0].id } }
    );
  };

  const shift = resolveShift(new Date(start), snapshot?.shifts || [], snapshot?.config?.timezone);
  const sharedCategory = machines.length && machines.every((m) => m.category_code === machines[0].category_code)
    ? machines[0].category_code
    : undefined;
  const canNext = step === 1 ? machines.length > 0 : step === 2 ? !!code : true;

  const reset = () => {
    setResult(null);
    setStep(1);
    setMachines([]);
    setCode(null);
    setComments("");
    setStart(localInputValue());
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-hidden border-border bg-card p-0 sm:max-w-[640px]">
        <DialogHeader className="border-b border-border/70 px-5 py-4">
          <DialogTitle className="flex items-center gap-2 text-base text-white">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-primary/12 text-primary ring-1 ring-primary/30">
              <Wrench className="h-4 w-4" />
            </span>
            Book delay
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            {result ? "Booking saved to the fleet record." : "Any reason a machine is not operating — mechanical or not."}
          </DialogDescription>
        </DialogHeader>

        {!result && (
          <div className="flex items-center gap-1.5 border-b border-border/70 px-5 py-3">
            {STEPS.map((label, i) => {
              const n = i + 1;
              const done = step > n;
              const active = step === n;
              return (
                <div key={label} className="flex flex-1 items-center gap-1.5">
                  <span
                    className={cn(
                      "grid h-6 w-6 shrink-0 place-items-center rounded-full text-[11px] font-bold",
                      done
                        ? "bg-success/20 text-success"
                        : active
                        ? "bg-primary text-white"
                        : "bg-white/5 text-muted-foreground"
                    )}
                  >
                    {done ? <Check className="h-3 w-3" /> : n}
                  </span>
                  <span
                    className={cn(
                      "hidden truncate text-[11px] font-medium sm:block",
                      active ? "text-white" : "text-muted-foreground"
                    )}
                  >
                    {label}
                  </span>
                  {n < STEPS.length && <span className="h-px flex-1 bg-border" />}
                </div>
              );
            })}
          </div>
        )}

        <div className="scroll-thin max-h-[56vh] overflow-y-auto px-5 py-4">
          {result ? (
            <div className="py-6 text-center">
              <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-success/15 ring-1 ring-success/40">
                <Check className="h-7 w-7 text-success" />
              </div>
              <h3 className="mt-4 font-heading text-lg font-semibold text-white">
                {result.created > 1 ? `${result.created} machines booked` : "Booking confirmed"}
              </h3>
              <p className="mt-1 text-sm text-muted-foreground">
                {result.delayDescription}
                {result.delayCategoryName ? ` · ${result.delayCategoryName}` : ""}
              </p>
              <div className="mx-auto mt-4 max-w-sm rounded-xl border border-border/80 bg-white/[0.02] p-3 text-left">
                <Row label="Machines" value={result.machineNo} />
                <Row
                  label="Start time"
                  value={new Date(start).toLocaleString("en-GB", {
                    day: "2-digit",
                    month: "short",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                />
                <Row label="Shift" value={shift?.name || "—"} />
                <Row
                  label="Duration"
                  value={`${formatMinutes((Date.now() - new Date(start).getTime()) / 60000)} and counting`}
                />
              </div>
              {result.skipped?.length > 0 && (
                <div className="mx-auto mt-3 max-w-sm rounded-xl border border-warning/40 bg-warning/10 p-3 text-left">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-warning">Not booked</p>
                  {result.skipped.map((s) => (
                    <p key={s.machine_no} className="mt-1 text-[11px] text-warning/90">
                      {s.machine_no} — {s.message}
                    </p>
                  ))}
                </div>
              )}
            </div>
          ) : step === 1 ? (
            <div className="space-y-3">
              <div className="flex gap-1 rounded-xl border border-border/70 bg-white/[0.02] p-1">
                <button
                  onClick={() => {
                    setBulk(false);
                    setMachines(machines.slice(0, 1));
                  }}
                  className={cn(
                    "flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                    !bulk ? "bg-primary text-white" : "text-muted-foreground hover:text-white"
                  )}
                >
                  <Truck className="h-3.5 w-3.5" /> One machine
                </button>
                <button
                  onClick={() => setBulk(true)}
                  className={cn(
                    "flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                    bulk ? "bg-primary text-white" : "text-muted-foreground hover:text-white"
                  )}
                >
                  <Layers className="h-3.5 w-3.5" /> Several machines
                </button>
              </div>

              {bulk && (
                <p className="text-[11px] text-muted-foreground">
                  {machines.length === 0
                    ? "Select every TMM affected — each machine gets its own linked delay record."
                    : `${machines.length} selected: ${machines.map((m) => m.machine_no).join(", ")}`}
                </p>
              )}

              <MachinePicker
                equipment={snapshot?.equipment || []}
                categories={snapshot?.categories || []}
                value={machines[0]?.id}
                multiple={bulk}
                values={machines.map((m) => m.id)}
                onToggle={(m) =>
                  setMachines((prev) =>
                    prev.some((x) => x.id === m.id) ? prev.filter((x) => x.id !== m.id) : [...prev, m]
                  )
                }
                onSelect={(m) => {
                  setMachines([m]);
                  setStep(2);
                }}
              />
            </div>
          ) : step === 2 ? (
            <div>
              <p className="mb-2 text-xs text-muted-foreground">
                {machines.length > 1
                  ? `Applying to ${machines.length} machines (${sharedCategory || "mixed types"})`
                  : `${machines[0]?.machine_no} · ${machines[0]?.category_name || machines[0]?.category_code}`}
              </p>
              <DelayCodePicker
                codes={snapshot?.delayCodes || []}
                categories={categories}
                equipmentCategory={sharedCategory}
                value={code?.id}
                onSelect={(c) => {
                  setCode(c);
                  setStep(3);
                }}
              />
            </div>
          ) : (
            <div className="space-y-4">
              <div className="rounded-xl border border-border/80 bg-white/[0.02] p-4">
                <p className="mb-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                  Auto-populated from the fleet record
                </p>
                <div className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
                  <Row
                    label={machines.length > 1 ? `Machines (${machines.length})` : "Machine"}
                    value={machines.map((m) => m.machine_no).join(", ")}
                    strong
                  />
                  <Row label="Equipment type" value={sharedCategory || "Mixed"} />
                  <Row
                    label="Date"
                    value={new Date(start).toLocaleDateString("en-GB", {
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                    })}
                  />
                  <Row label="Shift" value={shift?.name || "—"} />
                  <Row label="Reason" value={code.description} strong />
                  <Row label="Responsible department" value={code.department || "—"} />
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border/60 pt-3">
                  <TonePill tone={categoryTone(categories, code.delay_category_code)}>
                    {code.delay_category_name || code.subcategory || "Unclassified"}
                  </TonePill>
                  <TonePill tone={code.availability_impact ? "danger" : "warning"}>
                    {code.availability_impact ? "Reduces availability" : "Reduces utilisation"}
                  </TonePill>
                  {code.external_flag && <TonePill tone="external">External influence</TonePill>}
                  <span className="text-[11px] text-muted-foreground">Booked by you</span>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                  Start time <span className="text-muted-foreground/60">(defaults to now — correct if needed)</span>
                </label>
                <input
                  type="datetime-local"
                  value={start}
                  onChange={(e) => setStart(e.target.value)}
                  className="h-10 w-full rounded-xl border border-border bg-white/[0.03] px-3 text-sm text-white focus:border-primary/60 focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                  Comments <span className="text-muted-foreground/60">(optional)</span>
                </label>
                <textarea
                  value={comments}
                  onChange={(e) => setComments(e.target.value)}
                  rows={3}
                  placeholder="What did the operator report?"
                  className="w-full rounded-xl border border-border bg-white/[0.03] px-3 py-2 text-sm text-white placeholder:text-muted-foreground/60 focus:border-primary/60 focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>

              {error && (
                <div className="flex items-start gap-2 rounded-xl border border-danger/40 bg-danger/10 px-3 py-2.5">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-danger" />
                  <p className="text-xs text-danger">{error}</p>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-border/70 bg-white/[0.02] px-5 py-3">
          {result ? (
            <>
              <button
                onClick={reset}
                className="rounded-xl border border-border px-3 py-2 text-sm text-muted-foreground hover:text-white"
              >
                Book another
              </button>
              <button
                onClick={() => onOpenChange(false)}
                className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary/90"
              >
                Done
              </button>
            </>
          ) : (
            <>
              <button
                onClick={() => (step === 1 ? onOpenChange(false) : setStep(step - 1))}
                className="flex items-center gap-1.5 rounded-xl border border-border px-3 py-2 text-sm text-muted-foreground transition-colors hover:text-white"
              >
                <ArrowLeft className="h-4 w-4" /> {step === 1 ? "Cancel" : "Back"}
              </button>
              {step < 3 ? (
                <button
                  disabled={!canNext}
                  onClick={() => setStep(step + 1)}
                  className="flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Continue <ArrowRight className="h-4 w-4" />
                </button>
              ) : (
                <button
                  disabled={mutation.isPending}
                  onClick={submit}
                  className="flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-primary/90 disabled:opacity-60"
                >
                  {mutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                  {mutation.isPending ? "Saving…" : machines.length > 1 ? `Book ${machines.length} machines` : "Confirm booking"}
                </button>
              )}
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function categoryTone(categories, code) {
  const map = { danger: "danger", warning: "warning", primary: "primary", external: "external", success: "success", muted: "muted" };
  const found = categories.find((c) => c.code === code);
  return map[found?.tone] || "warning";
}

function Row({ label, value, strong }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-0.5">
      <span className="text-[11px] text-muted-foreground">{label}</span>
      <span className={cn("truncate text-right text-xs", strong ? "font-semibold text-white" : "text-white/85")}>
        {value}
      </span>
    </div>
  );
}