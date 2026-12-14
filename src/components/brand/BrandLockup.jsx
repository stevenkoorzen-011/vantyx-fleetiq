import BrandMark from "./BrandMark";
import { cn } from "@/lib/utils";

/** Mark + product wordmark. Collapses to the mark alone when the sidebar is narrow. */
export default function BrandLockup({ collapsed = false, size = 38, showTagline = true, className = "" }) {
  return (
    <div className={cn("flex min-w-0 items-center gap-3", className)}>
      <BrandMark size={size} className="shrink-0" />
      {!collapsed && (
        <div className="min-w-0">
          <p className="truncate font-heading text-[13px] font-semibold uppercase leading-tight tracking-[0.17em] text-white">
            <span className="brand-metal">Vantyx</span> <span className="text-primary">FLEETIQ</span>
          </p>
          {showTagline && (
            <p className="mt-0.5 truncate text-[9px] uppercase tracking-[0.2em] text-muted-foreground/80">
              See what others miss
            </p>
          )}
        </div>
      )}
    </div>
  );
}