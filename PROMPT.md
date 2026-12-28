/plan

# Goal
Build **BronchDash**, a full-stack, zero-patient-PHI web application for tracking and displaying operational and quality metrics for a bronchoscopy suite. The system minimizes pre-procedure-day setup by generating procedural data on the fly through a touch-first tablet interface (`/logger`), powers a real-time charge-nurse/pre-op room wallboard (`/live`), feeds a customizable wall-mounted "Report Card" TV dashboard (`/report-card`) showing **last week's performance** and **monthly trends**, and provides a PIN-protected admin console (`/settings`, `/settings/cases`, `/settings/report`) for suite customization, physician room monitoring, executive PDF reporting, and SQLite backup/restore.

---

# Strict Constraints (Non-Negotiable)
1. **Zero Patient PHI (Protected Health Information):**
   - The application MUST NEVER collect, store, log, display, or transmit any patient PHI.
   - Explicitly forbid fields for patient name, MRN, date of birth, age, sex, address, or open free-text clinical notes where staff might inadvertently type patient details (enforced via `zod` `.strict()` schemas on all API endpoints).
   - Identify cases strictly by anonymous sequential/ephemeral tokens (e.g., `RM1-001` per day or internal UUIDs).
   - **Attending Physician Privacy Boundary:** Attending physician assignments are tracked strictly for internal room monitoring on `/logger`, `/live` (Staff View default), `/settings`, `/settings/cases`, admin CSV exports, and opt-in admin views (`/settings/report`). Physician names, physician metrics, and `Physician in Room` (`MD In`) timestamps MUST NEVER appear on the wall-mounted TV Report Card (`/report-card`, `/api/report-card`, or embedded TV Playlist mode).
2. **Zero External Data Leakage:**
   - All data persists locally in an embedded SQLite database (`prisma/dev.db` locally, `/data/bronchdash.db` in Docker) with zero third-party analytics, telemetry, external font CDNs, or cloud API calls.
3. **Minimal Pre-Day Entry:**
   - Staff must NOT be required to upload or manually type a daily schedule before the day begins.
   - Scheduled block times, first-case target start times, and operational room hours derive from configurable defaults (with optional 1-tap overrides at case start).
4. **Gloved-Hand / Tablet-First Ergonomics:**
   - The live data-entry dashboard requires zero keyboard typing during routine clinical workflow. All primary actions use oversized touch buttons (minimum `64px` height, generous spacing, high contrast, immediate visual confirmation, Undo/Time-Adjust safeguards, a touch time keypad for manual milestone edits, Room-Locked Tablet Mode, and an Offline Tap Queue).

---

# Tech Stack & Deployment Architecture
- **Framework:** Next.js 16 (App Router, `output: "standalone"`) with TypeScript and Tailwind CSS v4
- **Database:** SQLite via Prisma 6 for zero-config local persistence and clean schema migrations
- **Validation:** Zod `.strict()` schemas on all API inputs
- **Charts:** Recharts (responsive SVG bar, line, area, and donut charts for TV legibility)
- **Live Updates:** Automatic polling (5s on `/live`, 15s on `/logger`, configurable `15s`/`30s`/`60s`/Off on `/report-card`)
- **Deployment:** Multi-stage `Dockerfile` (with isolated Prisma CLI stage for runtime migrations), `docker-compose.yml` (build from source), `docker-compose.ghcr.yml` (deploy from GHCR release images), `scripts/docker-entrypoint.sh` (automatic rolling pre-start SQLite backups in `/data/backups` + `prisma migrate deploy`), `GET /api/health`, and `.github/workflows/docker-publish.yml` (multi-arch `linux/amd64` + `linux/arm64` GHCR publishing on `v*.*.*` releases)
- **Testing:** Vitest for metrics & zero-PHI strict validation unit tests + end-to-end browser verification

---

# Application Views & Functional Specifications

## 0. Root Launchpad (`/`)
- Displays live suite status summary (Active Procedure Rooms, In Progress Now, Completed Today, Historical Cases Logged) and 4 direct workspace cards:
  1. **Live Room Logger** (`/logger`)
  2. **Today's Live Board** (`/live`)
  3. **TV Report Card** (`/report-card`)
  4. **Admin Settings** (`/settings`)

---

## 1. Live Touch-First Logging Dashboard (`/logger`)
Optimized for wall-mounted tablets and desktop browsers used by nurses and respiratory/bronchoscopy technicians inside or outside procedure rooms.

