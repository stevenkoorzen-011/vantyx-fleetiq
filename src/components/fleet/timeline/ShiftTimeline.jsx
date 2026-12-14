import { useMemo, useState } from "react";
import { LEGEND_ORDER, TIMELINE_STATUS } from "@/lib/timeline";
import { formatMinutes } from "@/lib/shift";
import { cn } from "@/lib/utils";

const clock = (ms, timeZone) =>
  new Date(ms).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone });

function Segment({ seg, fromMs, span, selected, onSelect, onHover, compact }) {
  const meta = TIMELINE_STATUS[seg.status] || TIMELINE_STATUS.unconfirmed;
  const left = ((seg.start - fromMs) / span) * 100;
  const width = ((seg.end - seg.start) / span) * 100;
  const isSelected = selected && seg.record && seg.record.id === selected;

  return (
    <button
      type="button"
      onClick={() => seg.record && onSelect(seg.record)}
      onMouseEnter={() => onHover(seg)}
      onMouseLeave={() => onHover(null)}
      title={`${seg.record ? seg.record.delay_description : seg.label || "No recorded status"} — ${formatMinutes(
        (seg.end - seg.start) / 60000
      )}`}
      style={{ left: `${left}%`, width: `${width}%`, minWidth: compact ? 2 : 3 }}
      className={cn(
        "absolute inset-y-0 rounded-[2px] transition-[filter,box-shadow] duration-150",
        meta.bar,
        seg.record ? "cursor-pointer hover:brightness-125" : "cursor-default",
        isSelected && "z-10 ring-2 ring-inset ring-white/90"
      )}
    />
  );
}

export default function ShiftTimeline({
  main,
  secondary,
  fromMs,
  toMs,
  timeZone,
  zoom = 1,
  selectedId,
  onSelect,
  live,
}) {
  const [hover, setHover] = useState(null);
  const span = Math.max(1, toMs - fromMs);

  const ticks = useMemo(() => {
    const out = [];
    const step = 3600000;
    for (let t = Math.ceil(fromMs / step) * step; t < toMs; t += step) {
      out.push({ ms: t, label: clock(t, timeZone) });
    }
    return out;
  }, [fromMs, toMs, timeZone]);

  const active = hover;

  return (
    <div className="space-y-1.5">
      <div className="scroll-thin overflow-x-auto overflow-y-hidden pb-1">
        <div style={{ width: `${zoom * 100}%`, minWidth: "100%" }}>
          <div className="relative mb-1 h-3.5">
            {ticks.map((t) => (
              <span
                key={t.ms}
                className="num absolute top-0 -translate-x-1/2 text-[9px] text-muted-foreground/80"
                style={{ left: `${((t.ms - fromMs) / span) * 100}%` }}
              >
                {t.label}
              </span>
            ))}
          </div>

          <div className="relative h-11 overflow-hidden rounded-lg border border-border/70 bg-white/[0.02]">
            {main.map((seg) => (
              <Segment
                key={seg.key}
                seg={seg}
                fromMs={fromMs}
                span={span}
                selected={selectedId}
                onSelect={onSelect}
                onHover={setHover}
              />
            ))}
            {ticks.map((t) => (
              <span
                key={`m-${t.ms}`}
                className="pointer-events-none absolute inset-y-0 w-px bg-white/[0.07]"
                style={{ left: `${((t.ms - fromMs) / span) * 100}%` }}
              />
            ))}
            {live && (
              <span
                className="pointer-events-none absolute inset-y-0 w-px bg-white/60"
                style={{ left: "100%" }}
              />
            )}
          </div>

          {secondary.length > 0 && (
            <>
              <p className="mb-1 mt-2 text-[9px] font-semibold uppercase tracking-[0.16em] text-muted-foreground/70">
                Also recorded at the same time
              </p>
              <div className="relative h-2 overflow-hidden rounded-full border border-border/50 bg-white/[0.02]">
                {secondary.map((seg) => (
                  <Segment
                    key={`s-${seg.key}`}
                    seg={seg}
                    fromMs={fromMs}
                    span={span}
                    selected={selectedId}
                    onSelect={onSelect}
                    onHover={setHover}
                    compact
                  />
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      <div className="flex min-h-[18px] items-center gap-2 text-[11px]">
        {active ? (
          <>
            <span className={cn("h-2 w-2 shrink-0 rounded-full", (TIMELINE_STATUS[active.status] || {}).dot)} />
            <span className="num shrink-0 text-muted-foreground">
              {clock(active.start, timeZone)}–{clock(active.end, timeZone)}
            </span>
            <span className="min-w-0 truncate text-white">
              {active.record ? active.record.delay_description : active.label || "No recorded status"}
            </span>
            <span className="num ml-auto shrink-0 font-semibold text-white/80">
              {formatMinutes((active.end - active.start) / 60000)}
            </span>
          </>
        ) : (
          <span className="text-muted-foreground/70">Hover a block to read it, click to open the booking.</span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border/50 pt-1.5">
        {LEGEND_ORDER.map((key) => {
          const meta = TIMELINE_STATUS[key];
          return (
            <span key={key} className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
              <span className={cn("h-1.5 w-3 rounded-full", meta.dot)} />
              {meta.label}
            </span>
          );
        })}
      </div>
    </div>
  );
}