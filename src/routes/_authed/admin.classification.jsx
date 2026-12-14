import { useMemo, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus, Pencil, Loader2, ArrowLeft, Search, Upload, Zap } from "lucide-react";
import Panel from "@/components/dashboard/Panel";
import AdminGuard from "@/components/admin/AdminGuard";
import { Field, Input, Select, Toggle } from "@/components/admin/Field";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { TonePill } from "@/components/fleet/StatusPill";
import { base44 } from "@/api/base44Client";
import { importDelayCodes } from "@/lib/server-fns";
import { useSnapshot, CATEGORY_LABEL } from "@/lib/use-fleet";
import { cn } from "@/lib/utils";
import { records } from "@/lib/server-fns-records";

export const Route = createFileRoute("/_authed/admin/classification")({
  ssr: false,
  head: () => ({ meta: [{ title: "Delay Classification — Vantyx FLEETIQ" }] }),
  component: () => (
    <AdminGuard>
      <ClassificationAdmin />
    </AdminGuard>
  ),
});

const TREATMENTS = [
  { value: "availability_loss", label: "Availability loss" },
  { value: "utilisation_loss", label: "Utilisation loss" },
  { value: "external_separate", label: "External — reported separately" },
  { value: "exclude", label: "Exclude from KPIs" },
];

const mainFromTreatment = (t) =>
  t === "availability_loss"
    ? "availability_loss"
    : t === "external_separate"
    ? "external_influence"
    : "utilisation_loss";

const EMPTY = {
  code: "",
  description: "",
  delay_category_code: "OPS",
  delay_category_name: "Operational",
  main_category: "utilisation_loss",
  subcategory: "Operational",
  department: "Plant Operations",
  equipment_categories: [],
  availability_impact: false,
  utilisation_impact: true,
  external_flag: false,
  scheduled: false,
  reporting_treatment: "utilisation_loss",
  priority: 50,
  quick_pick: false,
  active: true,
};

