import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus, Pencil, Loader2, ArrowLeft, Layers } from "lucide-react";
import Panel from "@/components/dashboard/Panel";
import AdminGuard from "@/components/admin/AdminGuard";
import { Field, Input, Select, Textarea, Toggle } from "@/components/admin/Field";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { TonePill } from "@/components/fleet/StatusPill";
import { base44 } from "@/api/base44Client";
import { useSnapshot } from "@/lib/use-fleet";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/admin/categories")({
  ssr: false,
  head: () => ({ meta: [{ title: "Delay Categories — Vantyx FLEETIQ" }] }),
  component: () => (
    <AdminGuard>
      <CategoriesAdmin />
    </AdminGuard>
  ),
});

const TONES = ["danger", "warning", "primary", "external", "success", "muted"];

const TREATMENTS = [
  { value: "availability_loss", label: "Availability loss" },
  { value: "utilisation_loss", label: "Utilisation loss" },
  { value: "external_separate", label: "External — reported separately" },
  { value: "exclude", label: "Exclude from KPIs" },
];

const EMPTY = {
  code: "",
  name: "",
  description: "",
  mechanical: false,
  availability_impact: false,
  utilisation_impact: true,
  external_flag: false,
  reporting_treatment: "utilisation_loss",
  tone: "warning",
  sort_order: 50,
  active: true,
};

