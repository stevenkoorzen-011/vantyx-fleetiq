import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { getVideoWall } from "@/lib/server-fns";
import { useActiveSite } from "@/lib/use-fleet";
import { base44 } from "@/api/base44Client";
import Panel from "@/components/dashboard/Panel";
import WallHeader from "@/components/wall/WallHeader";
import WallKpis from "@/components/wall/WallKpis";
import FleetAvailabilityCards, { targetState } from "@/components/wall/FleetAvailabilityCards";
import AvailabilityChart from "@/components/wall/AvailabilityChart";
import DowntimeOverview from "@/components/wall/DowntimeOverview";
import MachineBoard from "@/components/wall/MachineBoard";
import VantyxLogo from "@/components/brand/VantyxLogo";

export const Route = createFileRoute("/_authed/wall")({
  ssr: false,
  head: () => ({ meta: [{ title: "Video Wall — Vantyx FLEETIQ" }] }),
  component: VideoWall,
});

const byCode = (list) => Object.fromEntries((list || []).map((item) => [item.name, item.value]));

/** The open delay that governs a machine's colour: breakdown first, then external, then the rest. */
const RANK = { availability_loss: 0, external_influence: 1 };

function VideoWall() {
  const [siteCode, setSiteCode] = useActiveSite();
  const [shiftCode, setShiftCode] = useState("");
  const [fleet, setFleet] = useState("");
  const [refreshSec, setRefreshSec] = useState(30);
  const [autoCycle, setAutoCycle] = useState(false);
  const [full, setFull] = useState(false);
  const [now, setNow] = useState(null);
  const queryClient = useQueryClient();

  const { data, isLoading, isError, dataUpdatedAt } = useQuery({
    queryKey: ["video-wall", siteCode, shiftCode],
    queryFn: () => getVideoWall({ data: { siteCode: siteCode || undefined, shiftCode: shiftCode || undefined } }),
    refetchInterval: refreshSec * 1000,
  });

  // A booking or a close made anywhere in the app repaints the wall immediately.
  useEffect(() => {
    const unsubscribe = base44.entities.DelayRecord.subscribe(() => {
      queryClient.invalidateQueries({ queryKey: ["video-wall"] });
    });
    return unsubscribe;
  }, [queryClient]);

  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const onChange = () => setFull(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const categories = useMemo(() => data?.categories || [], [data?.categories]);

  const fleetOptions = useMemo(() => ["", ...categories.map((c) => c.code)], [categories]);

  useEffect(() => {
    if (!autoCycle || fleetOptions.length < 2) return undefined;
    const id = setInterval(() => {
      setFleet((current) => {
        const index = fleetOptions.indexOf(current);
        return fleetOptions[(index + 1) % fleetOptions.length];
      });
    }, 15000);
    return () => clearInterval(id);
  }, [autoCycle, fleetOptions]);

  const equipment = data?.equipment || [];
  const nowMs = now || (data ? Date.parse(data.serverTime) : Date.now());

  const delayByMachine = useMemo(() => {
    const map = new Map();
    (data?.openDelays || []).forEach((delay) => {
      const current = map.get(delay.equipment_id);
      if (!current) {
        map.set(delay.equipment_id, delay);
        return;
      }
      const rank = RANK[delay.main_category] ?? 2;
      const currentRank = RANK[current.main_category] ?? 2;
      if (rank < currentRank || (rank === currentRank && Date.parse(delay.start_time) < Date.parse(current.start_time))) {
        map.set(delay.equipment_id, delay);
      }
    });
    return map;
  }, [data?.openDelays]);

  const currentAvail = byCode(data?.current?.kpis?.availabilityByType);
  const previousAvail = byCode(data?.previous?.kpis?.availabilityByType);

  const fleets = categories.map((category) => {
    const machines = equipment.filter((m) => m.category_code === category.code && m.lifecycle_status !== "inactive");
    const operating = machines.filter((m) => m.live_status === "operating").length;
    const available = machines.filter((m) => m.live_status === "available").length;
    const unavailable = machines.filter((m) => m.live_status === "breakdown").length;
    const availability = currentAvail[category.code] ?? null;
    const target = category.availability_target ?? 85;
    const floor = category.availability_floor ?? Math.max(0, target - 5);
    return {
      code: category.code,
      name: category.name,
      total: machines.length,
      operating,
      available,
      unavailable,
      availability,
      target,
      floor,
      state: targetState(availability, target, floor),
    };
  });

  const chartRows = fleets
    .filter((f) => f.total > 0)
    .map((f) => ({
      code: f.code,
      name: f.name,
      current: f.availability ?? 0,
      previous: previousAvail[f.code] ?? 0,
      target: f.target,
      tone: f.state === "on" ? "success" : f.state === "below" ? "warning" : f.state === "critical" ? "danger" : "muted",
    }));

  const lastUpdated = data ? new Date(data.serverTime).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : "—";

  const activeMachines = equipment.filter((m) => m.lifecycle_status !== "inactive");
  const boardMachines = fleet ? activeMachines.filter((m) => m.category_code === fleet) : activeMachines;
  const boardOperating = boardMachines.filter((m) => m.live_status === "operating").length;

  // The wall is a live surface: flag it when the last successful refresh is older
  // than two cycles, or when the most recent attempt failed.
  const stale = !!data && (isError || (!!now && now - dataUpdatedAt > refreshSec * 2000));

  if (!data) {
    return (
      <div className="grid min-h-screen place-items-center bg-background">
        <div className="flex flex-col items-center gap-5">
          <VantyxLogo width={300} />
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {isLoading ? "Loading video wall" : "The video wall could not load. Check your access and try again."}
          </p>
        </div>
      </div>
    );
  }

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
    else document.exitFullscreen?.();
  };

  return (
    <div className="min-h-screen space-y-3 bg-background px-4 py-4 lg:px-6">
      <WallHeader
        siteName={data.site?.name}
        sites={data.sites || []}
        siteCode={siteCode || data.site?.code || ""}
        onSite={setSiteCode}
        shifts={data.shifts || []}
        shiftCode={shiftCode}
        onShift={setShiftCode}
        fleets={categories}
        fleet={fleet}
        onFleet={setFleet}
        refreshSec={refreshSec}
        onRefresh={setRefreshSec}
        autoCycle={autoCycle}
        onAutoCycle={setAutoCycle}
        lastUpdated={lastUpdated}
        stale={stale}
        full={full}
        onFullscreen={toggleFullscreen}
      />

      <WallKpis
        kpis={data.current?.kpis?.kpis}
        calculation={data.current?.kpis?.calculation}
        shiftLabel={`${data.shift?.name || "Shift"} ${data.shift?.start_time || ""}–${data.shift?.end_time || ""}`}
      />

      <FleetAvailabilityCards fleets={fleets} />

      <Panel
        title="Live TMM status board"
        subtitle={`${boardMachines.length} machines · ${boardOperating} operating · ${boardMachines.length - boardOperating} standing · ${
          fleet ? categories.find((c) => c.code === fleet)?.name : "all fleets"
        }`}
        bodyClassName="px-4 py-3"
      >
        <MachineBoard
          equipment={equipment}
          categories={categories}
          delayByMachine={delayByMachine}
          fleet={fleet}
          nowMs={nowMs}
        />
      </Panel>

      <div className="grid gap-3 xl:grid-cols-5">
        <Panel
          className="xl:col-span-3"
          title="Fleet availability vs target"
          subtitle="This shift against the shift before it, with each fleet's configured target"
        >
          <AvailabilityChart rows={chartRows} />
        </Panel>
        <Panel
          className="xl:col-span-2"
          title="Active downtime"
          subtitle={`${data.openDelays?.length || 0} machines standing right now`}
        >
          <DowntimeOverview delays={data.openDelays || []} nowMs={nowMs} />
        </Panel>
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3 text-[10px] uppercase tracking-[0.18em] text-muted-foreground/70">
        <span>Vantyx FLEETIQ · Mining Fleet Intelligence &amp; Performance Management</span>
        <span>Powered by Vantyx Systems</span>
      </footer>
    </div>
  );
}