import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Bell, Menu, Search, LogOut, ChevronDown, CheckCheck } from "lucide-react";
import { markNotificationsRead } from "@/lib/server-fns";
import { useAuth } from "@/lib/AuthContext";
import { resolveShift, DEFAULT_SHIFTS } from "@/lib/shift";
import { useActiveSite, useSnapshot } from "@/lib/use-fleet";
import { Building2 } from "lucide-react";

export default function Topbar({ onOpenMobile }) {
  const { user, logout } = useAuth();
  const [now, setNow] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [siteCode, setSiteCode] = useActiveSite();
  const { data: snapshot } = useSnapshot();
  const sites = snapshot?.sites || [];
  const activeSite = sites.find((s) => s.code === siteCode) || sites[0];
  const [notifOpen, setNotifOpen] = useState(false);
  const [search, setSearch] = useState("");
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const notifications = snapshot?.notifications || [];
  const unread = notifications.filter((n) => !n.read).length;

  const readAll = useMutation({
    mutationFn: () => markNotificationsRead({ data: {} }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["fleet-snapshot"] }),
  });

  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const shift = now
    ? resolveShift(now, snapshot?.shifts?.length ? snapshot.shifts : DEFAULT_SHIFTS, snapshot?.config?.timezone)
    : null;
  const clock = now
    ? now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" })
    : "--:--:--";
  const day = now
    ? now.toLocaleDateString("en-GB", { weekday: "short", day: "2-digit", month: "short", year: "numeric" })
    : "";

  const initials = (user?.full_name || user?.email || "DC")
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-border/70 bg-background/80 px-4 backdrop-blur-xl lg:px-6">
      <button
        onClick={onOpenMobile}
        className="grid h-9 w-9 place-items-center rounded-lg text-muted-foreground hover:bg-white/5 hover:text-white lg:hidden"
        aria-label="Open navigation"
      >
        <Menu className="h-5 w-5" />
      </button>

      <div className="hidden min-w-0 md:block">
        <p className="font-heading text-[11px] uppercase tracking-[0.22em] text-muted-foreground">Central Control Room</p>
        <p className="truncate text-sm font-medium text-white">Trackless Mobile Machinery</p>
      </div>

      <div className="ml-auto flex items-center gap-2 sm:gap-3">
        <div className="relative hidden lg:block">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && search.trim()) {
                navigate({ to: "/fleet", search: { q: search.trim() } });
                setSearch("");
              }
            }}
            placeholder="Search machine number…"
            className="h-9 w-56 rounded-lg border border-border/80 bg-white/[0.03] pl-9 pr-3 text-sm text-white placeholder:text-muted-foreground/70 focus:border-primary/60 focus:outline-none focus:ring-2 focus:ring-primary/20 xl:w-72"
          />
        </div>

        {sites.length > 0 && (
          <div className="hidden items-center gap-2 rounded-lg border border-border/80 bg-white/[0.03] px-2.5 py-1.5 md:flex">
            <Building2 className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            <select
              value={activeSite?.code || ""}
              onChange={(e) => setSiteCode(e.target.value)}
              className="max-w-[150px] cursor-pointer bg-transparent text-xs font-medium text-white focus:outline-none"
            >
              {sites.map((s) => (
                <option key={s.code} value={s.code} className="bg-card text-white">
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="hidden items-center gap-2 rounded-lg border border-border/80 bg-white/[0.03] px-3 py-1.5 sm:flex">
          <div className="text-right">
            <p className="num text-sm font-semibold leading-none text-white">{clock}</p>
            <p className="mt-0.5 text-[10px] uppercase tracking-[0.14em] text-muted-foreground">{day}</p>
          </div>
        </div>

        <div className="hidden items-center gap-2 rounded-lg border border-primary/30 bg-primary/10 px-3 py-2 sm:flex">
          <span className="h-1.5 w-1.5 animate-pulse-soft rounded-full bg-primary" />
          <span className="text-xs font-semibold uppercase tracking-[0.12em] text-primary">
            {shift ? shift.name : "—"}
          </span>
        </div>

        <div className="relative">
          <button
            onClick={() => setNotifOpen((v) => !v)}
            className="relative grid h-9 w-9 place-items-center rounded-lg border border-border/80 bg-white/[0.03] text-muted-foreground hover:text-white"
            aria-label="Notifications"
          >
            <Bell className="h-4 w-4" />
            {unread > 0 && (
              <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-danger px-1 text-[9px] font-bold text-white">
                {unread > 9 ? "9+" : unread}
              </span>
            )}
          </button>
          {notifOpen && (
            <div className="absolute right-0 top-11 z-40 w-80 overflow-hidden rounded-xl border border-border bg-popover shadow-2xl">
              <div className="flex items-center justify-between border-b border-border/70 px-3 py-2">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">Alerts</p>
                <button
                  onClick={() => readAll.mutate()}
                  className="flex items-center gap-1 text-[11px] text-primary hover:underline"
                >
                  <CheckCheck className="h-3 w-3" /> Mark all read
                </button>
              </div>
              <div className="scroll-thin max-h-80 overflow-y-auto">
                {notifications.length === 0 ? (
                  <p className="px-3 py-8 text-center text-xs text-muted-foreground">No alerts right now.</p>
                ) : (
                  notifications.slice(0, 10).map((n) => (
                    <div key={n.id} className="border-b border-border/50 px-3 py-2 last:border-0">
                      <div className="flex items-start gap-2">
                        <span
                          className={`mt-1 h-1.5 w-1.5 shrink-0 rounded-full ${
                            n.severity === "critical"
                              ? "bg-danger"
                              : n.severity === "warning"
                              ? "bg-warning"
                              : "bg-info"
                          }`}
                        />
                        <div className="min-w-0">
                          <p className={`truncate text-xs ${n.read ? "text-muted-foreground" : "font-medium text-white"}`}>
                            {n.title}
                          </p>
                          <p className="truncate text-[11px] text-muted-foreground">{n.message}</p>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        <div className="relative">
          <button
            onClick={() => setMenuOpen((v) => !v)}
            className="flex items-center gap-2 rounded-lg border border-border/80 bg-white/[0.03] px-2 py-1.5 hover:border-white/20"
          >
            <span className="grid h-6 w-6 place-items-center rounded-md bg-primary/20 text-[10px] font-bold text-primary">
              {initials}
            </span>
            <span className="hidden max-w-[120px] truncate text-xs font-medium text-white sm:block">
              {user?.full_name || user?.email || "Coordinator"}
            </span>
            <ChevronDown className="hidden h-3.5 w-3.5 text-muted-foreground sm:block" />
          </button>
          {menuOpen && (
            <div className="absolute right-0 top-11 w-52 overflow-hidden rounded-xl border border-border bg-popover p-1 shadow-2xl">
              <div className="px-3 py-2">
                <p className="truncate text-sm font-medium text-white">{user?.full_name || "Coordinator"}</p>
                <p className="truncate text-xs text-muted-foreground">{user?.email}</p>
                <p className="mt-1 inline-flex rounded-md bg-primary/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-primary">
                  {user?.role || "user"}
                </p>
              </div>
              <button
                onClick={() => logout()}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-muted-foreground hover:bg-white/5 hover:text-white"
              >
                <LogOut className="h-4 w-4" /> Sign out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}