function CategoriesAdmin() {
  const { data } = useSnapshot();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["fleet-snapshot"] });

  const save = useMutation({
    mutationFn: (payload) => {
      if (payload.id) {
        const { id, ...rest } = payload;
        return base44.entities.DelayCategory.update(id, rest);
      }
      return base44.entities.DelayCategory.create(payload);
    },
    onSuccess: () => {
      invalidate();
      toast.success("Delay category saved");
      setEditing(null);
    },
    onError: (e) => toast.error(e?.message || "The category could not be saved"),
  });

  const toggle = useMutation({
    mutationFn: (c) => base44.entities.DelayCategory.update(c.id, { active: c.active === false }),
    onSuccess: () => {
      invalidate();
      toast.success("Category updated");
    },
    onError: (e) => toast.error(e?.message || "The category could not be updated"),
  });

  const rows = useMemo(() => {
    const counts = new Map();
    (data?.delayCodes || []).forEach((c) => {
      counts.set(c.delay_category_code, (counts.get(c.delay_category_code) || 0) + 1);
    });
    return (data?.delayCategories || [])
      .map((c) => ({ ...c, reasons: counts.get(c.code) || 0 }))
      .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
  }, [data]);

  const open = (cat) => {
    setForm(cat ? { ...EMPTY, ...cat } : { ...EMPTY });
    setEditing(cat || {});
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Link to="/admin" className="mb-2 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-white">
            <ArrowLeft className="h-3.5 w-3.5" /> Administration
          </Link>
          <h1 className="font-heading text-2xl font-semibold text-white">Delay categories</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {rows.length} categories · what happened, separate from how it affects performance
          </p>
        </div>
        <button
          onClick={() => open(null)}
          className="flex items-center gap-1.5 rounded-xl bg-primary px-3 py-2 text-sm font-semibold text-white hover:bg-primary/90"
        >
          <Plus className="h-4 w-4" /> New category
        </button>
      </div>

      <Panel bodyClassName="px-0 py-0">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-sm">
            <thead>
              <tr className="border-b border-border/60 text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
                <th className="px-5 py-2.5 text-left font-semibold">Code</th>
                <th className="px-3 py-2.5 text-left font-semibold">Category</th>
                <th className="px-3 py-2.5 text-left font-semibold">Treatment</th>
                <th className="px-3 py-2.5 text-left font-semibold">Defaults</th>
                <th className="px-3 py-2.5 text-right font-semibold">Reasons</th>
                <th className="px-3 py-2.5 text-left font-semibold">Active</th>
                <th className="px-5 py-2.5 text-right font-semibold">Edit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {rows.map((c) => (
                <tr key={c.id} className="hover:bg-white/[0.02]">
                  <td className="num px-5 py-2 font-mono text-xs text-white">{c.code}</td>
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-2">
                      <TonePill tone={c.tone}>{c.name}</TonePill>
                      {c.mechanical && <span className="text-[10px] uppercase tracking-wider text-muted-foreground">mechanical</span>}
                    </div>
                  </td>
                  <td className="px-3 py-2 text-xs text-muted-foreground">{c.reporting_treatment}</td>
                  <td className="px-3 py-2 text-[11px] text-muted-foreground">
                    {[
                      c.availability_impact && "availability",
                      c.utilisation_impact && "utilisation",
                      c.external_flag && "external",
                    ]
                      .filter(Boolean)
                      .join(" · ") || "no impact"}
                  </td>
                  <td className="num px-3 py-2 text-right text-xs text-white">{c.reasons}</td>
                  <td className="px-3 py-2">
                    <button
                      onClick={() => toggle.mutate(c)}
                      className={cn(
                        "rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ring-1",
                        c.active === false
                          ? "bg-white/5 text-muted-foreground ring-white/10"
                          : "bg-success/12 text-success ring-success/30"
                      )}
                    >
                      {c.active === false ? "Inactive" : "Active"}
                    </button>
                  </td>
                  <td className="px-5 py-2 text-right">
                    <button
                      onClick={() => open(c)}
                      className="grid h-7 w-7 place-items-center rounded-lg border border-border text-muted-foreground hover:text-white"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <Dialog open={!!editing} onOpenChange={(v) => !v && setEditing(null)}>
        <DialogContent className="max-h-[90vh] overflow-hidden border-border bg-card sm:max-w-[560px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base text-white">
              <Layers className="h-4 w-4 text-primary" />
              {form.id ? `Edit ${form.name}` : "New delay category"}
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Defaults are applied to new delay reasons in this category and can be overridden per reason.
            </DialogDescription>
          </DialogHeader>
          <div className="scroll-thin max-h-[60vh] space-y-3 overflow-y-auto pr-1">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Code">
                <Input
                  value={form.code}
                  onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                  placeholder="COMMS"
                />
              </Field>
              <Field label="Name">
                <Input
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Communication"
                />
              </Field>
              <Field label="Reporting treatment" hint="How these hours are counted in the KPIs">
                <Select
                  value={form.reporting_treatment}
                  onChange={(e) => setForm({ ...form, reporting_treatment: e.target.value })}
                >
                  {TREATMENTS.map((t) => (
                    <option key={t.value} value={t.value} className="bg-card">
                      {t.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Badge colour">
                <Select value={form.tone} onChange={(e) => setForm({ ...form, tone: e.target.value })}>
                  {TONES.map((t) => (
                    <option key={t} value={t} className="bg-card">
                      {t}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Sort order">
                <Input
                  type="number"
                  value={form.sort_order}
                  onChange={(e) => setForm({ ...form, sort_order: Number(e.target.value) })}
                />
              </Field>
            </div>
            <Field label="Description">
              <Textarea
                value={form.description || ""}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Machine can operate but is standing for this reason"
              />
            </Field>
            <div className="flex flex-wrap gap-4 rounded-xl border border-border/70 bg-white/[0.02] px-3 py-3">
              <Toggle
                checked={!!form.availability_impact}
                onChange={(v) => setForm({ ...form, availability_impact: v })}
                label="Availability impact"
              />
              <Toggle
                checked={!!form.utilisation_impact}
                onChange={(v) => setForm({ ...form, utilisation_impact: v })}
                label="Utilisation impact"
              />
              <Toggle
                checked={!!form.external_flag}
                onChange={(v) => setForm({ ...form, external_flag: v })}
                label="External influence"
              />
              <Toggle
                checked={!!form.mechanical}
                onChange={(v) => setForm({ ...form, mechanical: v })}
                label="Equipment fault"
              />
              <Toggle
                checked={form.active !== false}
                onChange={(v) => setForm({ ...form, active: v })}
                label="Active"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 border-t border-border/60 pt-3">
            <button
              onClick={() => setEditing(null)}
              className="rounded-xl border border-border px-3 py-2 text-sm text-muted-foreground hover:text-white"
            >
              Cancel
            </button>
            <button
              disabled={!form.code || !form.name || save.isPending}
              onClick={() => save.mutate(form)}
              className="flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary/90 disabled:opacity-50"
            >
              {save.isPending && <Loader2 className="h-4 w-4 animate-spin" />} Save category
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}