import { cn } from "@/lib/utils";

const BAR = {
  danger: "bg-danger",
  warning: "bg-warning",
  primary: "bg-primary",
  external: "bg-external",
  success: "bg-success",
  muted: "bg-muted-foreground",
};

/** Hours lost per delay category — mechanical and non-mechanical alike. */
export default function CategoryDowntime({ data = [] }) {
  const max = Math.max(1, ...data.map((d) => d.hours || 0));

  return (
    <div className="grid gap-x-8 gap-y-2.5 sm:grid-cols-2">
      {data.map((d) => (
        <div key={d.code} className="flex items-center gap-3">
          <span className="w-32 shrink-0 truncate text-xs text-white/85" title={d.name}>
            {d.name}
          </span>
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/5">
            <div
              className={cn("h-full rounded-full", BAR[d.tone] || BAR.muted)}
              style={{ width: `${Math.max(2, (d.hours / max) * 100)}%` }}
            />
          </div>
          <span className="num w-14 shrink-0 text-right text-xs font-semibold text-white">{d.hours}h</span>
        </div>
      ))}
    </div>
  );
}