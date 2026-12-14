# FleetIQ: Current Status (14 Dec 2026)
Phase 1 (discovery) complete. Phase 2 (source reconstruction) in review as the first pull request.

## Done in Phase 2
- Full source exported read-only from Base44 (196 files), committed unchanged as the first commit on `main` (825cbfc). report.xlsx excluded (real site data).
- Builds outside Base44 (`npm run build`). Removed the unused TanStack AI adapter, whose dependency is not published on npm.
- 11 golden tests lock in today's KPI behaviour (`npm test`).
- Fixed, with tests (approved by Stephan): utilisation double count when a delay overlaps a breakdown; overlapping breakdown bookings counted twice in MTTR/MTBF.

## Open defects (not fixed yet)
1. Server functions use the service role, so entity RLS is bypassed: any signed-in user can close/correct any delay, read any site, and trigger schedule generation. (Phase 6)
2. "Mark all notifications read" marks them read for every user; notifications are not filtered by site.
3. Scheduler checks weekday/day-of-month in UTC, but books times in site time: weekly/monthly schedules can misfire between 00:00 and 02:00 SAST.
4. every_shift schedules ignore their own start time and use shift start times (Shift Change Handover set for 05:45 books at 06:00).
5. Data: SITE-01 LUNCH entry is configured as a shift; it becomes a procedural schedule in the Phase 4 data migration (decided).
6. Data: schedules target fleet codes EXC, BOB, GRD, WT that match no equipment category.
7. Silent truncation risk: queries capped at 500 machines / 2,000 delay records per window.
8. No company/tenant boundary (site_code only). (Phase 4 and 6)
9. Some admin writes bypass the audit log (direct browser writes). (Phase 3)

## Still on Base44
The app still runs on Base44 and still reads/writes Base44 data. Base44 has not been changed. The fixes above apply to this repo only until cut-over.

## Next
Phase 3: data-access layer on PostgreSQL with the same call shape as the Base44 entities.
