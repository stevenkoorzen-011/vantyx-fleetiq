import { useState } from "react";
import { Outlet, useRouterState } from "@tanstack/react-router";
import Sidebar from "./Sidebar";
import Topbar from "./Topbar";
import { cn } from "@/lib/utils";

export default function AppShell() {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const bare = pathname.startsWith("/wall");

  if (bare) {
    return (
      <main className="min-h-screen">
        <Outlet />
      </main>
    );
  }

  return (
    <div className="min-h-screen">
      <Sidebar
        collapsed={collapsed}
        onToggle={() => setCollapsed((v) => !v)}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />
      <div className={cn("transition-[padding] duration-300 ease-out", collapsed ? "lg:pl-[76px]" : "lg:pl-[264px]")}>
        <Topbar onOpenMobile={() => setMobileOpen(true)} />
        <main className="mx-auto w-full max-w-[1600px] px-4 py-6 lg:px-8 lg:py-8">
          <Outlet />
        </main>
        <footer className="mx-auto w-full max-w-[1600px] px-4 pb-6 lg:px-8">
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-4 text-[10px] uppercase tracking-[0.18em] text-muted-foreground/70">
            <span>Vantyx FLEETIQ · Mining Fleet Intelligence &amp; Performance Management</span>
            <span>Powered by Vantyx Systems</span>
          </div>
        </footer>
      </div>
    </div>
  );
}