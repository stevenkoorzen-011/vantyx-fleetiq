export default function TopReasonsList({ data }) {
  const max = Math.max(...data.map((d) => d.hours), 1);

  return (
    <ul className="space-y-3">
      {data.map((item, i) => (
        <li key={`${item.reason}-${i}`}>
          <div className="flex items-baseline justify-between gap-3">
            <div className="flex min-w-0 items-baseline gap-2">
              <span className="num w-4 shrink-0 text-[11px] text-muted-foreground/70">{i + 1}</span>
              <span className="truncate text-xs font-medium text-white">{item.reason}</span>
            </div>
            <span className="num shrink-0 text-xs font-semibold text-white">{item.hours}h</span>
          </div>
          <div className="mt-1.5 flex items-center gap-2 pl-6">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
              <div
                className="h-full rounded-full transition-[width] duration-700"
                style={{ width: `${(item.hours / max) * 100}%`, background: item.color }}
              />
            </div>
            <span className="w-16 shrink-0 truncate text-[10px] uppercase tracking-wider text-muted-foreground/80">
              {item.category}
            </span>
          </div>
        </li>
      ))}
    </ul>
  );
}