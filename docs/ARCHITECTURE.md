# FleetIQ: Architecture (as found on Base44)

## Stack
React 19, TanStack Start (file routes + server functions), TanStack Query, Tailwind 3 + shadcn/ui (Radix), Recharts, lucide icons, zod validation. Built with Vite 8, runs as a Cloudflare Worker hosted by Base44. Base44 SDK 0.8 for data, auth, integrations.

## Layers
- Pages: `src/routes/_authed/*` (login gate in `_authed.jsx`, ssr off).
- Server functions: `src/lib/server-fns.js` (reads, booking, external events, schedules, notifications, import) and `src/lib/server-fns-production.js` (equipment add/remove, production start/stop). All run with `asServiceRole` after `requireUser`.
- Shared logic: `fleet-engine.js` (KPI engine), `fleet-ops.js` (load fleet, live status sync, audit, schedule generator), `shift.js` (timezone and shift resolution), `timeline.js` (machine timeline segments).
- Server route: `/api/schedules-generate` (admin only), called hourly by Base44 workflow "Procedural Delay Scheduler" (cron 5 * * * *, Africa/Johannesburg).
- Admin pages write some entities directly from the browser (protected only by entity RLS).

## Entities (15)
Site, KpiConfig (per-site reporting rules), ShiftConfig, EquipmentCategory (fleet, targets), Equipment (machine, live status), DelayCategory (what happened: MECH, ELEC, STRATA, COMMS...), DelayCode (reason, main_category drives KPIs), DelayRecord (the core fact table), ExternalInfluenceEvent + ExternalImpact (one event, many machines), ProceduralSchedule, ProductionSession (operator on machine + engine hours), Notification, AuditLog, User (role admin/user).
Relationships are by id and denormalised copies (machine_no, category names) on each record. Tenancy key today: `site_code` only.

## KPI model
- Availability = (scheduled − availability-loss) ÷ scheduled, overlaps merged per machine.
- Utilisation = (available − utilisation-loss) ÷ available.
- External influence: separate by default; configurable to availability loss or excluded.
- Procedural: utilisation loss or excluded. Planned maintenance (scheduled codes): availability loss or excluded.
- Scheduled hours: calendar (default) or shift hours.
- MTTR = availability-loss hours ÷ breakdowns; MTBF = (scheduled − loss) ÷ breakdowns.
- Live status priority: breakdown > external > delay > operating (production session running) > available.
