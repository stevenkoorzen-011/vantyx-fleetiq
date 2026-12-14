import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const TONE_COLORS = {
  success: "hsl(var(--success))",
  primary: "hsl(var(--primary))",
  warning: "hsl(var(--warning))",
  danger: "hsl(var(--danger))",
  external: "hsl(var(--external))",
};

function ChartTooltip({ active, payload, suffix }) {
  if (!active || !payload?.length) return null;
  const p = payload[0];
  return (
    <div className="rounded-lg border border-border bg-popover px-3 py-2 shadow-xl">
      <p className="text-xs font-medium text-white">{p.payload.name}</p>
      <p className="num text-sm font-semibold text-primary">
        {p.value}
        {suffix}
      </p>
    </div>
  );
}

export default function BarByTypeChart({ data, suffix = "%", tone = "primary", height = 210 }) {
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: -18 }} barCategoryGap="26%">
          <CartesianGrid stroke="hsl(var(--border))" strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="name"
            tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            interval={0}
          />
          <YAxis tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} axisLine={false} tickLine={false} />
          <Tooltip content={<ChartTooltip suffix={suffix} />} cursor={{ fill: "hsl(210 40% 96% / 0.04)" }} />
          <Bar dataKey="value" radius={[6, 6, 2, 2]}>
            {data.map((entry, i) => (
              <Cell key={i} fill={entry.color || TONE_COLORS[tone]} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}