- **Room Switcher & Room-Locked Tablet Mode:**
  - Large tabs/pills at the top for each active room (e.g., `Bronch 1`, `Bronch 2`, `Pleural 3` — configurable in Settings), showing live room status badge (`Idle`, `In Room`, `Scope Active`, `Scope Out`, `Turnover`, `Day Ended`) and live ticking clock.
  - **Room-Locked Tablet Mode:** Pin a tablet to a single room via the **Lock Room** button or URL query params (`/logger?room=<room-slug-or-id>&lock=1`), persisted in `localStorage`. When locked, other room tabs are hidden; unlocking requires the Admin PIN (when PIN is enabled).
- **Offline Tap Queue (Lead-Lined Room Resilience):**
  - Automatically buffers taps (`Wheels In`, `Scope In`, `Scope Out`, `Context`, `Delay Tag`) in `localStorage` with exact captured timestamps whenever `navigator.onLine` is false or a network fetch fails.
  - Displays a high-visibility offline/queued banner with a manual **Sync Now** button and automatically replays queued taps in FIFO order when Wi-Fi reconnects.
- **On-the-Fly Case Workflow (State Machine per Room):**
  1. **Start Case Setup (1-Tap Selections):**
     - **Procedure Complexity Tier:** Large 1-tap buttons showing default scheduled block time and default sedation type (`Robot - 75m · GA`, `EBUS - 45m · Mod Sed`, `TBBx - 30m · Mod Sed`, `Airway - 15m · Mod Sed`). Selecting a tier auto-fills both its block duration and default sedation type.
     - **Optional Block Override:** 1-tap presets (`15m`, `30m`, `45m`, `60m`, `75m`, `90m`, `120m`).
     - **FCOTS Auto-Detection:** Automatically flags the room's **First Case of the Day** (`FCOTS Eligible - Target 08:30`) with a 1-tap scheduled start override if needed.
     - **Attending Physician Selector (Alphabetical):** 1-tap alphabetical attending buttons (pre-seeded: `Alnijoumi`, `Cohen`, `Debiane`, `Diaz`, `Kapadia`, `Kassab`, `Peralta`, `Simoff`) plus `Unassigned`. Selection is remembered per room across consecutive cases on the same day and can also be switched mid-case via a 1-tap badge.
     - **Case Context Pills (Zero-PHI):** Lightweight 1-tap operational tags for **Patient Class** (`Outpatient`, `Inpatient`), **Schedule Type** (`Scheduled` vs. `Add-On`), and **Anesthesia Type** (`Mod Sed`, `GA`), also editable mid-case.
  2. **One-Tap Milestone Buttons + Pre-Scope Gate + Touch Time Keypad:**
     - **Step 1: Wheels In** — Starts case, records `wheelsInAt`, evaluates FCOTS (Case #1) or closes the active Turnover Timer (Case #2+).
     - **Pre-Scope Milestones (Required Before Scope In):**
       - **Patient Ready (1st Time-Out Done):** Prominent emerald card highlighting `PATIENT READY · HH:MM` / `1st Time-Out Complete` once tapped.
       - **Physician in Room:** Records attending room arrival (`physicianInRoomAt`).
     - **Step 2: Scope In (Gated)** — Locked (both the primary `SCOPE IN` button and the `2. Scope In` keypad `Set Time` button, plus `409 Conflict` server-side) until **both** `Patient Ready` and `Physician in Room` are recorded. Records `scopeInAt` and displays live procedure duration timer vs. scheduled block time (progress bar turns amber at 85%, red if over 100%).
     - **Step 3: Scope Out** — Records `scopeOutAt` and locks Procedure Duration.
     - **Step 4: Wheels Out** — Opens a fast 1-tap **Case Close / Complication Check** modal (prominent green **"No Complications — Complete Case"** button plus oversized complication toggles). Records `wheelsOutAt`, completes the case, and starts the **Live Turnover Timer** (with an **End Room Day** / **Reopen** control to stop the turnover timer after the final case).
     - **Manual Time Keypad (`TimeKeypadModal`):** Every milestone (`Wheels In`, `Patient Ready`, `Physician in Room`, `Scope In`, `Scope Out`, `Wheels Out`) supports a touch keypad to enter an exact 24-hour time instead of tapping live or to edit an already-recorded timestamp mid-case if pressed late.
  3. **1-Tap Delay Reason Tagging (FCOTS & Long Turnovers):**
     - Automatically surfaces a contextual 1-tap **Delay Reason** strip when a first case starts late (`FCOTS Late`) or a room turnover exceeds the turnover target (also toggleable anytime via **Tag Delay**).
     - Pre-seeded delay reasons: `Pre-Op / Patient Late`, `Anesthesia Delay`, `Inpatient Transport`, `Room Turnover / Cleaning`, `Scope / Robot Setup`, `Attending Delay`, `Consent / Paperwork`.
  4. **Quick Complication Logging (During Active Case or at Wheels Out):**
     - **Pneumothorax** (toggle button)
     - **Significant Bleeding (Nashville Bleeding Scale):**
       - **Grade 3:** Short-term airway isolation ($< 20\text{ min}$) via selective intubation or balloon/bronchial blocker, or forces stopping early.
       - **Grade 4:** Prolonged isolation ($> 20\text{ min}$), new ICU admission, red-cell transfusion, or artery embolization.
     - **Sedation-Related Adverse Event:** Sub-toggles for **Unplanned Intubation** and **Reversal Agent Used**.
     - **Unplanned Escalation of Care:** Toggle for **Unplanned Hospital Admission / Higher Level of Care**.
  5. **Same-Day Cancellation / No-Show Logging:**
     - Dedicated button (`Log Cancellation / No-Show`) opening a 1-tap grid of customizable **Root Cause** buttons + optional Complexity Tier selection.
  6. **Safeguards & Quick Corrections:**
     - `Undo Last Tap` button and `Today (N)` Recent Cases drawer displaying physician, case context, and delay badges, with +/- minute timestamp adjusters and retroactive safety flag toggles.

---

## 2. Real-Time "Today's Suite Board" (`/live`)
Live operational wallboard for charge nurses, pre-op, and recovery teams (polls every 5 seconds with live ticking clocks).

- **Live Summary Strip:** Active Rooms (`X / Y`), Completed Today, Today's FCOTS, Median Turnover Today, Add-On Cases, and Cancellations.
- **Per-Room Live Cards:** Room name, live phase badge (`Idle / Ready`, `Wheels In · Prep`, `PATIENT READY`, `Scope Active`, `Scope Out · Recovery`, `Turning Over`, `Day Ended`), anonymous case code, complexity tier, attending physician, case context pills (`IP`, `Add-On`, `Mod Sed`/`GA`), ticking In-Room and Scope Elapsed clocks, block progress bar, active turnover clock (highlighted red when over goal), delay reason tag, and FCOTS status.
- **High-Visibility `PATIENT READY` Alert:** When a room is in prep and `Patient Ready` (1st Time-Out Done) is recorded, the room card highlights in emerald with a pulsing **`PATIENT READY`** badge and a solid-emerald **`PATIENT READY · 1st Time-Out Complete`** alert banner showing a live waiting clock and `Awaiting MD` / `MD In HH:MM`.
- **Staff View Default:** Standalone `/live` defaults directly to **Staff View** (attending physician & `MD In` visible without a Public View toggle or PIN). When embedded inside `/report-card` TV Playlist Auto-Rotation, it passes `?hidePhysicians=1` so physician data never appears on the TV display.

---

## 3. Customizable Large-Screen "Report Card" TV Dashboard (`/report-card`)
Designed for a `1920x1080` wall-mounted display **without scrolling**, strictly excluding all physician names and physician metrics.

- **Header:** Suite Name, Current Date/Time, Reporting Window labels (`Last Week: Mon–Sun` and `Monthly Trend: Rolling 4 Weeks`), Auto-Refresh toggle, optional TV Playlist slide indicator (`Slide 1/2`, Pause/Next), and PIN-protected **Customize** button.
- **PIN-Protected TV Dashboard Customizer (`DashboardCustomizeDrawer`):**
  - Requires the same Admin PIN (with no visible default PIN hint on the lock dialog) and persists configuration to `SuiteSettings.dashboardConfigJson`.
  - **Layout & Widgets:** Move/reorder cards within a row, move cards between Top and Bottom rows, adjust Bottom-row card widths (`Compact`, `Standard`, `Wide`), hide any card, and add optional widgets.
  - **Visualizations & Display Modes:** Switch KPI trend charts between **Bar**, **Line**, **Area**, or **Numbers Only**; switch Procedure Mix between **Stacked Bar**, **Donut Chart**, and **Horizontal Bars**; toggle Goal Target Lines and 4-Week Delta badges; switch themes (**Daylight**, **Dark TV**, **High-Contrast**); select Hero Timeframe (**Last Week** vs. **Rolling 4-Week**); toggle **Clean Kiosk Header**; set auto-refresh interval (`Off`, `15s`, `30s`, `60s`); or **Reset Defaults**.
  - **TV Playlist / Auto-Rotation Mode:** Optional automatic rotation (`30s`, `45s`, `60s`, `90s`) cycling between **Slide 1: Weekly Quality Report Card** and **Slide 2: Today's Live Rooms** (strictly embedded with zero physician names).
- **Available Widgets (7 Core + 3 Optional):**
  1. **First Case On-Time Starts (FCOTS):**
     $$\text{FCOTS (\%)} = \frac{\text{First cases with } \text{startTime} \le \text{scheduledFirstCaseTime} + \text{grace}}{\text{Total first cases}} \times 100$$
  2. **Room Turnover Time:** Median (primary) and Mean same-room, same-day `wheelsOutAt` → `wheelsInAt` minutes (excluding cross-day gaps and gaps $> \text{maxTurnoverMinutes}$).
  3. **Procedure Duration vs. Scheduled Block:** Average signed variance ($\text{scopeOutAt} - \text{scopeInAt} - \text{scheduledBlockMinutes}$) and `% Within Block`.
  4. **Suite Utilization Rate:**
     $$\text{Utilization (\%)} = \frac{\sum(\text{Room Occupied: wheelsIn to wheelsOut}) + \sum(\text{Valid Turnover Time})}{\text{Operational Days} \times \text{Active Rooms} \times \text{Daily Operational Minutes}} \times 100$$
  5. **Case Volume & Procedure Mix:** Last Week and Rolling 4-Week completed volume segmented by Complexity Tier (Stacked Bar / Donut / Horizontal Bars) + weekly volume sparkbar.
  6. **Same-Day Cancellations & No-Shows:**
     $$\text{Cancellation Rate (\%)} = \frac{\text{Cancellations}}{\text{Completed Cases + Cancellations}} \times 100$$
     with 4-week trend and **Top 3 Root Causes**.
  7. **Safety & Complication Rates Panel:** $(\text{Events} / \text{Completed Cases}) \times 100$ alongside raw `n` for Pneumothorax, Significant Bleeding (Nashville Grade 3, Grade 4, combined), Sedation Events (Unplanned Intubation, Reversal Agent, combined), and Unplanned Escalation of Care.
  8. **Room-by-Room Activity** *(Optional)*: Completed cases and median turnover per procedure room (room-only, zero physicians).
  9. **4-Week Executive Scorecard** *(Optional)*: Compact side-by-side weekly table of all core operational KPIs.
  10. **Top Delay Drivers** *(Optional)*: Ranked root causes of late first-case starts and long turnovers with FCOTS vs. Turnover counts.

---

## 4. Admin Console (`/settings`, `/settings/cases`, `/settings/report`)
Protected by a local Admin PIN (default `1234`, toggleable). The lock screen must NOT display a descriptive subtitle or default PIN (`1234`) hint, and includes a **Change PIN Code** flow (`POST /api/settings/change-pin`) requiring current PIN verification plus a 4–8 digit new PIN and confirmation.

### 4a. Suite Configuration (`/settings`)
- **Suite & Operational Configuration:** Suite name, operational days & hours (`07:30`–`16:30`), default FCOTS time (`08:30`), FCOTS milestone (`Wheels In` vs. `Scope In`), grace minutes, max valid turnover cap, and PIN protection toggle.
- **Metric Goals & Alert Thresholds:** Target (`Green`) and Warning (`Amber`) thresholds for all KPIs and complication rates.
- **CRUD Managers:**
  - **Procedure Rooms** (add, rename, reorder, activate/deactivate)
  - **Attending Physicians** (alphabetical roster; pre-seeded: `Alnijoumi`, `Cohen`, `Debiane`, `Diaz`, `Kapadia`, `Kassab`, `Peralta`, `Simoff`; admin/logger only)
  - **Procedure Complexity Tiers** (`Robot 75m · GA`, `EBUS 45m · Mod Sed`, `TBBx 30m · Mod Sed`, `Airway 15m · Mod Sed` with configurable default sedation type and hex colors)
  - **Same-Day Cancellation / No-Show Reasons**
  - **Start & Turnover Delay Reasons** (with `BOTH` / `FCOTS` / `TURNOVER` category)
- **Exports, Backup & Reset:**
  - **De-Identified CSV Exports:** Cases CSV (including `physician`, `patient_class`, `is_add_on`, `anesthesia_type`, `delay_reason`), Cancellations CSV, and Rolling 8-Week KPI Summary CSV.
  - **One-Click SQLite Backup & Restore:** Download atomic `.db` snapshots (`VACUUM INTO`) and upload/restore `.db` files with SQLite header & schema validation plus automatic pre-restore safety backup.
  - **Demo Seed Utility:** Load/reset a realistic 5-week de-identified dataset.
  - **Delete Database & Start Fresh:** `CLEAR_RECORDS` (wipe cases/cancellations, keep suite config) or `FACTORY_RESET` (wipe all tables and re-bootstrap clean defaults), gated behind typed `DELETE` confirmation.

### 4b. Case Log Manager & Physician Room Monitoring (`/settings/cases`)
- **Cases Tab:** Filter by date range, room, complexity tier, physician, and complications-only; add forgotten/retroactive cases (`CaseEditorModal`) or modify any existing case's room, physician, tier, context pills, delay reason, timestamps, or complications (automatically recomputing room-day case codes, first-case flags, and turnovers).
- **Physician Room Monitoring Tab (Admin-Only):** Alphabetical summary table across filtered cases showing total cases, rooms worked (with per-room counts), FCOTS %, average block variance, % within block, and complications count.
- **Cancellations & Database Reset Tabs:** Manage historical cancellations and access database wipe/factory reset controls.

### 4c. Print-Ready Executive PDF Report (`/settings/report`)
- Clean `@media print` executive report with 1-click **Print / Save as PDF**, selectable date ranges (`Last Week`, `Rolling 4 Weeks`, `Last 90 Days`, `Year to Date`, `Custom`), Core KPIs vs. Targets, Procedure Mix & Room Activity, Case Context Breakdown (`OP`/`IP`, `Add-On`, `Mod Sed`/`GA`), Top Delay Drivers, Cancellations, Clinical Safety & Complication Rates, and an optional toggleable **Admin-Only Physician Summary** section.

---

# Core Data Model (Prisma Schema)

```prisma
model Room {
  id           String          @id @default(cuid())
  name         String
  isActive     Boolean         @default(true)
  sortOrder    Int             @default(0)
  dayEndedDate String?         // YYYY-MM-DD when staff explicitly marks End of Day
  cases        ProcedureCase[]
}

model ComplexityTier {
  id                    String              @id @default(cuid())
  name                  String
  defaultBlockMinutes   Int
  defaultAnesthesiaType String              @default("MOD_SED") // "MOD_SED" | "GA"
  colorHex              String
  isActive              Boolean             @default(true)
  sortOrder             Int                 @default(0)
  cases                 ProcedureCase[]
  cancellations         CancellationEvent[]
}

model CancellationReason {
  id            String              @id @default(cuid())
  label         String
  isActive      Boolean             @default(true)
  sortOrder     Int                 @default(0)
  cancellations CancellationEvent[]
}

model Physician {
  id        String          @id @default(cuid())
  name      String
  isActive  Boolean         @default(true)
  sortOrder Int             @default(0)
  cases     ProcedureCase[]
}

model DelayReason {
  id        String          @id @default(cuid())
  label     String
  category  String          @default("BOTH") // "BOTH" | "FCOTS" | "TURNOVER"
  isActive  Boolean         @default(true)
  sortOrder Int             @default(0)
  cases     ProcedureCase[]
}

model ProcedureCase {
  id                           String         @id @default(cuid())
  caseCode                     String         // Anonymous daily token e.g. "RM1-001"
  operationalDate              String         // YYYY-MM-DD (local suite date)
  roomId                       String
  room                         Room           @relation(fields: [roomId], references: [id])
  complexityTierId             String
  complexityTier               ComplexityTier @relation(fields: [complexityTierId], references: [id])
  physicianId                  String?
  physician                    Physician?     @relation(fields: [physicianId], references: [id])
  // Case context pills (zero patient PHI)
  patientClass                 String         @default("OUTPATIENT") // "OUTPATIENT" | "INPATIENT"
  isAddOn                      Boolean        @default(false)
  anesthesiaType               String         @default("MOD_SED")    // "MOD_SED" | "GA"
  // Delay reason tagging for late FCOTS or long turnovers
  delayReasonId                String?
  delayReason                  DelayReason?   @relation(fields: [delayReasonId], references: [id])
  isFirstCaseOfDay             Boolean        @default(false)
  scheduledStartOverride       String?        // Optional HH:mm override for FCOTS
  scheduledBlockMinutes        Int
  wheelsInAt                   DateTime
  patientReadyAt               DateTime?      // 1st Time-Out Done
  physicianInRoomAt            DateTime?      // Attending arrival
  scopeInAt                    DateTime?
  scopeOutAt                   DateTime?
  wheelsOutAt                  DateTime?
  turnoverMinutes              Float?         // Computed from prior case wheelsOutAt -> this wheelsInAt
  status                       String         // "IN_ROOM" | "SCOPE_ACTIVE" | "SCOPE_OUT" | "COMPLETED"
  // Complication flags (structured booleans/grades only — zero free text, zero patient PHI)
  complicationPneumothorax     Boolean        @default(false)
  bleedingNashvilleGrade       Int?           // null | 3 | 4
  sedationUnplannedIntubation  Boolean        @default(false)
  sedationReversalAgentUsed    Boolean        @default(false)
  unplannedEscalationAdmission Boolean        @default(false)
  createdAt                    DateTime       @default(now())

  @@index([operationalDate])
  @@index([roomId, operationalDate])
  @@index([physicianId])
  @@index([delayReasonId])
}

model CancellationEvent {
  id               String             @id @default(cuid())
  operationalDate  String             // YYYY-MM-DD
  reasonId         String
  reason           CancellationReason @relation(fields: [reasonId], references: [id])
  complexityTierId String?
  complexityTier   ComplexityTier?    @relation(fields: [complexityTierId], references: [id])
  loggedAt         DateTime           @default(now())

  @@index([operationalDate])
}

model SuiteSettings {
  id                   Int     @id @default(1)
  suiteName            String  @default("Bronchoscopy Suite")
  operationalStartTime String  @default("07:30")
  operationalEndTime   String  @default("16:30")
  operationalDaysJson  String  @default("[1,2,3,4,5]") // Mon-Fri (1=Mon..7=Sun)
  defaultFirstCaseTime String  @default("08:30")
  fcotsMilestone       String  @default("WHEELS_IN")   // "WHEELS_IN" | "SCOPE_IN"
  fcotsGraceMinutes    Int     @default(0)
  maxTurnoverMinutes   Int     @default(120)
  adminPin             String? @default("1234")
  metricGoalsJson      String  // JSON map of target & warning thresholds per KPI
  dashboardConfigJson  String? // JSON layout, visibility, chart styles, and TV playlist config
}
```

---

# Verification & Definition of Done
1. **Zero-PHI & Privacy Audit:** Verify no database column, API schema (`zod` `.strict()`), or UI input accepts free-text clinical notes or patient-identifying attributes, and verify zero physician data is exposed on `/report-card` or `/api/report-card`.
2. **Unit Tests (`npm test`):** Run Vitest unit tests (`src/lib/metrics.test.ts` and `src/lib/validation.test.ts`) verifying FCOTS, Room Turnover, Procedure Duration vs. Block, Suite Utilization, Cancellation Rate, Complication Rates, Delay Drivers, Case Context, and strict zero-PHI rejection.
3. **Typecheck & Build (`npx tsc --noEmit && npm run build`):** Zero TypeScript or Next.js build errors.
4. **End-to-End Browser Verification:**
   - `/`: Verify 4 workspace cards including Live Suite Board.
   - `/logger`: Verify alphabetical physician selector, case context pills, manual time keypad across all 4 milestones, 1-tap delay reason tagging, Room-Locked Tablet Mode + PIN unlock, offline tap queue banner, complications, cancellations, and undo.
   - `/live`: Verify real-time room status cards, public view hiding attending names, and PIN-gated Staff View toggle.
   - `/report-card` (`1920x1080`): Verify zero overflow, zero physician names, PIN-protected Customize drawer (reorder, move rows, hide/add widgets including Delay Drivers & Room Activity, chart/mix styles, dark/high-contrast themes, TV Playlist auto-rotation to Live Suite slide, and reset to defaults).
   - `/settings`, `/settings/cases`, `/settings/report`: Verify clean lock screen (no `1234` hint) + Change PIN flow, Delay Reasons & Physician CRUD, Case Log editing, Physician Room Monitoring tab, SQLite Backup & Restore, Database Reset, and print-ready Executive PDF Report.