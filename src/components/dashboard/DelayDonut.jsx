import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";

export default function DelayDonut({ data, height = 210, centerLabel, centerValue }) {
  const total = data.reduce((sum, d) => sum + (d.value || 0), 0);

  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
      <div className="relative mx-auto w-full max-w-[210px]" style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              nameKey="name"
              innerRadius="66%"
              outerRadius="94%"
              paddingAngle={2}
              stroke="none"
            >
              {data.map((entry, i) => (
                <Cell key={i} fill={entry.color} />
              ))}
            </Pie>
            <Tooltip
              contentStyle={{
                background: "hsl(var(--popover))",
                border: "1px solid hsl(var(--border))",
                borderRadius: 10,
                fontSize: 12,
              }}
              itemStyle={{ color: "#fff" }}
              formatter={(v, n) => [`${v} h`, n]}
            />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 grid place-items-center">
          <div className="text-center">
            <p className="num font-heading text-2xl font-semibold text-white">{centerValue ?? total}</p>
            <p className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground">{centerLabel || "Hours"}</p>
          </div>
        </div>
      </div>
      <ul className="flex-1 space-y-2">
        {data.map((d) => (
          <li key={d.name} className="flex items-center gap-2 text-xs">
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: d.color }} />
            <span className="flex-1 truncate text-muted-foreground">{d.name}</span>
            <span className="num font-semibold text-white">{d.value}h</span>
            <span className="num w-9 text-right text-muted-foreground">
              {total ? Math.round((d.value / total) * 100) : 0}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}