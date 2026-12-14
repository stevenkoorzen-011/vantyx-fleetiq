import { useMemo, useState } from "react";
import { Search, Check } from "lucide-react";
import StatusPill, { statusMeta } from "./StatusPill";
import { cn } from "@/lib/utils";

export default function MachinePicker({
  equipment,
  value,
  onSelect,
  categories = [],
  multiple = false,
  values = [],
  onToggle,
}) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return equipment
      .filter((m) => m.lifecycle_status !== "inactive")
      .filter((m) => (category === "all" ? true : m.category_code === category))
      .filter((m) =>
        q ? m.machine_no.toLowerCase().includes(q) || (m.category_name || "").toLowerCase().includes(q) : true
      )
      .sort((a, b) => a.machine_no.localeCompare(b.machine_no));
  }, [equipment, query, category]);

  return (
    <div>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search machine number or type…"
          className="h-11 w-full rounded-xl border border-border bg-white/[0.03] pl-10 pr-3 text-sm text-white placeholder:text-muted-foreground/70 focus:border-primary/60 focus:outline-none focus:ring-2 focus:ring-primary/20"
        />
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        <button
          onClick={() => setCategory("all")}
          className={cn(
            "rounded-lg px-2.5 py-1 text-xs font-medium transition-colors",
            category === "all" ? "bg-primary text-white" : "bg-white/5 text-muted-foreground hover:text-white"
          )}
        >
          All ({equipment.filter((m) => m.lifecycle_status !== "inactive").length})
        </button>
        {categories.map((c) => {
          const count = equipment.filter((m) => m.category_code === c.code && m.lifecycle_status !== "inactive").length;
          if (!count) return null;
          return (
            <button
              key={c.code}
              onClick={() => setCategory(c.code)}
              className={cn(
                "rounded-lg px-2.5 py-1 text-xs font-medium transition-colors",
                category === c.code ? "bg-primary text-white" : "bg-white/5 text-muted-foreground hover:text-white"
              )}
            >
              {c.code} ({count})
            </button>
          );
        })}
      </div>

      <div className="scroll-thin mt-3 grid max-h-[290px] grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-3">
        {list.map((m) => {
          const meta = statusMeta(m.live_status);
          const selected = multiple ? values.includes(m.id) : value === m.id;
          return (
            <button
              key={m.id}
              onClick={() => (multiple ? onToggle(m) : onSelect(m))}
              className={cn(
                "group relative flex flex-col items-start gap-1 rounded-xl border p-2.5 text-left transition-all",
                selected
                  ? "border-primary bg-primary/10 ring-1 ring-primary/50"
                  : "border-border/80 bg-white/[0.02] hover:border-white/25 hover:bg-white/[0.05]"
              )}
            >
              <div className="flex w-full items-center justify-between">
                <span className="num font-heading text-sm font-semibold text-white">{m.machine_no}</span>
                {selected ? (
                  <Check className="h-3.5 w-3.5 text-primary" />
                ) : (
                  <span className={cn("h-1.5 w-1.5 rounded-full", meta.dot)} />
                )}
              </div>
              <span className="w-full truncate text-[10px] uppercase tracking-wider text-muted-foreground">
                {m.category_name || m.category_code}
              </span>
              <StatusPill status={m.live_status} className="mt-0.5 scale-90 origin-left" />
            </button>
          );
        })}
        {list.length === 0 && (
          <p className="col-span-full py-8 text-center text-sm text-muted-foreground">No machines match that search.</p>
        )}
      </div>
    </div>
  );
}