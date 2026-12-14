# FleetIQ: Decisions
| Date | Decision | Status |
| --- | --- | --- |
| 14 Dec 2026 | Base44 is read-only during discovery; no edits, no data writes. | Agreed |
| 14 Dec 2026 | Preserve behaviour first; defects fixed only behind tests and with approval. | Proposed |
| 14 Dec 2026 | Keep React + TanStack Start frontend and server functions; replace Base44 data/auth layer. | Proposed |
| 14 Dec 2026 | PostgreSQL + Drizzle, Docker deployment (cloud or on-site). | Approved by Stephan |
| 14 Dec 2026 | Add company_id to every table at migration time (tenant foundation). | Proposed |
| 14 Dec 2026 | Keep Base44 ids as primary keys during migration. | Proposed |
| 14 Dec 2026 | Machine list, delay library and report.xlsx are real site data (Stephan). Treat as production data: preserve on migration, keep report.xlsx out of git. | Confirmed |
| 14 Dec 2026 | Fix the utilisation-overlap and MTTR-overlap calculation defects during migration, each with a test (Stephan). | Approved |
| 14 Dec 2026 | SITE-01 "LUNCH" (11:30-12:00) is a procedural delay, not a shift: migrate it as a daily ProceduralSchedule, editable in the app. | Approved |
