# BronchDash — Zero-PHI Bronchoscopy Suite Operations & Quality Platform

BronchDash is a full-stack, locally persisted, **zero-PHI** web application for bronchoscopy suite operations and quality tracking. It pairs a gloved-hand tablet logger (`/logger`) with a zero-scroll 1080p wall-mounted TV Report Card (`/report-card`) and a PIN-protected Admin Settings console (`/settings`).

> **Default Admin Password / PIN:** `1234` *(you can change or disable this anytime in **Admin Settings → Suite Configuration** at `/settings`)*

## Key Safeguards
- **Strict Zero-PHI Architecture:** No patient names, MRNs, dates of birth, ages, addresses, or free-text clinical notes exist anywhere in the database schema, API validation (`zod` `.strict()`), CSV exports, or UI. Cases are identified strictly by ephemeral daily room tokens (e.g., `RM1-001`). Attending physician assignments are tracked for internal room monitoring only and are excluded from the wall-mounted TV Dashboard.
- **Zero External Data Leakage:** Persists locally in embedded SQLite with zero third-party analytics, telemetry, external font CDNs, or cloud API calls.
- **Gloved-Hand Ergonomics:** `/logger` uses oversized touch controls (`>= 64px` height), zero keyboard inputs during routine workflow, live timers, undo support, and 1-tap cancellations.

## Views
- `/` — Launchpad with live suite status summary
- `/logger` — Touch-first tablet room logger (`Wheels In` → `Scope In` → `Scope Out` → `Wheels Out`, 1-tap alphabetical attending physician selection, **Case Context Pills** (`OP`/`IP`/`ICU`, `Scheduled`/`Add-On`, `Mod Sed`/`MAC`/`GA`), contextual **1-tap Delay Reason Tagging** for late FCOTS/long turnovers, **Room-Locked Tablet Mode** (`?room=<slug>&lock=1`), **Offline Tap Queue** with automatic FIFO sync, manual time keypad, Nashville Grade 3/4 bleeding criteria, turnover timer, same-day cancellations, undo, and today's timestamp adjusters)
- `/live` — Real-time **Today's Live Suite Board** for charge nurses, pre-op, and recovery showing each room's live phase, ticking elapsed vs. block progress, active turnover clocks, today's completions/cancellations, and a PIN-gated **Staff View** toggle (public view hides attending names by default)
- `/report-card` — Zero-scroll `1920x1080` TV wallboard with a PIN-protected **Customize** drawer (reorder cards, move between rows, hide/add widgets including **Top Delay Drivers**, **Room-by-Room Activity**, and **4-Week Executive Scorecard**, switch chart & procedure-mix visualizations, Daylight/Dark/High-Contrast themes, hero timeframe focus, kiosk mode, refresh interval, and **TV Playlist Auto-Rotation** cycling between Weekly Report Card and Live Suite Status) — strictly excludes physician details
- `/settings` — Local PIN-protected customization (default PIN `1234`, changeable & toggleable) for rooms, attending physicians, operational hours, KPI thresholds, complexity tiers, cancellation reasons, **Start & Turnover Delay Reasons**, de-identified CSV exports, **One-Click SQLite Backup & Restore** (plus automatic rolling Docker startup backups in `/data/backups`), 5-week demo data reset, and database wipe/factory reset
- `/settings/cases` — Admin case log corrections, **Physician Room Monitoring** analytics (cases, rooms worked, FCOTS %, block duration adherence, and complications per physician), historical case/cancellation entry, and database wipe/factory reset
- `/settings/report` — Print-ready **Executive Quality & Ops PDF Report** with selectable date ranges (`Last Week`, `Rolling 4 Weeks`, `Last 90 Days`, `Year to Date`, `Custom`), KPIs vs. targets, procedure mix, case context breakdown, delay drivers, cancellations, clinical safety rates, and an optional toggleable **Admin-Only Physician Summary**

---

## Screenshots

### TV Report Card (`/report-card` — 1080p Wallboard)
Zero-scroll wallboard with Last Week KPIs vs. goals, 4-week rolling trends, procedure mix, Top 3 cancellation root causes, safety rates, PIN-protected customization, and TV Playlist auto-rotation.

![BronchDash TV Report Card](docs/screenshots/report-card.png)

### Live Room Logger (`/logger` — Tablet Interface)
Gloved-hand room logger with 1-tap milestone buttons, touch time keypad on all 4 milestones, case context pills, contextual 1-tap delay reason tagging, attending selection, room-locked tablet mode, and offline tap queue.

![BronchDash Live Room Logger](docs/screenshots/logger.png)

### Today's Live Suite Board (`/live` — Real-Time Wallboard)
Real-time charge nurse and pre-op status board showing each room's live phase, ticking elapsed vs. block progress, active turnover clocks, and public/staff view privacy toggle.

![BronchDash Today's Live Suite Board](docs/screenshots/live-board.png)

### Executive Quality & Ops Report (`/settings/report` — Print / PDF)
Print-ready committee report with selectable date ranges, operational KPIs, procedure mix, case context breakdown, delay drivers, cancellations, clinical safety rates, and optional admin-only physician summary.

![BronchDash Executive PDF Report](docs/screenshots/executive-report.png)

### Suite Launchpad (`/`)
Live suite summary and 1-tap entry to all four workspaces.

![BronchDash Suite Launchpad](docs/screenshots/launchpad.png)

---

## Quick Deployment with Docker Compose (Recommended)

### Option A: Build & Run Locally from Source (100% Air-Gap / Self-Contained)
```bash
git clone https://github.com/cohenavi/bronchdash.git
cd bronchdash
TZ="America/New_York" docker compose up -d --build
```
To pre-populate 5 weeks of de-identified demo data on the very first boot:
```bash
TZ="America/New_York" SEED_DEMO_DATA=true docker compose up -d --build
```
*(You can also load or reset the 5-week demo dataset anytime from `/settings` with default PIN `1234`.)*

### Option B: Deploy from a GitHub Release Image (No Build Needed)
Download `docker-compose.ghcr.yml` from the [Releases](https://github.com/cohenavi/bronchdash/releases) page, then run:
```bash
TZ="America/New_York" docker compose -f docker-compose.ghcr.yml up -d
```

### Environment Variables
| Variable | Default | Description |
| --- | --- | --- |
| `BRONCHDASH_PORT` | `3000` | Host port mapped to the web server |
| `TZ` | `America/New_York` | Local suite IANA timezone (used for `operationalDate` and FCOTS targets) |
| `SEED_DEMO_DATA` | `false` | Set `true` to load 5 weeks of de-identified demo data on first container boot |
| `BRONCHDASH_VERSION` | `latest` | Image tag when using `docker-compose.ghcr.yml` (e.g., `1.0.0`) |

All SQLite data is stored persistently in the `bronchdash_data` Docker volume (`/data/bronchdash.db`) and Prisma migrations run automatically on every container start. Health endpoint: `GET /api/health`.

---

## Local Development (Without Docker)

```bash
cp .env.example .env
npm install
npx prisma migrate dev
npm run db:seed
npm run dev
```

## Verification & Tests

```bash
npm test          # Vitest metrics & zero-PHI strict validation unit tests
npx tsc --noEmit  # TypeScript strict type check
npm run build     # Next.js production build
```
