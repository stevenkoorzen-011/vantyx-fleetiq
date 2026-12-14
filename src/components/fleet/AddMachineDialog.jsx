import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2, Plus } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/admin/Field";
import { createEquipment } from "@/lib/server-fns-production";

const EMPTY = {
  machineNo: "",
  categoryCode: "",
  description: "",
  manufacturer: "",
  model: "",
  department: "",
  operationalArea: "",
  engineHours: "0",
};

export default function AddMachineDialog({ open, onOpenChange, snapshot }) {
  const queryClient = useQueryClient();
  const createFn = useServerFn(createEquipment);
  const [form, setForm] = useState(EMPTY);

  useEffect(() => {
    if (!open) return;
    setForm({ ...EMPTY, categoryCode: snapshot?.categories?.[0]?.code || "" });
  }, [open]);

  const save = useMutation({
    mutationFn: () =>
      createFn({
        data: {
          machineNo: form.machineNo.trim(),
          categoryCode: form.categoryCode,
          description: form.description.trim() || undefined,
          manufacturer: form.manufacturer.trim() || undefined,
          model: form.model.trim() || undefined,
          department: form.department.trim() || undefined,
          operationalArea: form.operationalArea || undefined,
          engineHours: Number(form.engineHours) || 0,
        },
      }),
    onSuccess: (res) => {
      if (!res?.ok) {
        toast.error(res?.message || "The machine could not be added");
        return;
      }
      queryClient.invalidateQueries({ queryKey: ["fleet-snapshot"] });
      toast.success(`${res.machineNo} added to the fleet`);
      onOpenChange(false);
    },
    onError: (e) => toast.error(e?.message || "The machine could not be added"),
  });

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="border-border bg-card sm:max-w-[560px]">
        <DialogHeader>
          <DialogTitle className="text-base text-white">Add equipment</DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            The machine is added to the active fleet and starts as standby.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Machine number">
            <Input value={form.machineNo} onChange={set("machineNo")} placeholder="DT-09" />
          </Field>
          <Field label="Equipment category">
            <Select value={form.categoryCode} onChange={set("categoryCode")}>
              <option value="" className="bg-card">
                Select…
              </option>
              {(snapshot?.categories || []).map((c) => (
                <option key={c.code} value={c.code} className="bg-card">
                  {c.code} — {c.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Manufacturer">
            <Input value={form.manufacturer} onChange={set("manufacturer")} placeholder="Caterpillar" />
          </Field>
          <Field label="Model">
            <Input value={form.model} onChange={set("model")} placeholder="777E" />
          </Field>
          <Field label="Department">
            <Input value={form.department} onChange={set("department")} placeholder="Mining" />
          </Field>
          <Field label="Operational area">
            <Select value={form.operationalArea} onChange={set("operationalArea")}>
              <option value="" className="bg-card">
                Not set
              </option>
              {(snapshot?.site?.operational_areas || []).map((a) => (
                <option key={a} value={a} className="bg-card">
                  {a}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Engine hours">
            <Input type="number" value={form.engineHours} onChange={set("engineHours")} />
          </Field>
          <Field label="Description">
            <Input value={form.description} onChange={set("description")} />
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
            disabled={!form.machineNo.trim() || !form.categoryCode || save.isPending}
            onClick={() => save.mutate()}
            className="flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary/90 disabled:opacity-50"
          >
            {save.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            Add to fleet
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}