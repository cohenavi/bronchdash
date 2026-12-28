<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

---

# BronchDash — Agent Guide

BronchDash is a **Zero-PHI** bronchoscopy suite operations, quality, and live room-tracking application built with **Next.js 16.5 (App Router, Turbopack)**, **React 19**, **Prisma 6 (SQLite)**, **Tailwind CSS v4**, **Recharts**, **Zod v4**, and **Vitest**.

## Non-Negotiable Domain & Privacy Invariants

1. **Strict Zero-PHI:** Never store, accept, or display patient names, MRNs, DOBs, or free-text clinical notes. All cases use anonymous operational codes (e.g., `RM1-001`) and structured enums/booleans/timestamps.
2. **Strict TV Dashboard Physician Privacy (`/report-card`):**
   - Never expose attending physician names, physician-level metrics, or `Physician in Room` (`MD In`) timestamps on `/report-card` or in `/api/report-card`.
   - When `LiveBoardClient` is embedded inside `/report-card` TV Playlist Auto-Rotation (`embedded={true}`), it must pass `?hidePhysicians=1` to `/api/live` so physician data never reaches the TV display.
   - Standalone `/live` defaults directly to **Staff View** (attending physician & `MD In` visible without a Public View toggle or PIN).
3. **Admin PIN Lock Screens:** Never display the default PIN (`1234`) or instructional hint text on any lock screen (`PinGate`, Room Unlock modal, or TV Customizer PIN gate). Keep `1234` as the initial seeded/reset default PIN, changeable in Admin Settings (`/settings`).
4. **Milestone Workflow & `Scope In` Gate:**
   - Case lifecycle: `Wheels In` → `Patient Ready` (1st Time-Out Done) & `Physician in Room` → `Scope In` → `Scope Out` → `Wheels Out` (with 1-tap complication check).
   - **Enforced Gate:** Neither the primary `SCOPE IN` button, the `2. Scope In` keypad `Set Time` button, nor `PATCH /api/cases/[id]` (`action: "SCOPE_IN"`) may succeed unless **both** `patientReadyAt` and `physicianInRoomAt` are recorded (`409 Conflict` server-side).
   - `Patient Ready` (1st Time-Out Complete) should remain visually prominent (vivid emerald alert/badge) on both `/logger` and `/live` while awaiting `Scope In`.
5. **Case Context & Per-Tier Default Sedation:**
   - Patient class is strictly **`OUTPATIENT`** or **`INPATIENT`** (no `ICU`).
   - Sedation/anesthesia type is strictly **`MOD_SED`** (`Mod Sed`) or **`GA`** (no `MAC`).
   - Each `ComplexityTier` has a `defaultAnesthesiaType` (`MOD_SED` or `GA`), configurable in `/settings`. Initial defaults: **`Robot` → `GA`**; **`EBUS`**, **`TBBx`**, **`Airway`** → **`MOD_SED`**. Selecting a tier on `/logger` or when creating a case in `CaseEditorModal` auto-fills its default sedation (1-tap overridable).
6. **Alphabetical Attending Roster:** Keep attending physicians sorted alphabetically (`name ASC`) across `/logger`, `/settings`, and `/settings/cases` (initial roster: Alnijoumi, Cohen, Debiane, Diaz, Kapadia, Kassab, Peralta, Simoff).

## Routes & Key Files

- `/` — Launchpad linking all suite surfaces.
- `/logger` ([LoggerClient.tsx](src/components/logger/LoggerClient.tsx)) — Tablet-first gloved-hand Live Room Logger (room tabs, Room-Locked Tablet Mode, offline tap queue, touch time keypad, 1-tap delay tagging, complications, cancellations, Today's recent cases drawer).
- `/live` ([LiveBoardClient.tsx](src/components/live/LiveBoardClient.tsx), [api/live/route.ts](src/app/api/live/route.ts)) — Today's Live Suite Board (Staff View default, live room timers, emerald `PATIENT READY` callouts, turnover clocks).
- `/report-card` ([ReportCardClient.tsx](src/components/report-card/ReportCardClient.tsx), [api/report-card/route.ts](src/app/api/report-card/route.ts)) — Zero-PHI TV Executive Report Card with PIN-protected TV Dashboard Customizer (widget visibility/order/layout/theme) and TV Playlist Auto-Rotation.
- `/settings` ([SettingsClient.tsx](src/components/settings/SettingsClient.tsx)) — PIN-gated Suite Settings (hours, FCOTS, metric goals, rooms, physicians, complexity tiers with default sedation, cancellation & delay reasons, SQLite backup/restore, demo seed reset, database wipe).
- `/settings/cases` ([CaseManagerClient.tsx](src/components/settings/CaseManagerClient.tsx), [CaseEditorModal.tsx](src/components/settings/CaseEditorModal.tsx)) — PIN-gated Case Log Corrections, Forgotten/Retroactive Case Entry, and Admin-Only Physician Monitoring tab.
- `/settings/report` ([ExecutiveReportClient.tsx](src/components/settings/ExecutiveReportClient.tsx)) — Print-ready Executive Quality & Ops PDF report with optional Admin-Only Physician Summary toggle.

### Core Domain Modules
- [prisma/schema.prisma](prisma/schema.prisma) — SQLite data model (`SuiteSettings`, `Room`, `ComplexityTier`, `Physician`, `ProcedureCase`, `CancellationReason`, `CancellationEvent`, `DelayReason`).
- [src/lib/defaults.ts](src/lib/defaults.ts) — Default rooms, tiers, physicians, delay/cancellation reasons, metric goals, and context enums.
- [src/lib/validation.ts](src/lib/validation.ts) — Zod schemas for all API routes (tested in [src/lib/validation.test.ts](src/lib/validation.test.ts)).
- [src/lib/metrics.ts](src/lib/metrics.ts) & [src/lib/physician-metrics.ts](src/lib/physician-metrics.ts) — Suite KPIs (FCOTS, median turnover, block adherence, utilization, pre-scope prep, case context, delay drivers, safety) and admin-only physician rollups (tested in [src/lib/metrics.test.ts](src/lib/metrics.test.ts)).
- [src/lib/dashboard-config.ts](src/lib/dashboard-config.ts) — TV Report Card layout, widget, theme, and playlist config.

## Common Commands

```bash
npm test                 # Run Vitest unit tests (metrics + validation)
npx tsc --noEmit         # TypeScript check
npm run build            # Production Next.js build (standalone output)
npm run db:migrate       # Create/apply Prisma SQLite migration
npm run db:seed          # Re-seed 5-week demo dataset
```

## Verification & Release Checklist

- Before committing code changes, run `npm test && npx tsc --noEmit && npm run build`.
- Whenever changing Prisma schema, generate a committed migration under `prisma/migrations/` and verify `npm run db:seed` succeeds cleanly.
- Keep `AGENTS.md` (including the Next.js managed blocks at the top) committed.
- For Docker deployments, see [Dockerfile](Dockerfile) and [docker-compose.yml](docker-compose.yml) (uses Next.js `standalone` output and persistent SQLite volume).

