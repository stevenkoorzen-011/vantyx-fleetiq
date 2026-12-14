import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { getMachineTimeline } from "@/lib/server-fns";
import { base44 } from "@/api/base44Client";
import { buildSegments } from "@/lib/timeline";
import ShiftTimeline from "./ShiftTimeline";
import TimelineControls from "./TimelineControls";
import ShiftSummary from "./ShiftSummary";
import SegmentDetail from "./SegmentDetail";
import CorrectDelayDialog from "@/components/delays/CorrectDelayDialog";
import CloseDelayDialog from "@/components/delays/CloseDelayDialog";

const addDays = (iso, n) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d) + n * 86400000).toISOString().slice(0, 10);
};

export default function MachineTimeline({ machine, snapshot }) {
  const queryClient = useQueryClient();
  const panelRef = useRef(null);

  const [nav, setNav] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [zoom, setZoom] = useState(1);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [full, setFull] = useState(false);
  const [editing, setEditing] = useState(null);
  const [closing, setClosing] = useState(null);

  useEffect(() => {
    setNav(null);
    setSelectedId(null);
    setZoom(1);
  }, [machine.id]);

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const onFullscreen = () => setFull(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFullscreen);
    return () => document.removeEventListener("fullscreenchange", onFullscreen);
  }, []);

  // Any booking, close, correction or reclassification on this machine redraws the timeline.
  useEffect(() => {
    const unsubscribe = base44.entities.DelayRecord.subscribe((event) => {
      const record = event?.data;
      if (!record || record.equipment_id === machine.id || event.type === "delete") {
        queryClient.invalidateQueries({ queryKey: ["machine-timeline"] });
        queryClient.invalidateQueries({ queryKey: ["machine-history"] });
      }
    });
    return unsubscribe;
  }, [machine.id, queryClient]);

  const { data, isLoading } = useQuery({
    queryKey: ["machine-timeline", machine.id, nav?.date || "auto", nav?.shiftCode || "auto"],
    queryFn: () =>
      getMachineTimeline({
        data: {
          equipmentId: machine.id,
          siteCode: snapshot?.site?.code || undefined,
          date: nav?.date || undefined,
          shiftCode: nav?.shiftCode || undefined,
        },
      }),
    refetchInterval: nav ? false : 30000,
  });

  const fromMs = data ? Date.parse(data.window.from) : 0;
  const toMs = data ? Date.parse(data.window.to) : 0;

  const { main, secondary } = useMemo(
    () =>
      data && toMs > fromMs
        ? buildSegments({ records: data.records || [], sessions: data.sessions || [], fromMs, toMs, nowMs })
        : { main: [], secondary: [] },
    [data, fromMs, toMs, nowMs]
  );

  const cursor = data?.cursor;
  const shifts = data?.shifts || [];
  const shiftIndex = cursor ? shifts.findIndex((s) => s.code === cursor.shiftCode) : -1;

  const goPrev = () => {
    if (!cursor || !shifts.length) return;
    const i = shiftIndex < 0 ? 0 : shiftIndex;
    setSelectedId(null);
    setNav(
      i > 0
        ? { date: cursor.date, shiftCode: shifts[i - 1].code }
        : { date: addDays(cursor.date, -1), shiftCode: shifts[shifts.length - 1].code }
    );
  };

  const goNext = () => {
    if (!cursor || !shifts.length) return;
    const i = shiftIndex < 0 ? 0 : shiftIndex;
    setSelectedId(null);
    setNav(
      i < shifts.length - 1
        ? { date: cursor.date, shiftCode: shifts[i + 1].code }
        : { date: addDays(cursor.date, 1), shiftCode: shifts[0].code }
    );
  };

  const goCurrent = () => {
    setSelectedId(null);
    setNav(null);
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) panelRef.current?.requestFullscreen?.().catch(() => {});
    else document.exitFullscreen?.();
  };

  const selected = (data?.records || []).find((r) => r.id === selectedId) || null;

  return (
    <div
      ref={panelRef}
      className={`panel overflow-hidden ${full ? "scroll-thin overflow-y-auto bg-card p-4" : ""}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 px-3 py-2">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-primary">Shift timeline</p>
          <p className="truncate text-[11px] text-muted-foreground">
            {data ? `${data.shift.name} · ${data.shift.start_time}–${data.shift.end_time}` : "Loading shift"}
            {data?.window.live ? " · live" : data && !data.window.started ? " · not started" : ""}
          </p>
        </div>
        <TimelineControls
          date={cursor?.date}
          shiftCode={cursor?.shiftCode}
          shifts={shifts}
          onDate={(value) => value && setNav({ date: value, shiftCode: cursor?.shiftCode })}
          onShift={(value) => setNav({ date: cursor?.date, shiftCode: value })}
          onPrev={goPrev}
          onNext={goNext}
          onCurrent={goCurrent}
          nextDisabled={!!data?.window.live}
          zoom={zoom}
          onZoomIn={() => setZoom((z) => Math.min(4, +(z + 0.5).toFixed(1)))}
          onZoomOut={() => setZoom((z) => Math.max(1, +(z - 0.5).toFixed(1)))}
          full={full}
          onFullscreen={toggleFullscreen}
        />
      </div>

      <div className="space-y-2.5 px-3 py-3">
        {isLoading && !data ? (
          <p className="flex items-center gap-2 py-8 text-xs text-muted-foreground">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading shift history
          </p>
        ) : !data ? (
          <p className="py-8 text-xs text-muted-foreground">This shift could not be loaded.</p>
        ) : (
          <>
            <ShiftTimeline
              main={main}
              secondary={secondary}
              fromMs={fromMs}
              toMs={toMs}
              timeZone={data.timeZone}
              zoom={zoom}
              selectedId={selectedId}
              onSelect={(record) => setSelectedId((id) => (id === record.id ? null : record.id))}
              live={data.window.live}
            />

            {selected && (
              <SegmentDetail
                record={selected}
                onEdit={(record) => setEditing(record)}
                onClose={(record) => setClosing(record)}
              />
            )}

            <ShiftSummary summary={data.summary} periodMinutes={data.summary?.periodMinutes} />
          </>
        )}
      </div>

      <CorrectDelayDialog
        delay={editing}
        onOpenChange={(open) => !open && setEditing(null)}
        delayCodes={snapshot?.delayCodes || []}
        categories={snapshot?.delayCategories || []}
      />
      <CloseDelayDialog delay={closing} onOpenChange={(open) => !open && setClosing(null)} />
    </div>
  );
}