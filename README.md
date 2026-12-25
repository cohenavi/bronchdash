# BronchDash — Zero-PHI Bronchoscopy Suite Operations & Quality Platform

BronchDash is a full-stack, locally persisted, **zero-PHI** web application for bronchoscopy suite operations and quality tracking. It pairs a gloved-hand tablet logger (`/logger`) with a zero-scroll 1080p wall-mounted TV Report Card (`/report-card`) and a PIN-protected Admin Settings console (`/settings`).

## Key Safeguards
- **Strict Zero-PHI Architecture:** No patient names, MRNs, dates of birth, staff personal identifiers, or free-text clinical notes exist anywhere in the database schema, API validation (`zod` `.strict()`), CSV exports, or UI. Cases are identified strictly by ephemeral daily room tokens (e.g., `RM1-001`).
- **Zero External Data Leakage:** Persists locally in embedded SQLite (`prisma/dev.db`) with zero third-party analytics, telemetry, external font CDNs, or cloud API calls.
- **Gloved-Hand Ergonomics:** `/logger` uses oversized touch controls (`>= 64px` height), zero keyboard inputs during routine workflow, live timers, undo support, and 1-tap cancellations.

## Views
- `/` — Launchpad with live suite status summary
- `/logger` — Touch-first tablet room logger (`Wheels In` → `Scope In` → `Scope Out` → `Wheels Out`, Nashville Grade 3/4 bleeding criteria, turnover timer, same-day cancellations, undo, and today's timestamp adjusters)
- `/report-card` — Zero-scroll `1920x1080` TV wallboard displaying Last Week KPIs vs. goals, 4-week rolling monthly trends, procedure mix, Top 3 cancellation root causes, and grouped clinical safety rates with 15-second auto-refresh
- `/settings` — Local PIN-protected customization (default PIN `1234`, toggleable) for rooms, operational hours, KPI thresholds, complexity tiers, cancellation reasons, de-identified CSV exports, and 5-week demo data reset

## Local Setup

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
