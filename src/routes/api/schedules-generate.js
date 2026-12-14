import { createFileRoute } from "@tanstack/react-router";
import { requireUserRoute } from "@/lib/auth-middleware";
import { serviceData } from "@/server/data";
import { runSchedules } from "@/lib/fleet-ops";

/**
 * Generates due procedural delays for every site.
 * Called by the "Procedural Delay Scheduler" workflow; idempotent per machine/code/start time.
 */
export const Route = createFileRoute("/api/schedules-generate")({
  server: {
    middleware: [requireUserRoute],
    handlers: {
      POST: async ({ context }) => {
        if (context.user?.role !== "admin") {
          return Response.json({ error: "Forbidden" }, { status: 403 });
        }
        const svc = await serviceData(context);
        const sites = await svc.entities.Site.list();
        const list = Array.isArray(sites) ? sites : sites?.items || [];
        const results = [];
        for (const site of list.filter((s) => s.active !== false)) {
          results.push(await runSchedules(svc, { siteCode: site.code, actor: context.user }));
        }
        return Response.json({
          ok: true,
          sites: results.map((r) => ({ site: r.site?.code, created: r.created, skipped: r.skipped })),
        });
      },
    },
  },
});