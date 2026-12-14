import { cn } from "@/lib/utils";

const PRESETS = [
  { id: "shift", label: "Current shift" },
  { id: "prev_shift", label: "Previous shift" },
  { id: "today", label: "Today" },
  { id: "yesterday", label: "Yesterday" },
  { id: "7d", label: "7 days" },
  { id: "30d", label: "30 days" },
  { id: "custom", label: "Custom" },
];

export default function PeriodFilter({ value, onChange }) {
  const set = (patch) => onChange({ ...value, ...patch });

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex flex-wrap gap-1 rounded-xl border border-border/70 bg-white/[0.02] p-1">
        {PRESETS.map((p) => (
          <button
            key={p.id}
            onClick={() => set({ preset: p.id })}
            className={cn(
              "rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors",
              value.preset === p.id
                ? "bg-primary text-white shadow-[0_2px_10px_-2px] shadow-primary/60"
                : "text-muted-foreground hover:bg-white/5 hover:text-white"
            )}
          >
            {p.label}
          </button>
        ))}
      </div>
      {value.preset === "custom" && (
        <div className="flex items-center gap-2">
          <input
            type="date"
            value={value.from || ""}
            onChange={(e) => set({ from: e.target.value })}
            className="h-9 rounded-lg border border-border/80 bg-white/[0.03] px-2 text-xs text-white focus:border-primary/60 focus:outline-none"
          />
          <span className="text-xs text-muted-foreground">to</span>
          <input
            type="date"
            value={value.to || ""}
            onChange={(e) => set({ to: e.target.value })}
            className="h-9 rounded-lg border border-border/80 bg-white/[0.03] px-2 text-xs text-white focus:border-primary/60 focus:outline-none"
          />
        </div>
      )}
    </div>
  );
}