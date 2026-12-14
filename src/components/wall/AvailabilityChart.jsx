import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const FILL = {
  success: "hsl(var(--success))",
  warning: "hsl(var(--warning))",
  danger: "hsl(var(--danger))",
  muted: "hsl(var(--muted-foreground))",
};

/** Availability per fleet: this shift, the shift before it, and the configured target. */
export default function AvailabilityChart({ rows = [] }) {
  return (
    <div className="h-[240px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={rows} margin={{ top: 6, right: 8, bottom: 0, left: -20 }}>
          <CartesianGrid stroke="hsl(var(--border))" strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="code"
            tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            domain={[0, 100]}
            unit="%"
            tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            contentStyle={{
              background: "hsl(var(--card))",
              border: "1px solid hsl(var(--border))",
              borderRadius: 12,
              fontSize: 12,
              color: "#fff",
            }}
            labelStyle={{ color: "#fff", fontWeight: 600 }}
            formatter={(value) => `${value}%`}
          />
          <Legend wrapperStyle={{ fontSize: 11, color: "hsl(var(--muted-foreground))" }} />
          <Bar
            dataKey="previous"
            name="Previous shift"
            fill="hsl(var(--muted-foreground))"
            fillOpacity={0.25}
            radius={[4, 4, 0, 0]}
            barSize={16}
          />
          <Bar dataKey="current" name="Current shift" radius={[4, 4, 0, 0]} barSize={16}>
            {rows.map((row) => (
              <Cell key={row.code} fill={FILL[row.tone] || FILL.muted} />
            ))}
          </Bar>
          <Line
            type="monotone"
            dataKey="target"
            name="Target"
            stroke="hsl(var(--foreground))"
            strokeDasharray="5 4"
            strokeWidth={1.5}
            dot={{ r: 2, fill: "hsl(var(--foreground))" }}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}