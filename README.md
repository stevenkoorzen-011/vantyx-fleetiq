# Vantyx FleetIQ

Mining fleet performance management: breakdown and delay booking, live fleet status, availability, utilisation and reliability reporting. Vantyx Systems. See What Others Miss.

This repository is the migration of FleetIQ off Base44 to an independent PostgreSQL + Docker platform. Read `docs/` first:

- `docs/PROJECT_CONTEXT.md`: what FleetIQ is and who uses it
- `docs/ARCHITECTURE.md`: how it is built today
- `docs/MIGRATION_PLAN.md`: the nine migration phases
- `docs/DECISIONS.md`: decisions and who approved them
- `docs/CURRENT_STATUS.md`: where the work stands and known defects
- `TESTING-READINESS.md`: test status carried over from Base44

## Commands

```bash
npm ci
npm test        # unit tests; set TEST_DATABASE_URL to also run the PostgreSQL tests (it wipes that database)
npm run build   # production build
npm run db:schema   # regenerate db/migrations/001_init.sql from base44/entities
npm run data:export -- data/export/today   # copy Base44 data to snapshot files (read-only, needs BASE44_APP_ID + BASE44_TOKEN)
npm run data:import -- data/export/today   # load a snapshot into DATABASE_URL and check it row by row
docker compose up -d                      # local PostgreSQL (needs FLEETIQ_DB_PASSWORD)
psql "$DATABASE_URL" -f db/migrations/001_init.sql   # create the tables
```

Set `FLEETIQ_DATA_BACKEND=postgres` and `DATABASE_URL` (see `.env.example`) to run on PostgreSQL. Without it the app uses Base44.

The app still talks to Base44 for data and login until Phase 3 to 6 replace that layer. Commit `825cbfc` (the first commit on `main`) is the untouched Base44 export.

Never commit `report.xlsx` or any other site data export.
