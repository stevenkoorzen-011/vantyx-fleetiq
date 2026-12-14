import { useState } from "react";
import { CheckCircle2, History, PencilLine } from "lucide-react";
import { dateTimeLabel, minutesSince } from "@/lib/use-fleet";
import { formatMinutes } from "@/lib/shift";
import { statusOfRecord, TIMELINE_STATUS } from "@/lib/timeline";
import { cn } from "@/lib/utils";

const STATUS_LABEL = { open: "Open", in_progress: "In progress", closed: "Closed" };

function Row({ label, children }) {
  return (
    <div className="min-w-0">
      <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">{label}</p>
      <div className="mt-0.5 truncate text-xs text-white">{children}</div>
    </div>
  );
}

function Flag({ label, on }) {
  return (
    <span
      className={cn(
        "rounded-md px-1.5 py-0.5 text-[10px] font-semibold ring-1",
        on ? "bg-danger/12 text-danger ring-danger/30" : "bg-white/[0.03] text-muted-foreground ring-border"
      )}
    >
      {label}: {on ? "Yes" : "No"}
    </span>
  );
}

export default function SegmentDetail({ record, onEdit, onClose }) {
  const [trail, setTrail] = useState(false);
  if (!record) return null;

  const meta = TIMELINE_STATUS[statusOfRecord(record)] || TIMELINE_STATUS.delay;
  const open = record.status !== "closed";
  const minutes = open ? minutesSince(record.start_time) : record.duration_minutes || 0;

  return (
    <div className="animate-fade-rise rounded-xl border border-border/80 bg-white/[0.02] p-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className={cn("h-2 w-2 rounded-full", meta.dot)} />
            <p className="truncate text-sm font-semibold text-white">{record.delay_description}</p>
          </div>
          <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
            {record.machine_no} · {record.delay_category_name || record.subcategory || "Unclassified"}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {open ? (
            <button
              type="button"
              onClick={() => onClose(record)}
              className="inline-flex items-center gap-1 rounded-lg border border-success/40 bg-success/10 px-2 py-1 text-[11px] font-semibold text-success hover:bg-success/20"
            >
              <CheckCircle2 className="h-3.5 w-3.5" /> Close delay
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => onEdit(record)}
            className="inline-flex items-center gap-1 rounded-lg border border-primary/40 bg-primary/10 px-2 py-1 text-[11px] font-semibold text-primary hover:bg-primary/20"
          >
            <PencilLine className="h-3.5 w-3.5" /> Edit / reclassify
          </button>
          <button
            type="button"
            onClick={() => setTrail((v) => !v)}
            className="inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-[11px] font-semibold text-muted-foreground hover:text-white"
          >
            <History className="h-3.5 w-3.5" /> History
          </button>
        </div>
      </div>

      <div className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3 lg:grid-cols-4">
        <Row label="Start">{dateTimeLabel(record.start_time)}</Row>
        <Row label="End">{record.end_time ? dateTimeLabel(record.end_time) : <span className="text-warning">Active</span>}</Row>
        <Row label="Duration">
          <span className="num font-semibold">{formatMinutes(minutes)}</span>
          {open && <span className="ml-1 text-[10px] text-warning">running</span>}
        </Row>
        <Row label="Status">
          <span
            className={cn(
              "rounded-md px-1.5 py-0.5 text-[10px] font-semibold ring-1",
              open ? "bg-warning/12 text-warning ring-warning/30" : "bg-success/12 text-success ring-success/30"
            )}
          >
            {STATUS_LABEL[record.status] || record.status}
          </span>
        </Row>
        <Row label="Booked by">{record.booked_by_name || "—"}</Row>
        <Row label="Closed by">{record.closed_by_name || "—"}</Row>
        <Row label="Code">{record.delay_code || "—"}</Row>
        <Row label="Department">{record.department || "—"}</Row>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <Flag label="Availability impact" on={!!record.availability_impact} />
        <Flag label="Utilisation impact" on={!!record.utilisation_impact} />
        {record.external_flag && <Flag label="External influence" on />}
        {record.reclassified && <Flag label="Reclassified" on />}
        {record.correction_count > 0 && <Flag label="Corrections" on />}
      </div>

      {record.comments && (
        <p className="mt-2 rounded-lg border border-border/60 bg-white/[0.02] px-2.5 py-1.5 text-[11px] leading-relaxed text-muted-foreground">
          {record.comments}
        </p>
      )}

      {trail && (
        <ul className="mt-2 space-y-1 border-t border-border/50 pt-2 text-[11px] text-muted-foreground">
          <li>
            <span className="text-white">Booked</span> {dateTimeLabel(record.start_time)}
            {record.booked_by_name ? ` by ${record.booked_by_name}` : ""}
          </li>
          {record.reclassified && (
            <li>
              <span className="text-white">Reclassified</span> from {record.original_delay_description || record.original_delay_code}
              {record.original_delay_category_name ? ` (${record.original_delay_category_name})` : ""}
              {record.reclassified_at ? ` on ${dateTimeLabel(record.reclassified_at)}` : ""}
              {record.reclassified_by_name ? ` by ${record.reclassified_by_name}` : ""}
            </li>
          )}
          {record.correction_count > 0 && (
            <li>
              <span className="text-white">Corrected</span> {record.correction_count} time
              {record.correction_count === 1 ? "" : "s"} — times and classification adjusted, original booking kept
            </li>
          )}
          <li>
            <span className="text-white">{open ? "Still open" : "Closed"}</span>
            {!open && record.end_time ? ` ${dateTimeLabel(record.end_time)}` : ""}
            {record.closed_by_name ? ` by ${record.closed_by_name}` : ""}
          </li>
          <li className="text-muted-foreground/70">
            Every booking, correction and reclassification is written to the audit log.
          </li>
        </ul>
      )}
    </div>
  );
}