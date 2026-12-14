# FleetIQ on your laptop: step by step

This sets up a FleetIQ database on your own laptop and copies your Base44 data into it.
Base44 is only read, never changed. Your data stays on your laptop.

Commands go in a terminal: **PowerShell** on Windows (Start menu, type "PowerShell"), **Terminal** on a Mac.
Type each command exactly as shown and press Enter.

## One-time setup (about 30 minutes)

### 1. Install three programs
- **Docker Desktop**: https://www.docker.com/products/docker-desktop/ . Install it, restart if asked, then open it and wait until it says "Engine running".
- **Node.js 22 LTS**: https://nodejs.org/ (choose the LTS download). Accept the defaults.
- **Git**: https://git-scm.com/downloads . Accept the defaults.

Check they work (each prints a version number):
```
docker --version
node --version
git --version
```
`node --version` must show v22 or newer.

### 2. Download FleetIQ
```
cd ~
git clone https://github.com/stevenkoorzen-011/vantyx-fleetiq.git
cd vantyx-fleetiq
npm ci
```
GitHub will ask you to sign in the first time, because the project is private.

### 3. Create your settings file
Copy the example settings:
- Windows: `copy .env.example .env`
- Mac: `cp .env.example .env`

Open `.env` in Notepad (Windows: `notepad .env`, Mac: `open -e .env`) and pick a password.
Put the **same** password in both places:
```
FLEETIQ_DB_PASSWORD=YourPasswordHere
DATABASE_URL=postgres://fleetiq:YourPasswordHere@localhost:5432/fleetiq
```
Use letters and numbers only. Save and close.
The `.env` file never leaves your laptop: git ignores it.

### 4. Start the database and create the tables
```
npm run db:start
npm run db:migrate
```
The last line should say **Database is up to date.**
The database keeps running in Docker Desktop and starts again with Docker.

## Copy your Base44 data (repeat whenever you want fresh data)

### 5. Let the export sign in to Base44
Open `.env` again and fill in **one** of these:
- If you sign in to Base44 with email and password: set `BASE44_EMAIL` and `BASE44_PASSWORD`.
- If you sign in with Google: open the FleetIQ app in Chrome, press F12, go to **Application > Local Storage**, select the app's address, copy the value of `base44_access_token` and paste it after `BASE44_TOKEN=`. This token expires, so copy a fresh one each time.

### 6. Export from Base44, then import into your database
```
npm run data:export -- data/export/latest
npm run data:import -- data/export/latest
```
The export lists each table and how many records it copied.
The import checks every record and the KPIs, and must end with **Reconcile passed.**
If it says **Reconcile FAILED**, nothing is lost. Send me the output.

Running the two commands again is safe: records are updated, never duplicated or deleted.
The `data` folder holds real site data. Do not email it or put it in git (git already ignores it).

## Everyday commands
| What | Command |
| --- | --- |
| Start the database | `npm run db:start` |
| Stop the database | `npm run db:stop` |
| Copy fresh data from Base44 | steps 5 and 6 |

## What works on the laptop today
- The database, and copying and checking all your data.
- The app itself (screens and sign-in) still runs on Base44 for now. Running the full app on your laptop is the next phase (Phase 5 in MIGRATION_PLAN.md).

## If something goes wrong
- **"docker: command not found"** or **"Cannot connect to the Docker daemon"**: open Docker Desktop and wait for "Engine running".
- **"set FLEETIQ_DB_PASSWORD in .env"**: step 3 was missed, or `.env` is not in the vantyx-fleetiq folder.
- **"password authentication failed"**: the two passwords in `.env` differ. If you changed the password after the first `db:start`, the old one is still in use. Put the old one back.
- **Port 5432 already in use**: another PostgreSQL runs on your laptop. Stop it, or ask me to move FleetIQ to another port.
- **Export says 401 or 403**: the Base44 sign-in in `.env` is wrong or the token expired. Redo step 5.
