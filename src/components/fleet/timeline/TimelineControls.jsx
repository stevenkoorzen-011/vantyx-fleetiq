import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  RotateCcw,
} from "lucide-react";
import { cn } from "@/lib/utils";

const btn =
  "inline-flex h-7 items-center justify-center gap-1 rounded-lg border border-border/80 px-2 text-[11px] font-medium text-muted-foreground transition-colors hover:border-primary/50 hover:text-white disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-border/80 disabled:hover:text-muted-foreground";

export default function TimelineControls({
  date,
  shiftCode,
  shifts = [],
  onDate,
  onShift,
  onPrev,
  onNext,
  onCurrent,
  nextDisabled,
  zoom,
  onZoomIn,
  onZoomOut,
  full,
  onFullscreen,
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <button type="button" className={btn} onClick={onPrev} title="Previous shift">
        <ChevronLeft className="h-3.5 w-3.5" /> Prev
      </button>
      <button type="button" className={btn} onClick={onCurrent} title="Jump to the current shift">
        <RotateCcw className="h-3.5 w-3.5" /> Current
      </button>
      <button
        type="button"
        className={btn}
        onClick={onNext}
        disabled={nextDisabled}
        title="Next shift"
      >
        Next <ChevronRight className="h-3.5 w-3.5" />
      </button>

      <span className="mx-1 h-5 w-px bg-border/70" />

      <label className={cn(btn, "cursor-pointer pl-1.5")} title="Pick a date">
        <CalendarDays className="h-3.5 w-3.5" />
        <input
          type="date"
          value={date || ""}
          onChange={(e) => onDate(e.target.value)}
          className="num h-6 bg-transparent text-[11px] text-white outline-none [color-scheme:dark]"
        />
      </label>

      <select
        value={shiftCode || ""}
        onChange={(e) => onShift(e.target.value)}
        className="h-7 rounded-lg border border-border/80 bg-white/[0.03] px-2 text-[11px] text-white outline-none"
        title="Shift"
      >
        {shifts.map((s) => (
          <option key={s.code} value={s.code} className="bg-card">
            {s.name} · {s.start_time}–{s.end_time}
          </option>
        ))}
      </select>

      <span className="mx-1 h-5 w-px bg-border/70" />

      <button type="button" className={btn} onClick={onZoomOut} disabled={zoom <= 1} title="Zoom out">
        <Minus className="h-3.5 w-3.5" />
      </button>
      <span className="num w-9 text-center text-[11px] text-muted-foreground">{zoom.toFixed(1)}×</span>
      <button type="button" className={btn} onClick={onZoomIn} disabled={zoom >= 4} title="Zoom in">
        <Plus className="h-3.5 w-3.5" />
      </button>

      <button type="button" className={btn} onClick={onFullscreen} title="Full screen timeline">
        {full ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
      </button>
    </div>
  );
}