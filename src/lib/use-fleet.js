import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getAnalytics, getSnapshot } from "@/lib/server-fns";

const SITE_KEY = "fleetcommand.site";
let listeners = new Set();
let cached = null;

export function getActiveSite() {
  if (cached !== null) return cached;
  cached = typeof window === "undefined" ? "" : window.localStorage.getItem(SITE_KEY) || "";
  return cached;
}

export function setActiveSite(code) {
  cached = code;
  if (typeof window !== "undefined") window.localStorage.setItem(SITE_KEY, code);
  listeners.forEach((fn) => fn(code));
}

export function useActiveSite() {
  const [code, setCode] = useState(getActiveSite);
  useEffect(() => {
    listeners.add(setCode);
    return () => listeners.delete(setCode);
  }, []);
  return [code, setActiveSite];
}

export function useSnapshot() {
  const [siteCode] = useActiveSite();
  const query = useQuery({
    queryKey: ["fleet-snapshot", siteCode],
    queryFn: () => getSnapshot({ data: { siteCode: siteCode || undefined } }),
    staleTime: 10000,
  });
  return { ...query, data: query.data };
}

export function useAnalytics(period, filters = {}) {
  const [siteCode] = useActiveSite();
  const key = period?.preset === "custom" ? `${period.from}:${period.to}` : period?.preset;
  const fkey = `${filters.equipmentId || ""}|${filters.equipmentCategory || ""}|${filters.shiftCode || ""}`;
  const query = useQuery({
    queryKey: ["fleet-analytics", siteCode, key, fkey],
    queryFn: () =>
      getAnalytics({
        data: {
          siteCode: siteCode || undefined,
          preset: period?.preset,
          from: period?.from || undefined,
          to: period?.to || undefined,
          equipmentId: filters.equipmentId,
          equipmentCategory: filters.equipmentCategory,
          shiftCode: filters.shiftCode,
        },
      }),
    staleTime: 20000,
  });
  return query;
}

export function usePeriod(initial = "shift") {
  const [period, setPeriod] = useState({ preset: initial, from: "", to: "" });
  return [period, setPeriod];
}

export const TONE_BY_CATEGORY = {
  availability_loss: "danger",
  utilisation_loss: "warning",
  procedural: "primary",
  external_influence: "external",
};

export const TONE_COLOR = {
  danger: "hsl(var(--danger))",
  warning: "hsl(var(--warning))",
  primary: "hsl(var(--primary))",
  external: "hsl(var(--external))",
  success: "hsl(var(--success))",
  muted: "hsl(var(--muted-foreground))",
};

export const CATEGORY_LABEL = {
  availability_loss: "Availability loss",
  utilisation_loss: "Utilisation loss",
  procedural: "Procedural",
  external_influence: "External influence",
};

export function localInputValue(date = new Date()) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(
    date.getMinutes()
  )}`;
}

export function minutesSince(iso) {
  if (!iso) return 0;
  return Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
}

export function clockTime(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

export function dateTimeLabel(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}