function ClassificationAdmin() {
  const { data } = useSnapshot();
  const queryClient = useQueryClient();
  const fileRef = useRef(null);
  const [cat, setCat] = useState("all");
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);

  const categories = data?.delayCategories || [];
  const toneByCode = useMemo(() => new Map(categories.map((c) => [c.code, c.tone])), [categories]);

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["fleet-snapshot"] });

  const save = useMutation({
    mutationFn: (payload) => {
      if (payload.id) {
        const { id, ...rest } = payload;
        return records("DelayCode").update(id, rest);
      }
      return records("DelayCode").create(payload);
    },
    onSuccess: () => {
      invalidate();
      toast.success("Delay code saved");
      setEditing(null);
    },
    onError: (e) => toast.error(e?.message || "Delay code could not be saved"),
  });

  const toggle = useMutation({
    mutationFn: (c) => records("DelayCode").update(c.id, { active: c.active === false }),
    onSuccess: () => {
      invalidate();
      toast.success("Delay code updated");
    },
    onError: (e) => toast.error(e?.message || "Delay code could not be updated"),
  });

  const importCodes = useMutation({
    mutationFn: async (file) => {
      const { file_uri } = await base44.integrations.Core.UploadPrivateFile({ file });
      return importDelayCodes({ data: { fileUri: file_uri } });
    },
    onSuccess: (res) => {
      if (!res?.ok) {
        toast.error(res?.message || "The import could not be read");
        return;
      }
      invalidate();
      toast.success(`${res.created} delay codes imported${res.skipped ? ` · ${res.skipped} skipped` : ""}`);
    },
    onError: (e) => toast.error(e?.message || "The import failed"),
  });

  const codes = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data?.delayCodes || [])
      .filter((c) => (cat === "all" ? true : c.delay_category_code === cat))
      .filter((c) =>
        q
          ? c.description?.toLowerCase().includes(q) ||
            c.code?.toLowerCase().includes(q) ||
            c.delay_category_name?.toLowerCase().includes(q)
          : true
      )
      .sort(
        (a, b) =>
          (a.delay_category_name || "").localeCompare(b.delay_category_name || "") ||
          (a.description || "").localeCompare(b.description || "")
      );
  }, [data, cat, query]);

  const open = (code) => {
    setForm(code ? { ...EMPTY, ...code } : { ...EMPTY });
    setEditing(code || {});
  };

  const applyCategory = (code) => {
    const found = categories.find((c) => c.code === code);
    if (!found) {
      setForm({ ...form, delay_category_code: code });
      return;
    }
    setForm({
      ...form,
      delay_category_code: found.code,
      delay_category_name: found.name,
      subcategory: found.name,
      main_category: mainFromTreatment(found.reporting_treatment),
      reporting_treatment: found.reporting_treatment,
      availability_impact: !!found.availability_impact,
      utilisation_impact: !!found.utilisation_impact,
      external_flag: !!found.external_flag,
    });
  };

  const toggleEquipmentCategory = (code) => {
    const list = form.equipment_categories || [];
    setForm({
      ...form,
      equipment_categories: list.includes(code) ? list.filter((c) => c !== code) : [...list, code],
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Link to="/admin" className="mb-2 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-white">
            <ArrowLeft className="h-3.5 w-3.5" /> Administration
          </Link>
          <h1 className="font-heading text-2xl font-semibold text-white">Delay classification</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {codes.length} reasons · every reason is bookable against an individual TMM
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search reason…"
              className="h-9 w-40 rounded-lg border border-border/80 bg-white/[0.03] pl-9 pr-3 text-sm text-white focus:border-primary/60 focus:outline-none"
            />
          </div>
          <input
            ref={fileRef}
            type="file"
            accept=".csv,.xlsx,.xls"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) importCodes.mutate(file);
              e.target.value = "";
            }}
          />
          <button
            onClick={() => fileRef.current?.click()}
            disabled={importCodes.isPending}
            className="flex items-center gap-1.5 rounded-xl border border-border px-3 py-2 text-sm text-muted-foreground hover:text-white disabled:opacity-50"
          >
            {importCodes.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
            Import
          </button>
          <button
            onClick={() => open(null)}
            className="flex items-center gap-1.5 rounded-xl bg-primary px-3 py-2 text-sm font-semibold text-white hover:bg-primary/90"
          >
            <Plus className="h-4 w-4" /> New reason
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        <button
          onClick={() => setCat("all")}
          className={cn(
            "rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors",
            cat === "all" ? "bg-primary text-white" : "bg-white/5 text-muted-foreground hover:text-white"
          )}
        >
          All
        </button>
        {categories.map((c) => (
          <button
            key={c.code}
            onClick={() => setCat(c.code)}
            className={cn(
              "rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors",
              cat === c.code ? "bg-primary text-white" : "bg-white/5 text-muted-foreground hover:text-white"
            )}
          >
            {c.name}
          </button>
        ))}
      </div>

      <Panel bodyClassName="px-0 py-0">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-sm">
            <thead>
              <tr className="border-b border-border/60 text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
                <th className="px-5 py-2.5 text-left font-semibold">Code</th>
                <th className="px-3 py-2.5 text-left font-semibold">Reason</th>
                <th className="px-3 py-2.5 text-left font-semibold">Category</th>
                <th className="px-3 py-2.5 text-left font-semibold">Applies to</th>
                <th className="px-3 py-2.5 text-left font-semibold">Treatment</th>
                <th className="px-3 py-2.5 text-left font-semibold">Active</th>
                <th className="px-5 py-2.5 text-right font-semibold">Edit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {codes.map((c) => (
                <tr key={c.id} className="hover:bg-white/[0.02]">
                  <td className="num px-5 py-2 font-mono text-xs text-white">
                    {c.code}
                    {c.quick_pick && <Zap className="ml-1 inline h-3 w-3 text-primary" />}
                  </td>
                  <td className="px-3 py-2 text-white/90">{c.description}</td>
                  <td className="px-3 py-2">
                    <TonePill tone={toneByCode.get(c.delay_category_code)}>
                      {c.delay_category_name || c.subcategory || "Unclassified"}
                    </TonePill>
                  </td>
                  <td className="px-3 py-2 text-[11px] text-muted-foreground">
                    {c.equipment_categories?.length ? c.equipment_categories.join(", ") : "All machines"}
                  </td>
                  <td className="px-3 py-2 text-xs text-muted-foreground">
                    {CATEGORY_LABEL[c.main_category] || c.reporting_treatment || "—"}
                  </td>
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
        <DialogContent className="max-h-[90vh] overflow-hidden border-border bg-card sm:max-w-[620px]">
          <DialogHeader>
            <DialogTitle className="text-base text-white">
              {form.id ? `Edit ${form.code}` : "New delay reason"}
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Category decides what happened; reporting treatment decides how the hours are counted.
            </DialogDescription>
          </DialogHeader>
          <div className="scroll-thin max-h-[60vh] space-y-3 overflow-y-auto pr-1">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Code">
                <Input
                  value={form.code}
                  onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                  placeholder="COMMS-RAD"
                />
              </Field>
              <Field label="Reason">
                <Input
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="No Radio Signal"
                />
              </Field>
              <Field label="Delay category">
                <Select value={form.delay_category_code} onChange={(e) => applyCategory(e.target.value)}>
                  {categories.map((c) => (
                    <option key={c.code} value={c.code} className="bg-card">
                      {c.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Reporting treatment">
                <Select
                  value={form.reporting_treatment}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      reporting_treatment: e.target.value,
                      main_category: mainFromTreatment(e.target.value),
                    })
                  }
                >
                  {TREATMENTS.map((t) => (
                    <option key={t.value} value={t.value} className="bg-card">
                      {t.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Responsible department">
                <Input value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} />
              </Field>
              <Field label="Priority">
                <Input
                  type="number"
                  value={form.priority}
                  onChange={(e) => setForm({ ...form, priority: Number(e.target.value) })}
                />
              </Field>
            </div>

            <div>
              <p className="mb-1.5 text-xs font-medium text-muted-foreground">
                Applies to equipment categories <span className="text-muted-foreground/60">(none = every machine)</span>
              </p>
              <div className="flex flex-wrap gap-1.5">
                {(data?.categories || []).map((c) => {
                  const on = (form.equipment_categories || []).includes(c.code);
                  return (
                    <button
                      key={c.code}
                      type="button"
                      onClick={() => toggleEquipmentCategory(c.code)}
                      className={cn(
                        "rounded-lg px-2.5 py-1 text-xs font-medium transition-colors",
                        on ? "bg-primary text-white" : "bg-white/5 text-muted-foreground hover:text-white"
                      )}
                    >
                      {c.code}
                    </button>
                  );
                })}
              </div>
            </div>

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
                checked={!!form.scheduled}
                onChange={(v) => setForm({ ...form, scheduled: v })}
                label="Scheduled / planned"
              />
              <Toggle
                checked={!!form.quick_pick}
                onChange={(v) => setForm({ ...form, quick_pick: v })}
                label="Quick access button"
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
              disabled={!form.code || !form.description || save.isPending}
              onClick={() => save.mutate(form)}
              className="flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary/90 disabled:opacity-50"
            >
              {save.isPending && <Loader2 className="h-4 w-4 animate-spin" />} Save reason
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}