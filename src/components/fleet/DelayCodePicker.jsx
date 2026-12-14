import { useMemo, useState } from "react";
import { Search, Zap } from "lucide-react";
import { TonePill } from "./StatusPill";
import { TONE_BY_CATEGORY } from "@/lib/use-fleet";
import { cn } from "@/lib/utils";

/**
 * Searchable delay library grouped by delay category, with the quick-access
 * reasons pinned to the top. Every reason stays bookable against a TMM.
 */
export default function DelayCodePicker({ codes = [], categories = [], equipmentCategory, value, onSelect }) {
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState("all");

  const toneByCode = useMemo(() => new Map(categories.map((c) => [c.code, c.tone])), [categories]);

  const applicable = useMemo(
    () =>
      codes
        .filter((c) => c.active !== false)
        .filter(
          (c) =>
            !equipmentCategory ||
            !c.equipment_categories?.length ||
            c.equipment_categories.includes(equipmentCategory)
        ),
    [codes, equipmentCategory]
  );

  const quick = useMemo(() => applicable.filter((c) => c.quick_pick).slice(0, 10), [applicable]);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return applicable
      .filter((c) => (cat === "all" ? true : (c.delay_category_code || "OTHER") === cat))
      .filter((c) =>
        q
          ? `${c.description} ${c.code} ${c.delay_category_name || ""} ${c.department || ""}`
              .toLowerCase()
              .includes(q)
          : true
      );
  }, [applicable, cat, query]);

  const grouped = useMemo(() => {
    const map = new Map();
    list.forEach((c) => {
      const key = c.delay_category_name || c.subcategory || "Other";
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(c);
    });
    return Array.from(map.entries());
  }, [list]);

  const counts = useMemo(() => {
    const map = new Map();
    applicable.forEach((c) => {
      const key = c.delay_category_code || "OTHER";
      map.set(key, (map.get(key) || 0) + 1);
    });
    return map;
  }, [applicable]);

  return (
    <div>
      {quick.length > 0 && (
        <div className="mb-3">
          <p className="mb-1.5 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground/80">
            <Zap className="h-3 w-3 text-primary" /> Quick access
          </p>
          <div className="flex flex-wrap gap-1.5">
            {quick.map((c) => (
              <button
                key={c.id}
                onClick={() => onSelect(c)}
                className={cn(
                  "rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors",
                  value === c.id
                    ? "border-primary bg-primary/15 text-white"
                    : "border-border/80 bg-white/[0.03] text-white/85 hover:border-primary/50 hover:text-white"
                )}
              >
                {c.description}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search every delay reason…"
          className="h-11 w-full rounded-xl border border-border bg-white/[0.03] pl-10 pr-3 text-sm text-white placeholder:text-muted-foreground/70 focus:border-primary/60 focus:outline-none focus:ring-2 focus:ring-primary/20"
        />
      </div>

      <div className="scroll-thin mt-2.5 flex gap-1.5 overflow-x-auto pb-1">
        <button
          onClick={() => setCat("all")}
          className={cn(
            "shrink-0 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors",
            cat === "all" ? "bg-primary text-white" : "bg-white/5 text-muted-foreground hover:text-white"
          )}
        >
          All ({applicable.length})
        </button>
        {categories
          .filter((c) => c.active !== false && counts.get(c.code))
          .map((c) => (
            <button
              key={c.code}
              onClick={() => setCat(c.code)}
              className={cn(
                "shrink-0 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors",
                cat === c.code ? "bg-primary text-white" : "bg-white/5 text-muted-foreground hover:text-white"
              )}
            >
              {c.name} ({counts.get(c.code)})
            </button>
          ))}
      </div>

      <div className="scroll-thin mt-2 max-h-[300px] space-y-4 overflow-y-auto pr-1">
        {grouped.map(([group, items]) => (
          <div key={group}>
            <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground/70">
              {group}
            </p>
            <div className="space-y-1">
              {items.map((c) => {
                const selected = value === c.id;
                return (
                  <button
                    key={c.id}
                    onClick={() => onSelect(c)}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-all",
                      selected
                        ? "border-primary bg-primary/10 ring-1 ring-primary/50"
                        : "border-border/70 bg-white/[0.02] hover:border-white/25 hover:bg-white/[0.05]"
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-white">{c.description}</p>
                      <p className="truncate text-[11px] text-muted-foreground">
                        {c.code} · {c.department || "Unassigned"}
                        {c.equipment_categories?.length ? ` · ${c.equipment_categories.join(", ")} only` : ""}
                      </p>
                    </div>
                    <TonePill tone={toneByCode.get(c.delay_category_code) || TONE_BY_CATEGORY[c.main_category]}>
                      {c.delay_category_name || c.subcategory || "Other"}
                    </TonePill>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
        {list.length === 0 && (
          <p className="py-8 text-center text-sm text-muted-foreground">No delay reasons match that search.</p>
        )}
      </div>
    </div>
  );
}