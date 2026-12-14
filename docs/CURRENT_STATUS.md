# FleetIQ: Current Status (14 Dec 2026)
Phases 1 to 3 complete. Phase 4 data move scripts in review as PR 3; next step is running them on Stephan's laptop.

## Done in Phase 2
- Full source exported read-only from Base44 (196 files), committed unchanged as the first commit on `main` (825cbfc). report.xlsx excluded (real site data).
- Builds outside Base44 (`npm run build`). Removed the unused TanStack AI adapter, whose dependency is not published on npm.
- 11 golden tests lock in today's KPI behaviour (`npm test`).
- Fixed, with tests (approved by Stephan): utilisation double count when a delay overlaps a breakdown; overlapping breakdown bookings counted twice in MTTR/MTBF.

## Done in Phase 3
- PostgreSQL schema generated from the 15 entity files (db/migrations/001_init.sql), with company_id on every table and indexes for the server's queries.
- Repository with the Base44 call shape; all server functions use it when FLEETIQ_DATA_BACKEND=postgres. Base44 stays the default.
- Admin pages and history views now go through server functions: admin-only writes are enforced on the server and every admin change is audited (closes old defect 11).
- 12 tests run against a real Postgres, including the unchanged schedule generator and live-status logic. CI workflow runs lint, tests (with Postgres) and build.

## Done in Phase 4 (PR 3)
- Export script (Base44, read-only) and import script (PostgreSQL) with checksums, row-by-row compare and KPI compare. LUNCH shift mapped to a "Lunch break" schedule.
- Tested on a throwaway database: 2,500 test delay records exported over 3 pages and imported twice with no duplicates; a changed snapshot file is refused. 6 new tests.

## Not yet on PostgreSQL (by design)
- Login is still Base44 (Phase 5).
- Delay-code file import uses Base44 AI extraction; on Postgres it reports "not available yet" until a spreadsheet parser replaces it (Phase 5).
- Hourly scheduler still runs as a Base44 workflow; it moves into the app in Phase 5.
- Live repaint on bookings uses Base44 realtime; on Postgres the pages fall back to their 30 s refresh.

## Open defects (not fixed yet)
1. Server functions use the service role, so entity RLS is bypassed: any signed-in user can close/correct any delay, read any site, and trigger schedule generation. (Phase 6)
2. "Mark all notifications read" marks them read for every user; notifications are not filtered by site.
3. Scheduler checks weekday/day-of-month in UTC, but books times in site time: weekly/monthly schedules can misfire between 00:00 and 02:00 SAST.
4. every_shift schedules ignore their own start time and use shift start times (Shift Change Handover set for 05:45 books at 06:00).
5. Data: SITE-01 LUNCH entry is configured as a shift; the import script turns it into a procedural schedule (PR 3).
6. Data: schedules target fleet codes EXC, BOB, GRD, WT that match no equipment category.
7. Silent truncation risk: queries capped at 500 machines / 2,000 delay records per window.
8. No company/tenant boundary (site_code only). (Phase 4 and 6)

## Still on Base44
The app still runs on Base44 and still reads/writes Base44 data. Base44 has not been changed. The fixes above apply to this repo only until cut-over.

## Next
1. Stephan follows `docs/LOCAL_SETUP.md` to start the local database and copy the real data into it.
2. Phase 5: make the app run fully on the laptop (Node server and local sign-in).
