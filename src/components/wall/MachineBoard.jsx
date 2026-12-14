import { cn } from "@/lib/utils";
import MachineTile, { machineState } from "./MachineTile";

const LEGEND = [
  { label: "Operating", dot: "bg-success" },
  { label: "Available", dot: "bg-info" },
  { label: "Breakdown", dot: "bg-danger" },
  { label: "Operational", dot: "bg-warning" },
  { label: "External", dot: "bg-external" },
  { label: "Procedural", dot: "bg-procedural" },
  { label: "STRATA / Comms", dot: "bg-comms" },
  { label: "No data", dot: "bg-muted-foreground" },
];

/** Every TMM on one board, grouped by fleet, with the reason it is standing. */
export default function MachineBoard({ equipment = [], categories = [], delayByMachine, fleet = "", nowMs }) {
  const groups = categories
    .filter((c) => !fleet || c.code === fleet)
    .map((c) => ({
      ...c,
      machines: equipment
        .filter((m) => m.category_code === c.code)
        .sort((a, b) => a.machine_no.localeCompare(b.machine_no)),
    }))
    .filter((g) => g.machines.length > 0);

  const standing = (machines) =>
    machines.filter((m) => {
      const tone = machineState(m, delayByMachine.get(m.id)).tone;
      return tone !== "success" && tone !== "info" && tone !== "muted";
    }).length;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
        {LEGEND.map((item) => (
          <span key={item.label} className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-muted-foreground">
            <span className={cn("h-1.5 w-1.5 rounded-full", item.dot)} />
            {item.label}
          </span>
        ))}
      </div>

      {groups.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">No machines in this fleet</p>
      ) : (
        groups.map((group) => (
          <section key={group.code}>
            <div className="mb-1.5 flex items-center gap-2">
              <span className="num rounded-md bg-primary/12 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-primary">
                {group.code}
              </span>
              <h3 className="text-xs font-semibold text-white/85">{group.name}</h3>
              <span className="num text-[10px] text-muted-foreground">{group.machines.length} units</span>
              <span className="num text-[10px] text-danger">{standing(group.machines)} standing</span>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 2xl:grid-cols-8">
              {group.machines.map((machine) => (
                <MachineTile
                  key={machine.id}
                  machine={machine}
                  delay={delayByMachine.get(machine.id)}
                  nowMs={nowMs}
                />
              ))}
            </div>
          </section>
        ))
      )}
    </div>
  );
}