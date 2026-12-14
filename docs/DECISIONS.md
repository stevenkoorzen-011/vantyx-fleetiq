# FleetIQ: Decisions
| Date | Decision | Status |
| --- | --- | --- |
| 14 Dec 2026 | Base44 is read-only during discovery; no edits, no data writes. | Agreed |
| 14 Dec 2026 | Preserve behaviour first; defects fixed only behind tests and with approval. | Proposed |
| 14 Dec 2026 | Keep React + TanStack Start frontend and server functions; replace Base44 data/auth layer. | Proposed |
| 14 Dec 2026 | PostgreSQL + Docker deployment (cloud or on-site). | Approved by Stephan |
| 14 Dec 2026 | Add company_id to every table at migration time (tenant foundation). | Proposed |
| 14 Dec 2026 | Keep Base44 ids as primary keys during migration. | Proposed |
| 14 Dec 2026 | Machine list, delay library and report.xlsx are real site data (Stephan). Treat as production data: preserve on migration, keep report.xlsx out of git. | Confirmed |
| 14 Dec 2026 | Fix the utilisation-overlap and MTTR-overlap calculation defects during migration, each with a test (Stephan). | Approved |
| 14 Dec 2026 | SITE-01 "LUNCH" (11:30-12:00) is a procedural delay, not a shift: migrate it as a daily ProceduralSchedule, editable in the app. | Approved |
| 14 Dec 2026 | Postgres tables are generated from base44/entities/*.jsonc (one source of truth) and accessed through a small repository with the Base44 call shape, using the `postgres` driver instead of an ORM. Fewer moving parts; server logic unchanged. | Proposed (PR 2) |
| 14 Dec 2026 | A FLEETIQ_DATA_BACKEND switch keeps Base44 as the data store until cut-over; postgres is opt-in. | Proposed (PR 2) |
| 14 Dec 2026 | Browser pages no longer read or write entities directly: they go through server functions that apply the same role rules and audit every admin change. | Proposed (PR 2) |
| 14 Dec 2026 | Data moves by export to snapshot files, then a repeatable import that checks every row and the KPIs. Base44 is only read. | Proposed (PR 3) |
| 14 Dec 2026 | The LUNCH shift row is kept but switched off (history stays), and lunch gets its own delay code PROC-LUN so it reports separately from Toolbox Talk. | Proposed (PR 3) |
| 14 Dec 2026 | Hosting recommendation: managed PostgreSQL in South Africa (Azure Database for PostgreSQL Flexible Server, South Africa North), smallest burstable size to start, automatic backups on. Docker Postgres on a site server only where a mine requires on-premises data. | Proposed, needs Stephan |
