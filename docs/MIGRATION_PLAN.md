# Vantyx FleetIQ: Migration Plan (off Base44)

Status: updated 14 Dec 2026 for local-first development (Stephan). Nothing has been changed in Base44.
Source: Base44 app "FleetIQ" (id 6b1f75d3cd0da790926c2e0d), branch main.

## Guiding rules
- Preserve behaviour first, improve second. The KPI engine, booking rules and timeline logic are ported unchanged, then fixed only where a defect is proven by a test.
- Base44 stays live and untouched until the new platform passes parallel-run sign-off.
- FleetIQ keeps its own repo, database and deployment. No sharing with MineVision or CoreSite.
- Every phase ends with a checkpoint Stephan approves.

## Target stack (approved by Stephan, 14 Dec 2026)
| Layer | Today (Base44) | Target |
| --- | --- | --- |
| Frontend | React 19 + TanStack Start, Tailwind, shadcn/ui, Recharts | Same code, unchanged |
| Server | TanStack Start server functions on Cloudflare Workers (Base44 hosted) | Same server functions on Node 22/26 in a Docker container |
| Data | Base44 entities (document store, JSON schema, RLS rules) | PostgreSQL 16, one table per entity generated from the entity files, `postgres` driver, Postgres row-level security |
| Auth | Base44 platform auth (email/password, Google, MFA) | Better Auth (email/password + TOTP MFA) with optional Microsoft Entra ID SSO |
| Scheduler | Base44 workflow, hourly cron calling /api/schedules-generate | In-process job runner (pg-boss) on the same database |
| File import | Base44 Core.ExtractDataFromUploadedFile (AI extraction) | Deterministic CSV/XLSX parser (SheetJS) |
| Realtime | Base44 entity subscribe | Postgres LISTEN/NOTIFY over Server-Sent Events, or 30 s polling (already used by the wall) |
| Hosting | Base44 cloud | Stephan's laptop first (local PostgreSQL in Docker), then a Docker package on a mine server. Cloud postponed. |

## Deployment path (Stephan, 14 Dec 2026)
1. Run FleetIQ locally on Stephan's laptop with a local PostgreSQL (Docker). Setup steps: `docs/LOCAL_SETUP.md`.
2. Test and validate outside Base44 on the laptop.
3. Package it with Docker deployment scripts.
4. Once stable and validated, move the whole solution to a mine server.
Cloud hosting is not decided and not planned until operational testing has passed.

Why: the frontend and business logic are already plain React/JS. About 20 files touch Base44, all through the same small set of entity calls, so a thin data-access layer that mimics `entities.X.filter/get/create/update/bulkCreate` lets ~95% of the code move without rewriting.

---

## Phase 1: Documentation and architecture discovery  (DONE)
- Discovery report, this plan, PROJECT_CONTEXT / ARCHITECTURE / DECISIONS / CURRENT_STATUS.
- Exit: Stephan approves the report and the target-stack decision.

