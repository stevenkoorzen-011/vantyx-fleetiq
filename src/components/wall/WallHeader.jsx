import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Maximize2, Minimize2, Repeat, X } from "lucide-react";
import VantyxLogo from "@/components/brand/VantyxLogo";
import { cn } from "@/lib/utils";

const SELECT = "h-9 rounded-lg border border-border/80 bg-white/[0.04] px-2 text-xs text-white outline-none focus:border-primary/60";

function Control({ label, children }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[9px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}

export default function WallHeader({
  siteName,
  sites = [],
  siteCode,
  onSite,
  shifts = [],
  shiftCode,
  onShift,
  fleets = [],
  fleet,
  onFleet,
  refreshSec,
  onRefresh,
  autoCycle,
  onAutoCycle,
  lastUpdated,
  stale,
  full,
  onFullscreen,
}) {
  const [now, setNow] = useState(null);

  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <div className="mb-2 flex items-center gap-3">
          <VantyxLogo width={112} plate={false} className="mix-blend-lighten" />
          <span className="h-9 w-px shrink-0 bg-border" aria-hidden="true" />
          <span className="text-[10px] font-semibold uppercase leading-relaxed tracking-[0.26em] text-muted-foreground">
            <span className="block text-primary">FLEETIQ</span>
            <span className="block">Video Wall</span>
          </span>
        </div>
        <h1 className="mt-1 truncate font-heading text-3xl font-semibold text-white lg:text-4xl">
          {siteName || "Fleet overview"}
        </h1>
        <p className="num mt-1 text-sm text-muted-foreground">
          {now
            ? `${now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" })} · ${now.toLocaleDateString(
                "en-GB",
                { weekday: "long", day: "2-digit", month: "long", year: "numeric" }
              )}`
            : "—"}
          <span className="ml-3 text-xs">Updated {lastUpdated}</span>
          {stale ? (
            <span className="ml-2 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-danger ring-1 ring-danger/40">
              Stale — refresh failed
            </span>
          ) : null}
        </p>
      </div>

      <div className="flex flex-wrap items-end gap-2">
        <Control label="Site">
          <select className={SELECT} value={siteCode || ""} onChange={(e) => onSite(e.target.value)}>
            {sites.map((s) => (
              <option key={s.code} value={s.code} className="bg-card">
                {s.name}
              </option>
            ))}
          </select>
        </Control>

        <Control label="Shift">
          <select className={SELECT} value={shiftCode || ""} onChange={(e) => onShift(e.target.value)}>
            <option value="" className="bg-card">
              Current shift
            </option>
            {shifts.map((s) => (
              <option key={s.id || s.code} value={s.code} className="bg-card">
                {s.name}
              </option>
            ))}
          </select>
        </Control>

        <Control label="Fleet">
          <select className={SELECT} value={fleet} onChange={(e) => onFleet(e.target.value)}>
            <option value="" className="bg-card">
              All fleets
            </option>
            {fleets.map((f) => (
              <option key={f.code} value={f.code} className="bg-card">
                {f.name}
              </option>
            ))}
          </select>
        </Control>

        <Control label="Refresh">
          <select className={SELECT} value={refreshSec} onChange={(e) => onRefresh(Number(e.target.value))}>
            <option value={15} className="bg-card">
              15 s
            </option>
            <option value={30} className="bg-card">
              30 s
            </option>
            <option value={60} className="bg-card">
              60 s
            </option>
          </select>
        </Control>

        <button
          onClick={() => onAutoCycle(!autoCycle)}
          className={cn(
            "flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors",
            autoCycle
              ? "border-primary/50 bg-primary/15 text-primary"
              : "border-border/80 bg-white/[0.04] text-muted-foreground hover:text-white"
          )}
          title="Cycle the fleet filter every 15 seconds"
        >
          <Repeat className="h-3.5 w-3.5" /> Cycle {autoCycle ? "on" : "off"}
        </button>

        <button
          onClick={onFullscreen}
          className="flex h-9 items-center gap-1.5 rounded-lg border border-border/80 bg-white/[0.04] px-3 text-xs font-medium text-muted-foreground hover:text-white"
        >
          {full ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />} Fullscreen
        </button>

        <Link
          to="/"
          className="grid h-9 w-9 place-items-center rounded-lg border border-border/80 bg-white/[0.04] text-muted-foreground hover:text-white"
          title="Exit video wall"
        >
          <X className="h-4 w-4" />
        </Link>
      </div>
    </header>
  );
}