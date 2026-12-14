import { useEffect, useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CloudLightning, Loader2, AlertTriangle, CheckSquare, Square } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { createExternalEvent } from "@/lib/server-fns";
import { localInputValue } from "@/lib/use-fleet";
import { cn } from "@/lib/utils";

export default function ExternalBookingDialog({ open, onOpenChange, snapshot, defaultCodeId }) {
  const queryClient = useQueryClient();
  const [codeId, setCodeId] = useState("");
  const [start, setStart] = useState(localInputValue());
  const [area, setArea] = useState("");
  const [description, setDescription] = useState("");
  const [selected, setSelected] = useState([]);
  const [error, setError] = useState("");

  const equipment = snapshot?.equipment || [];
  const categories = snapshot?.categories || [];
  const externalCodes = (snapshot?.delayCodes || []).filter(
    (c) => c.main_category === "external_influence" && c.active !== false
  );

  useEffect(() => {
    if (open) {
      setCodeId(defaultCodeId || externalCodes[0]?.id || "");
      setStart(localInputValue());
      setArea(snapshot?.site?.operational_areas?.[0] || "");
      setDescription("");
      setSelected([]);
      setError("");
    }
  }, [open]);

  const eligible = equipment.filter((m) => m.lifecycle_status !== "inactive");

  const toggle = (id) =>
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const toggleCategory = (code) => {
    const ids = eligible.filter((m) => m.category_code === code).map((m) => m.id);
    const allSelected = ids.every((id) => selected.includes(id));
    setSelected((prev) => (allSelected ? prev.filter((id) => !ids.includes(id)) : Array.from(new Set([...prev, ...ids]))));
  };

  const mutation = useMutation({
    mutationFn: (payload) => createExternalEvent({ data: payload }),
    onSuccess: (res) => {
      if (!res?.ok) {
        setError(res?.message || "The external influence could not be saved.");
        return;
      }
      queryClient.invalidateQueries({ queryKey: ["fleet-snapshot"] });
      queryClient.invalidateQueries({ queryKey: ["fleet-analytics"] });
      toast.success(`External influence opened against ${res.affected} machines`);
      onOpenChange(false);
    },
    onError: (err) => setError(err?.message || "The external influence could not be saved."),
  });

  const code = useMemo(() => externalCodes.find((c) => c.id === codeId), [codeId, externalCodes]);

  const submit = () => {
    if (!selected.length) {
      setError("Select at least one affected machine.");
      return;
    }
    setError("");
    mutation.mutate({
      title: code?.description || "External influence",
      delayCodeId: codeId,
      startTime: new Date(start).toISOString(),
      machineIds: selected,
      operationalArea: area,
      department: code?.department,
      description,
      siteCode: snapshot?.site?.code,
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-hidden border-border bg-card p-0 sm:max-w-[680px]">
        <DialogHeader className="border-b border-border/70 px-5 py-4">
          <DialogTitle className="flex items-center gap-2 text-base text-white">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-external/15 text-external ring-1 ring-external/30">
              <CloudLightning className="h-4 w-4" />
            </span>
            Book External Influence
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            One event, many machines — each machine keeps its own impact duration.
          </DialogDescription>
        </DialogHeader>

        <div className="scroll-thin max-h-[62vh] space-y-4 overflow-y-auto px-5 py-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">External influence</label>
              <select
                value={codeId}
                onChange={(e) => setCodeId(e.target.value)}
                className="h-10 w-full rounded-xl border border-border bg-white/[0.03] px-3 text-sm text-white focus:border-primary/60 focus:outline-none"
              >
                {externalCodes.map((c) => (
                  <option key={c.id} value={c.id} className="bg-card">
                    {c.description}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Start date & time</label>
              <input
                type="datetime-local"
                value={start}
                onChange={(e) => setStart(e.target.value)}
                className="h-10 w-full rounded-xl border border-border bg-white/[0.03] px-3 text-sm text-white focus:border-primary/60 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Affected operational area</label>
            <select
              value={area}
              onChange={(e) => setArea(e.target.value)}
              className="h-10 w-full rounded-xl border border-border bg-white/[0.03] px-3 text-sm text-white focus:border-primary/60 focus:outline-none"
            >
              <option value="" className="bg-card">
                All areas
              </option>
              {(snapshot?.site?.operational_areas || []).map((a) => (
                <option key={a} value={a} className="bg-card">
                  {a}
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="mb-2 flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-xs font-medium text-muted-foreground">Bulk select:</span>
              {categories.map((c) => {
                const ids = eligible.filter((m) => m.category_code === c.code).map((m) => m.id);
                if (!ids.length) return null;
                const allSelected = ids.every((id) => selected.includes(id));
                return (
                  <button
                    key={c.code}
                    onClick={() => toggleCategory(c.code)}
                    className={cn(
                      "rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors",
                      allSelected ? "bg-external text-white" : "bg-white/5 text-muted-foreground hover:text-white"
                    )}
                  >
                    All {c.code}
                  </button>
                );
              })}
              <button
                onClick={() => setSelected(selected.length === eligible.length ? [] : eligible.map((m) => m.id))}
                className="rounded-lg bg-white/5 px-2 py-1 text-[11px] font-semibold text-muted-foreground hover:text-white"
              >
                {selected.length === eligible.length ? "Clear all" : "All eligible"}
              </button>
              <span className="num ml-auto text-[11px] text-external">{selected.length} selected</span>
            </div>

            <div className="scroll-thin grid max-h-[190px] grid-cols-2 gap-1.5 overflow-y-auto rounded-xl border border-border/70 p-2 sm:grid-cols-3">
              {eligible.map((m) => {
                const on = selected.includes(m.id);
                const onBreakdown = m.live_status === "breakdown";
                return (
                  <button
                    key={m.id}
                    onClick={() => toggle(m.id)}
                    className={cn(
                      "flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-left transition-colors",
                      on ? "border-external/60 bg-external/10" : "border-border/60 hover:border-white/20"
                    )}
                  >
                    {on ? (
                      <CheckSquare className="h-3.5 w-3.5 shrink-0 text-external" />
                    ) : (
                      <Square className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                    )}
                    <span className="num truncate text-xs font-semibold text-white">{m.machine_no}</span>
                    {onBreakdown && <AlertTriangle className="h-3 w-3 shrink-0 text-danger" title="Already on breakdown" />}
                  </button>
                );
              })}
            </div>
            <p className="mt-1.5 text-[11px] text-muted-foreground">
              Machines already on breakdown are recorded against the external event but keep their breakdown status.
            </p>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
              Description <span className="text-muted-foreground/60">(optional)</span>
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              placeholder="Crusher 02 blocked — maintenance attending"
              className="w-full rounded-xl border border-border bg-white/[0.03] px-3 py-2 text-sm text-white placeholder:text-muted-foreground/60 focus:border-primary/60 focus:outline-none"
            />
          </div>

          {error && <p className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-xs text-danger">{error}</p>}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-border/70 bg-white/[0.02] px-5 py-3">
          <button
            onClick={() => onOpenChange(false)}
            className="rounded-xl border border-border px-3 py-2 text-sm text-muted-foreground hover:text-white"
          >
            Cancel
          </button>
          <button
            disabled={mutation.isPending || !selected.length}
            onClick={submit}
            className="flex items-center gap-2 rounded-xl bg-external px-4 py-2 text-sm font-semibold text-white hover:bg-external/90 disabled:opacity-50"
          >
            {mutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            Confirm for {selected.length || 0} machines
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}