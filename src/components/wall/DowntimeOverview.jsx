import { cn } from "@/lib/utils";
import { hhmm } from "./MachineTile";

/**
 * Active downtime split by what actually caused it, longest standing first.
 * Each delay belongs to exactly one bucket: the first test that passes wins.
 */
const BUCKETS = [
  { key: "strata", label: "STRATA", dot: "bg-comms", test: (d) => d.delay_category_code === "STRATA" },
  { key: "comms", label: "Communication", dot: "bg-comms", test: (d) => d.delay_category_code === "COMMS" },
  { key: "elec", label: "Electrical", dot: "bg-danger", test: (d) => d.delay_category_code === "ELEC" },
  {
    key: "plant",
    label: "Plant / external",
    dot: "bg-external",
    test: (d) => d.main_category === "external_influence" || d.delay_category_code === "PLANT",
  },
  {
    key: "mech",
    label: "Mechanical",
    dot: "bg-danger",
    test: (d) => d.main_category === "availability_loss" && d.delay_category_code !== "START",
  },
  { key: "ops", label: "Operational", dot: "bg-warning", test: () => true },
];

export default function DowntimeOverview({ delays = [], nowMs }) {
  const minutes = (d) => Math.max(0, Math.round((nowMs - Date.parse(d.start_time)) / 60000));

  const grouped = new Map(BUCKETS.map((bucket) => [bucket.key, []]));
  delays.forEach((delay) => {
    const bucket = BUCKETS.find((candidate) => candidate.test(delay));
    if (bucket) grouped.get(bucket.key).push(delay);
  });

  const buckets = BUCKETS.map((bucket) => {
    const items = grouped.get(bucket.key);
    return { ...bucket, count: items.length, total: items.reduce((sum, d) => sum + minutes(d), 0) };
  });

  const longest = [...delays].sort((a, b) => Date.parse(a.start_time) - Date.parse(b.start_time)).slice(0, 5);

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        {buckets.map((b) => (
          <div key={b.key} className="rounded-xl border border-border/70 bg-white/[0.02] px-3 py-2">
            <div className="flex items-center gap-1.5">
              <span className={cn("h-1.5 w-1.5 rounded-full", b.dot)} />
              <p className="truncate text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                {b.label}
              </p>
            </div>
            <div className="mt-0.5 flex items-baseline gap-2">
              <span className="num font-heading text-xl font-semibold text-white">{b.count}</span>
              <span className="num text-[10px] text-muted-foreground">{b.total ? hhmm(b.total) : "—"}</span>
            </div>
          </div>
        ))}
      </div>

      <div className="border-t border-border/60 pt-2">
        <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
          Longest standing
        </p>
        {longest.length === 0 ? (
          <p className="py-2 text-xs text-muted-foreground">No active delays</p>
        ) : (
          <ul className="space-y-1">
            {longest.map((d) => (
              <li key={d.id} className="flex items-center gap-2 text-xs">
                <span className="num w-16 shrink-0 font-heading font-semibold text-white">{d.machine_no}</span>
                <span className="min-w-0 flex-1 truncate text-white/70">{d.delay_description}</span>
                <span className="num shrink-0 font-semibold text-warning">{hhmm(minutes(d))}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}