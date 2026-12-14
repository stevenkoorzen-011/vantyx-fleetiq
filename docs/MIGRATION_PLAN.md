# Vantyx FleetIQ: Migration Plan (off Base44)

Status: DRAFT for Stephan's review, 14 Dec 2026. Nothing has been changed in Base44.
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
| Hosting | Base44 cloud | Docker image: runs in any cloud or on a mine-site server |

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

## Phase 4: Database migration
- Create Postgres schema from the 15 entity schemas (see ARCHITECTURE.md). Keep Base44 ids as the primary key (text) so references and audit history stay valid.
- Add `company_id` to every table now (multi-tenant foundation), plus `companies` and `user_site_access` tables.
- Add indexes: delay_records (site_code, start_time), (equipment_id, status), (batch_id), (external_event_id).
- Export script: read every entity through the Base44 API (read-only), write JSON snapshots with record counts and checksums, then load into Postgres.
- Data mapping decided by Stephan: the SITE-01 ShiftConfig "Day shift" (code LUNCH, 11:30-12:00) is not migrated as a shift. It becomes a daily ProceduralSchedule "Lunch break" (SITE-01, 11:30, 30 min, same fleets as Toolbox Talk), editable in the app afterwards.
- Reconcile: record counts per entity, and KPI outputs for the same shifts computed on both platforms must match to 0.1%.
- Rollback: Base44 remains the system of record until Phase 9 cut-over; the import is repeatable.

## Phase 5: Frontend migration
- Replace `src/api/base44Client.js`, `AuthContext`, `AuthGate` and the two realtime/read calls with the new API.
- Keep every page, component and route as is. Fix only the defects listed in CURRENT_STATUS.md, each behind a test.
- Align brand tokens to the Vantyx palette exactly (#0B0D10 / #14181D / #1C2229 / #FF7518 / #B8BEC5); today orange is ~#F26A1B.
- Exit: visual comparison of each page against Base44 screenshots; responsive check on 1366 px, 1920 px video wall and tablet.

## Phase 6: Authentication and security
- Better Auth: email/password, TOTP MFA, password policy (port `passwordPolicy.js`), session cookies, optional Entra ID SSO.
- Roles: keep `admin` and `user`; add `supervisor` and `viewer` only if Stephan approves.
- Enforce authorisation server-side in every function (today the server uses the service role, so entity RLS rules are bypassed):
  - site access checked against `user_site_access` on every call;
  - correct/close delay: creator, supervisor or admin;
  - admin-only: equipment, categories, codes, shifts, schedules, KPI rules, schedule generation;
  - notifications scoped by site; "mark read" per user, not global.
- Postgres RLS on `company_id` as a second line of defence.
- Exit: permission test matrix passes (role x action x site x company).

## Phase 7: Testing and validation
- Run the readiness test groups A to G from TESTING-READINESS.md on the new platform.
- Calculation sign-off pack: worked examples for availability, utilisation, MTTR, MTBF, external treatment options, shift boundaries across midnight.
- Parallel run: control room books on Base44 (system of record) while a script replays bookings into the new platform; compare shift KPIs for at least 5 consecutive days.
- Exit: Stephan signs off calculations and permissions.

## Phase 8: Commercial hardening
- Company onboarding (company, sites, users, licences), per-company configuration.
- Audit trail on every write, immutable (no update/delete for non-admins; no delete at all in production).
- Backups: daily Postgres dumps with 30-day retention plus point-in-time recovery; restore drill.
- Observability: structured logs, error capture (port `error-capture.server.js`), uptime check.
- Native XLSX export, PDF shift report.
- Licensing hooks: machine count per company, feature flags per plan.

## Phase 9: Deployment readiness
- Docker image, health check, environment-variable configuration, migration runner on start-up.
- Environments: dev, staging, production. CI: lint, test, build on every push.
- Cut-over runbook: freeze Base44 writes, final export/import, reconcile, switch users, keep Base44 read-only for 30 days as fallback.
- Exit: Stephan approves go-live.

## Main risks
| Risk | Mitigation |
| --- | --- |
| KPI numbers change during porting | Golden-value tests written before any change; parallel run |
| Data loss in export | Counts + checksums per entity; repeatable import; Base44 kept read-only for 30 days |
| Auth migration locks users out | Only 1 user today; invite-based onboarding on the new platform |
| Hidden Base44 behaviour (RLS, created_by fields, sample data) | Port `created_by_id`, `created_date`, `updated_date`, `is_sample` fields explicitly |
| Scope creep | Defects fixed only with Stephan's approval, one change per test |