## Phase 2: Source reconstruction  (DONE, PR 1)
- Export the full source from Base44 (read-only: list/read files, or Base44's GitHub export) into a new private repo `vantyx-fleetiq`.
- Commit it exactly as exported (tag `base44-baseline`) so every later change is a reviewable diff.
- Remove template leftovers not used by FleetIQ (Stripe, three.js, leaflet, confetti, quill, AI adapter) only after a grep proves they are unused.
- Keep `report.xlsx` (8.9 MB, real site data) out of git; store it in restricted storage only.
- Add Vitest and port the KPI checks used in discovery as the first regression tests (golden values).
- Exit: repo builds locally with `npm run build`; tests reproduce today's numbers.

## Phase 3: Backend migration  (IN REVIEW, PR 2; scheduler and file import moved to Phase 6)
- Introduce `src/server/db/` with a repository per entity exposing the same calls the code uses today (`list`, `filter` with the Mongo-style operators actually used: `$ne`, `$in`, `$gte`, `$lte`, `$and`, `$or`; `get`, `create`, `bulkCreate`, `update`, `updateMany`).
- Swap `context.getBase44().asServiceRole` for the repository context in server-fns, server-fns-production, fleet-ops and the schedules route. No logic changes.
- Move the ~18 direct client-side entity writes (6 admin pages) behind server functions with admin checks and audit logging (today some admin writes skip the AuditLog).
- Replace the Base44 workflow with a pg-boss job running `runSchedules` hourly at :05 Africa/Johannesburg.
- Replace AI file extraction with a deterministic spreadsheet import.
- Exit: every server function passes its tests against Postgres.

## Phase 4: Database migration (scripts built, PR 3; waiting for a database)
- Schema and indexes: done in Phase 3 (`db/migrations/001_init.sql`, `company_id` on every table, Base44 ids kept as primary keys).
- `npm run data:export -- <dir>`: reads every entity from Base44 (GET requests only) and writes one JSON file per entity plus `manifest.json` with counts and SHA-256 checksums. Snapshots go to `data/`, which git ignores (real site data).
- `npm run data:import -- <dir>`: checks the checksums, loads everything in one transaction keeping ids and timestamps, then compares every row field by field and runs the KPI engine on both copies. Exits with an error if anything differs. Safe to re-run: rows are matched by id and updated; nothing is deleted. Each run writes an AuditLog entry. `--check-only` compares without writing.
- LUNCH mapping (Stephan): the SITE-01 "LUNCH" shift is kept but switched off, and a daily ProceduralSchedule "Lunch break" (11:30, 30 min, same fleets as Toolbox Talk) is added with a new delay code PROC-LUN "Lunch Break" (copied from Toolbox Talk's treatment). Both are only inserted when missing, so edits made in the app survive a re-import.
- Fields Base44 did not return for a record get the schema default; the import report lists them per entity so they can be checked.
- Run order once a database exists: `psql "$DATABASE_URL" -f db/migrations/001_init.sql`, then export, then import. Repeat export and import at cut-over (Phase 9) to pick up the latest bookings.
- Rollback: Base44 remains the system of record until Phase 9 cut-over.
- Not done yet: a real export (needs an admin sign-in to Base44) and a real database. Tested on a throwaway database with test data only.

## Phase 5: Run FleetIQ fully on the laptop
Today the app still signs in through Base44 and runs on the Cloudflare Worker runtime, so it cannot run on its own yet. This phase makes it run on the laptop with no Base44 at all.
- Run the server on Node 22 instead of the Cloudflare Worker (`npm run dev` and `npm start` on the laptop).
- Local sign-in: Better Auth with email/password and TOTP MFA, password policy (port `passwordPolicy.js`). Roles `admin` and `user` as today.
- Replace `src/api/base44Client.js`, `AuthContext`, `AuthGate` and the realtime calls; the pages fall back to their 30 s refresh.
- Hourly schedule generation runs inside the app (pg-boss) instead of the Base44 workflow.
- Spreadsheet import of delay codes with a plain XLSX parser instead of Base44 AI extraction.
- Keep every page, component and route as is.
- Exit: Stephan signs in on the laptop, books and closes delays, and sees the dashboards on the copied data.

## Phase 6: Permissions and security
- Enforce authorisation on the server in every function (today the service role bypasses the entity rules):
  - correct/close delay: creator, supervisor or admin;
  - admin-only: equipment, categories, codes, shifts, schedules, KPI rules, schedule generation;
  - notifications scoped by site; "mark read" per user, not global.
- Site access per user (`user_site_access`); Postgres row-level security on `company_id` as a second line of defence.
- Exit: permission test matrix passes (role x action x site).

## Phase 7: Testing and validation on the laptop
- Run the readiness test groups A to G from TESTING-READINESS.md.
- Calculation sign-off pack: worked examples for availability, utilisation, MTTR, MTBF, external treatment, shifts across midnight.
- Side-by-side run: the control room keeps booking on Base44 (system of record); re-copy the data daily (`data:export` + `data:import`) and compare shift KPIs for at least 5 consecutive days.
- Brand check: align colours to the Vantyx palette (#0B0D10 / #14181D / #1C2229 / #FF7518 / #B8BEC5); responsive check on 1366 px, 1920 px video wall and tablet.
- Exit: Stephan signs off calculations and permissions.

## Phase 8: Docker deployment scripts
- One `docker compose up` starts the app and its database; the app updates the tables on start-up (`db:migrate`).
- Scripts for backup (daily `pg_dump`, 30-day retention), restore, and update to a new version. Restore drill done on the laptop.
- Health check, logs to file, configuration through `.env` only.
- Exit: Stephan installs it from scratch on a second machine using only the written steps.

## Phase 9: Move to the mine server
- Install runbook for the mine server (Docker, firewall, HTTPS certificate, backups to a second disk or site backup system).
- Cut-over: freeze Base44 bookings, final export/import, reconcile, switch users, keep Base44 read-only for 30 days as fallback.
- Exit: Stephan approves go-live.

## Later (after operational testing): commercial hardening and hosting
- Cloud or multi-site hosting decision.
- Company onboarding, per-company configuration, licensing hooks.
- Immutable audit trail, point-in-time recovery, monitoring, native XLSX export, PDF shift report.

## Main risks
| Risk | Mitigation |
| --- | --- |
| KPI numbers change during porting | Golden-value tests written before any change; parallel run |
| Data loss in export | Counts + checksums per entity; repeatable import; Base44 kept read-only for 30 days |
| Auth migration locks users out | Only 1 user today; invite-based onboarding on the new platform |
| Hidden Base44 behaviour (RLS, created_by fields, sample data) | Port `created_by_id`, `created_date`, `updated_date`, `is_sample` fields explicitly |
| Scope creep | Defects fixed only with Stephan's approval, one change per test |
