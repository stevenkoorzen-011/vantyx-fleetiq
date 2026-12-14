import { cn } from "@/lib/utils";

const STATUS = {
  operating: { label: "Operating", dot: "bg-success", cls: "text-success bg-success/12 ring-success/30" },
  available: { label: "Available", dot: "bg-info", cls: "text-info bg-info/12 ring-info/30" },
  breakdown: { label: "Breakdown", dot: "bg-danger", cls: "text-danger bg-danger/12 ring-danger/30" },
  delay: { label: "Delay", dot: "bg-warning", cls: "text-warning bg-warning/12 ring-warning/30" },
  external: { label: "External", dot: "bg-external", cls: "text-external bg-external/12 ring-external/30" },
  inactive: { label: "Inactive", dot: "bg-muted-foreground", cls: "text-muted-foreground bg-white/5 ring-white/10" },
  open: { label: "Open", dot: "bg-danger", cls: "text-danger bg-danger/12 ring-danger/30" },
  in_progress: { label: "In progress", dot: "bg-warning", cls: "text-warning bg-warning/12 ring-warning/30" },
  closed: { label: "Closed", dot: "bg-success", cls: "text-success bg-success/12 ring-success/30" },
};

export const statusMeta = (status) => STATUS[status] || STATUS.inactive;

export default function StatusPill({ status, label, className = "" }) {
  const meta = statusMeta(status);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ring-1",
        meta.cls,
        className
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", meta.dot)} />
      {label || meta.label}
    </span>
  );
}

export function TonePill({ tone, children }) {
  const map = {
    danger: "text-danger bg-danger/12 ring-danger/30",
    warning: "text-warning bg-warning/12 ring-warning/30",
    primary: "text-primary bg-primary/12 ring-primary/30",
    external: "text-external bg-external/12 ring-external/30",
    success: "text-success bg-success/12 ring-success/30",
    muted: "text-muted-foreground bg-white/5 ring-white/10",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ring-1",
        map[tone] || map.muted
      )}
    >
      {children}
    </span>
  );
}