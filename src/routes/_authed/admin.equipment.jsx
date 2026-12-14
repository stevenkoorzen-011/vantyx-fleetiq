import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus, Pencil, Power, Loader2, Search, ArrowLeft } from "lucide-react";
import { Link } from "@tanstack/react-router";
import Panel from "@/components/dashboard/Panel";
import AdminGuard from "@/components/admin/AdminGuard";
import { Field, Input, Select, Toggle } from "@/components/admin/Field";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import StatusPill from "@/components/fleet/StatusPill";
import { base44 } from "@/api/base44Client";
import { useSnapshot } from "@/lib/use-fleet";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/admin/equipment")({
  ssr: false,
  head: () => ({ meta: [{ title: "Equipment — Vantyx FLEETIQ" }] }),
  component: () => (
    <AdminGuard>
      <EquipmentAdmin />
    </AdminGuard>
  ),
});

const EMPTY = {
  machine_no: "",
  category_code: "",
  description: "",
  manufacturer: "",
  model: "",
  department: "",
  operational_area: "",
  commissioning_date: "",
  reporting_include: true,
  lifecycle_status: "active",
  site_code: "",
};

function EquipmentAdmin() {
  const { data } = useSnapshot();
  const queryClient = useQueryClient();
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [categoryDialog, setCategoryDialog] = useState(false);
  const [catForm, setCatForm] = useState({ code: "", name: "", tone: "primary", sort_order: 0 });
  const [targetEdit, setTargetEdit] = useState(null);

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["fleet-snapshot"] });

  const save = useMutation({
    mutationFn: async (payload) => {
      const category = (data?.categories || []).find((c) => c.code === payload.category_code);
      const body = {
        ...payload,
        category_name: category?.name || payload.category_code,
        site_code: payload.site_code || data?.site?.code,
        is_starter: false,
      };
      if (payload.id) {
        const { id, ...rest } = body;
        return base44.entities.Equipment.update(id, rest);
      }
      return base44.entities.Equipment.create(body);
    },
    onSuccess: () => {
      invalidate();
      toast.success("Equipment saved");
      setEditing(null);
    },
    onError: (e) => toast.error(e?.message || "Equipment could not be saved"),
  });

  const toggleActive = useMutation({
    mutationFn: (machine) =>
      base44.entities.Equipment.update(machine.id, {
        lifecycle_status: machine.lifecycle_status === "active" ? "inactive" : "active",
        live_status: machine.lifecycle_status === "active" ? "inactive" : "available",
      }),
    onSuccess: () => {
      invalidate();
      toast.success("Equipment status updated — history preserved");
    },
    onError: (e) => toast.error(e?.message || "Status could not be changed"),
  });

  const saveCategory = useMutation({
    mutationFn: (payload) => base44.entities.EquipmentCategory.create(payload),
    onSuccess: () => {
      invalidate();
      toast.success("Category added");
      setCategoryDialog(false);
      setCatForm({ code: "", name: "", tone: "primary", sort_order: 0 });
    },
    onError: (e) => toast.error(e?.message || "Category could not be saved"),
  });

  const saveTargets = useMutation({
    mutationFn: (payload) =>
      base44.entities.EquipmentCategory.update(payload.id, {
        availability_target: Number(payload.availability_target),
        availability_floor: Number(payload.availability_floor),
      }),
    onSuccess: () => {
      invalidate();
      toast.success("Availability target saved");
      setTargetEdit(null);
    },
    onError: (e) => toast.error(e?.message || "Target could not be saved"),
  });

  const machines = (data?.equipment || [])
    .filter((m) => (query ? m.machine_no.toLowerCase().includes(query.toLowerCase()) : true))
    .sort((a, b) => a.machine_no.localeCompare(b.machine_no));

  const open = (machine) => {
    setForm(
      machine
        ? {
            id: machine.id,
            machine_no: machine.machine_no || "",
            category_code: machine.category_code || "",
            description: machine.description || "",
            manufacturer: machine.manufacturer || "",
            model: machine.model || "",
            department: machine.department || "",
            operational_area: machine.operational_area || "",
            commissioning_date: machine.commissioning_date || "",
            reporting_include: machine.reporting_include !== false,
            lifecycle_status: machine.lifecycle_status || "active",
            site_code: machine.site_code || data?.site?.code || "",
          }
        : { ...EMPTY, category_code: data?.categories?.[0]?.code || "", site_code: data?.site?.code || "" }
    );
    setEditing(machine || {});
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Link to="/admin" className="mb-2 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-white">
            <ArrowLeft className="h-3.5 w-3.5" /> Administration
          </Link>
          <h1 className="font-heading text-2xl font-semibold text-white">Equipment & categories</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {machines.length} machines · deactivating preserves all historical records
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search machine…"
              className="h-9 w-40 rounded-lg border border-border/80 bg-white/[0.03] pl-9 pr-3 text-sm text-white focus:border-primary/60 focus:outline-none"
            />
          </div>
          <button
            onClick={() => setCategoryDialog(true)}
            className="rounded-xl border border-border px-3 py-2 text-sm text-muted-foreground hover:text-white"
          >
            New category
          </button>
          <button
            onClick={() => open(null)}
            className="flex items-center gap-1.5 rounded-xl bg-primary px-3 py-2 text-sm font-semibold text-white hover:bg-primary/90"
          >
            <Plus className="h-4 w-4" /> Add machine
          </button>
        </div>
      </div>

      <Panel bodyClassName="px-0 py-0">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead>
              <tr className="border-b border-border/60 text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
                <th className="px-5 py-2.5 text-left font-semibold">Machine</th>
                <th className="px-3 py-2.5 text-left font-semibold">Category</th>
                <th className="px-3 py-2.5 text-left font-semibold">Area</th>
                <th className="px-3 py-2.5 text-left font-semibold">Department</th>
                <th className="px-3 py-2.5 text-left font-semibold">Status</th>
                <th className="px-3 py-2.5 text-left font-semibold">Reporting</th>
                <th className="px-5 py-2.5 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {machines.map((m) => (
                <tr key={m.id} className="hover:bg-white/[0.02]">
                  <td className="num px-5 py-2 font-heading font-semibold text-white">{m.machine_no}</td>
                  <td className="px-3 py-2 text-xs text-muted-foreground">{m.category_name || m.category_code}</td>
                  <td className="px-3 py-2 text-xs text-muted-foreground">{m.operational_area || "—"}</td>
                  <td className="px-3 py-2 text-xs text-muted-foreground">{m.department || "—"}</td>
                  <td className="px-3 py-2">
                    <StatusPill status={m.lifecycle_status === "inactive" ? "inactive" : m.live_status} />
                  </td>
                  <td className="px-3 py-2 text-xs text-muted-foreground">
                    {m.reporting_include === false ? "Excluded" : "Included"}
                  </td>
                  <td className="px-5 py-2">
                    <div className="flex justify-end gap-1">
                      <button
                        onClick={() => open(m)}
                        className="grid h-7 w-7 place-items-center rounded-lg border border-border text-muted-foreground hover:text-white"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => toggleActive.mutate(m)}
                        className={cn(
                          "grid h-7 w-7 place-items-center rounded-lg border",
                          m.lifecycle_status === "active"
                            ? "border-border text-muted-foreground hover:text-danger"
                            : "border-success/40 text-success"
                        )}
                      >
                        <Power className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel title="Equipment categories" subtitle="Reporting groups used across dashboards">
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {(data?.categories || []).map((c) => (
            <div key={c.id} className="flex items-center gap-3 rounded-xl border border-border/70 bg-white/[0.02] px-3 py-2">
              <span className="num rounded-md bg-primary/12 px-1.5 py-0.5 text-[11px] font-semibold text-primary">
                {c.code}
              </span>
              <span className="flex-1 truncate text-sm text-white">{c.name}</span>
              <span className="num text-[10px] text-muted-foreground">{c.availability_target ?? 85}%</span>
              <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
                {(data?.equipment || []).filter((e) => e.category_code === c.code).length}
              </span>
              <button
                onClick={() =>
                  setTargetEdit({
                    id: c.id,
                    name: c.name,
                    availability_target: c.availability_target ?? 85,
                    availability_floor: c.availability_floor ?? 80,
                  })
                }
                className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-border text-muted-foreground hover:text-white"
                title="Availability target"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      </Panel>

      <Dialog open={!!editing} onOpenChange={(v) => !v && setEditing(null)}>
        <DialogContent className="max-h-[90vh] overflow-hidden border-border bg-card sm:max-w-[600px]">
          <DialogHeader>
            <DialogTitle className="text-base text-white">
              {form.id ? `Edit ${form.machine_no}` : "Add machine"}
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Machine numbers must be unique on the site.
            </DialogDescription>
          </DialogHeader>
          <div className="scroll-thin max-h-[60vh] space-y-3 overflow-y-auto pr-1">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Machine number">
                <Input value={form.machine_no} onChange={(e) => setForm({ ...form, machine_no: e.target.value })} placeholder="DT-09" />
              </Field>
              <Field label="Equipment category">
                <Select value={form.category_code} onChange={(e) => setForm({ ...form, category_code: e.target.value })}>
                  <option value="" className="bg-card">Select…</option>
                  {(data?.categories || []).map((c) => (
                    <option key={c.code} value={c.code} className="bg-card">
                      {c.code} — {c.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Description">
                <Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
              </Field>
              <Field label="Site">
                <Select value={form.site_code} onChange={(e) => setForm({ ...form, site_code: e.target.value })}>
                  {(data?.sites || []).map((s) => (
                    <option key={s.code} value={s.code} className="bg-card">
                      {s.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Manufacturer">
                <Input value={form.manufacturer} onChange={(e) => setForm({ ...form, manufacturer: e.target.value })} />
              </Field>
              <Field label="Model">
                <Input value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} />
              </Field>
              <Field label="Department">
                <Input value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} />
              </Field>
              <Field label="Operational area">
                <Select value={form.operational_area} onChange={(e) => setForm({ ...form, operational_area: e.target.value })}>
                  <option value="" className="bg-card">Not set</option>
                  {(data?.site?.operational_areas || []).map((a) => (
                    <option key={a} value={a} className="bg-card">
                      {a}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Commissioning date">
                <Input
                  type="date"
                  value={form.commissioning_date}
                  onChange={(e) => setForm({ ...form, commissioning_date: e.target.value })}
                />
              </Field>
              <Field label="Lifecycle status">
                <Select value={form.lifecycle_status} onChange={(e) => setForm({ ...form, lifecycle_status: e.target.value })}>
                  <option value="active" className="bg-card">Active</option>
                  <option value="inactive" className="bg-card">Inactive</option>
                </Select>
              </Field>
            </div>
            <Toggle
              checked={form.reporting_include}
              onChange={(v) => setForm({ ...form, reporting_include: v })}
              label="Include in availability and utilisation reporting"
            />
          </div>
          <div className="flex justify-end gap-2 border-t border-border/60 pt-3">
            <button
              onClick={() => setEditing(null)}
              className="rounded-xl border border-border px-3 py-2 text-sm text-muted-foreground hover:text-white"
            >
              Cancel
            </button>
            <button
              disabled={!form.machine_no || !form.category_code || save.isPending}
              onClick={() => save.mutate(form)}
              className="flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary/90 disabled:opacity-50"
            >
              {save.isPending && <Loader2 className="h-4 w-4 animate-spin" />} Save machine
            </button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={categoryDialog} onOpenChange={setCategoryDialog}>
        <DialogContent className="border-border bg-card sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle className="text-base text-white">New equipment category</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <Field label="Code">
              <Input value={catForm.code} onChange={(e) => setCatForm({ ...catForm, code: e.target.value.toUpperCase() })} placeholder="ADT" />
            </Field>
            <Field label="Name">
              <Input value={catForm.name} onChange={(e) => setCatForm({ ...catForm, name: e.target.value })} placeholder="Articulated Dump Truck" />
            </Field>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setCategoryDialog(false)}
                className="rounded-xl border border-border px-3 py-2 text-sm text-muted-foreground hover:text-white"
              >
                Cancel
              </button>
              <button
                disabled={!catForm.code || !catForm.name || saveCategory.isPending}
                onClick={() => saveCategory.mutate(catForm)}
                className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary/90 disabled:opacity-50"
              >
                Add category
              </button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!targetEdit} onOpenChange={(v) => !v && setTargetEdit(null)}>
        <DialogContent className="border-border bg-card sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle className="text-base text-white">Availability target — {targetEdit?.name}</DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              The video wall shows this fleet green at target, amber between the floor and the target, and red below the
              floor.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Target %">
              <Input
                type="number"
                value={targetEdit?.availability_target ?? 85}
                onChange={(e) => setTargetEdit({ ...targetEdit, availability_target: e.target.value })}
              />
            </Field>
            <Field label="Critical below %">
              <Input
                type="number"
                value={targetEdit?.availability_floor ?? 80}
                onChange={(e) => setTargetEdit({ ...targetEdit, availability_floor: e.target.value })}
              />
            </Field>
          </div>
          <div className="flex justify-end gap-2 border-t border-border/60 pt-3">
            <button
              onClick={() => setTargetEdit(null)}
              className="rounded-xl border border-border px-3 py-2 text-sm text-muted-foreground hover:text-white"
            >
              Cancel
            </button>
            <button
              disabled={saveTargets.isPending}
              onClick={() => saveTargets.mutate(targetEdit)}
              className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary/90 disabled:opacity-50"
            >
              Save target
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}