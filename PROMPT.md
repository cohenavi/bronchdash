/plan

# Goal
Build a full-stack, zero-PHI web application for tracking and displaying operational and quality metrics for a bronchoscopy suite. The system must minimize pre-procedure-day setup by generating procedural data on the fly through a touch-first tablet interface, while automatically feeding a wall-mounted "Report Card" TV dashboard showing **last week's performance** and **monthly trends**, backed by a customizable admin configuration panel.

---

# Strict Constraints (Non-Negotiable)
1. **Zero PHI (Protected Health Information):**
   - The application MUST NEVER collect, store, log, display, or transmit any PHI.
   - Explicitly forbid fields for patient name, MRN, date of birth, age, sex, address, physician/staff personal identifiers, or open free-text clinical notes where staff might inadvertently type patient details.
   - Identify cases strictly by anonymous sequential/ephemeral tokens (e.g., `RM1-001` per day or internal UUIDs).
2. **Zero External Data Leakage:**
   - All data must persist locally in an embedded database (SQLite) with no third-party analytics, telemetry, or external cloud API calls.
3. **Minimal Pre-Day Entry:**
   - Staff must NOT be required to upload or manually type a daily schedule before the day begins.
   - Scheduled block times, first-case target start times, and operational room hours must derive from configurable defaults (with optional 1-tap overrides at case start).
4. **Gloved-Hand / Tablet-First Ergonomics:**
   - The live data-entry dashboard must require zero keyboard typing during routine clinical workflow. All primary actions must be oversized touch buttons (minimum `64px` height, generous spacing, high contrast, immediate visual confirmation, and an Undo/Time-Adjust safeguard for accidental taps).

---

# Recommended Tech Stack & Architecture
- **Framework:** Next.js (App Router) with TypeScript and Tailwind CSS
- **Database:** SQLite via Prisma (or Drizzle ORM) for zero-config local persistence and clean schema migrations
- **Charts:** Recharts (responsive, clean SVG charts for TV legibility)
- **Live Updates:** Polling (every 15 seconds) or Server-Sent Events (SSE) so the Report Card TV view updates automatically without manual refresh
- **Testing:** Vitest for metric calculation unit tests + `/browser` visual and workflow verification

---

# Application Views & Functional Specifications

## 1. Live Touch-First Logging Dashboard (`/logger`)
Optimized for wall-mounted tablets and desktop browsers used by nurses and respiratory/bronchoscopy technicians inside or outside procedure rooms.

- **Room Switcher:** Large tabs/pills at the top for each active room (e.g., `Bronch 1`, `Bronch 2`, `Pleeural 3` — configurable in Settings), showing live room status badge (`Idle`, `In Room`, `Scope Active`, `Turnover`).
- **On-the-Fly Case Workflow (State Machine per Room):**
  1. **Start Case / Complexity Selection:**
     - Display large 1-tap buttons for each configured **Procedure Complexity** tier (showing its default scheduled block time, e.g., `Robot - 75m`, `EBUS - 45m`, `TBBx - 30m` `Airway - 15m`,).
     - Auto-detect whether this is the room's **First Case of the Day** (displays an "FCOTS Eligible - Target 08:30" badge, with a 1-tap override button if the room's first case had a later scheduled start time).
     - Optional 1-tap override for scheduled block duration (e.g., `30m`, `45m`, `60m`, `90m`, `120m`) if a specific case differs from the tier default.
  2. **One-Tap Milestone Buttons (Sequential with Live Timers):**
     - **Step 1: Wheels In** — Starts case, records `wheelsInAt`. If Case #1 in the room, evaluates FCOTS immediately. If Case #2+, automatically closes the active Turnover Timer and records Room Turnover Time.
     - **Step 2: Scope In** — Records `scopeInAt` and displays live procedure duration timer vs. scheduled block time (progress bar turns amber near block limit, red if over).
     - **Step 3: Scope Out** — Records `scopeOutAt` and locks Procedure Duration.
     - **Step 4: Wheels Out** — Opens a fast 1-tap **Case Close / Complication Check** modal (default prominent green button: **"No Complications — Complete Case"**; plus oversized buttons to flag any complication before closing). Upon confirmation, records `wheelsOutAt`, completes the case, and starts a visible **Live Turnover Timer** on the room card until the next case's `Wheels In` (or end of day).
  3. **Quick Complication Logging (Accessible Anytime During Active Case or at Wheels Out):**
     - **Pneumothorax** (toggle button)
     - **Significant Bleeding (Nashville Bleeding Scale):**
       - **Grade 3:** Short-term airway isolation ($< 20\text{ min}$) via selective intubation or balloon/bronchial blocker, or forces stopping early.
       - **Grade 4:** Prolonged isolation ($> 20\text{ min}$), new ICU admission, red-cell transfusion, or artery embolization.
       *(Include concise tooltip/sub-label text directly on the button so staff can verify criteria in 2 seconds.)*
     - **Sedation-Related Adverse Event:** Sub-toggles for **Unplanned Intubation** and **Reversal Agent Used**.
     - **Unplanned Escalation of Care:** Toggle for **Unplanned Hospital Admission / Higher Level of Care**.
  4. **Same-Day Cancellation / No-Show Logging:**
     - Dedicated high-visibility button (`Log Same-Day Cancellation / No-Show`) available on the main logger screen.
     - Opens a 1-tap grid of customizable **Root Cause** buttons (e.g., `Patient No-Show`, `NPO Violation`, `Anticoagulation Not Held`, `Acute Medical Instability`, `Equipment / Room Issue`, `Staffing / Scheduling`) + optional Complexity Tier selection.
  5. **Safeguards & Quick Corrections:**
     - `Undo Last Tap` button (visible for accidental triggers) and a compact `Recent Cases Today` drawer allowing timestamp adjustment (time-only, +/- minutes) or retroactive complication flagging for cases logged earlier the same day.

---

## 2. Large-Screen "Report Card" Dashboard (`/report-card`)
Designed for a 1080p/4K wall-mounted display in the bronchoscopy suite huddle area. Must fit cleanly on a `1920x1080` screen **without scrolling**, using high-contrast clinical styling readable from 10 to 15 feet away.

- **Header:** Suite Name, Current Date/Time, Reporting Window label (e.g., `Last Week: Mon–Sun` and `Monthly Trend: Rolling 4 Weeks / Current Month`), plus a subtle toggle for display mode (`Auto-Refresh On`).
- **Metric Cards Layout:** Each metric card must clearly display:
  1. **Last Week Value** (large hero figure) compared directly against the **Configured Goal** with clear status indicator (`Meeting Goal` green, `Warning` amber, `Needs Attention` red).
  2. **Monthly Trend** (4-week sparkline / trend bar chart + directional delta comparing Last Week vs. Prior 4-Week Average).
- **Required Metrics & Exact Calculation Formulas:**
  1. **First Case On-Time Starts (FCOTS):**
     $$\text{FCOTS (\%)} = \frac{\text{First cases with } \text{startTime} \le \text{scheduledFirstCaseTime}}{\text{Total first cases}} \times 100$$
     *(Allow Settings to configure whether FCOTS measures `wheelsInAt` or `scopeInAt`, defaulting to `wheelsInAt` with configurable grace minutes, default `0`.)*
  2. **Room Turnover Time:**
     - Elapsed minutes from Case $N$ `wheelsOutAt` to Case $N+1$ `wheelsInAt` within the same room on the same operational day.
     - Display **Median** (primary, resilient to outliers) and **Mean** minutes, plus monthly trend.
     - Exclude cross-day gaps and ignore anomalous gaps if a room had an intentional long afternoon gap (configurable cap, e.g., ignore turnovers $> 120\text{ min}$ or mark via "End of Day" button).
  3. **Procedure Duration (Scope-in to Scope-out vs. Scheduled Block Time):**
     - Actual duration $= \text{scopeOutAt} - \text{scopeInAt}$ (minutes).
     - Display **Average Variance vs. Scheduled Block Time** (e.g., `-4.2 min` under block or `+6.5 min` over block) and **% of Cases Completed Within Block Time**, plus monthly trend.
  4. **Suite Utilization Rate:**
     $$\text{Utilization (\%)} = \frac{\sum(\text{Room Occupied Time: wheelsIn to wheelsOut}) + \sum(\text{Valid Turnover Time})}{\text{Total Available Operational Minutes across Active Rooms}} \times 100$$
     *(Only count operational days where at least one room was active, or Monday–Friday per Settings.)*
  5. **Case Volume & Procedure Mix:**
     - Last Week total completed cases + Monthly total.
     - Visual breakdown (horizontal stacked bar or compact bar chart) segmented by **Procedure Complexity** tier.
  6. **Same-Day Cancellations & No-Shows:**
     $$\text{Cancellation Rate (\%)} = \frac{\text{Same-Day Cancellations + No-Shows}}{\text{Completed Cases + Same-Day Cancellations + No-Shows}} \times 100$$
     - Display Last Week rate, Monthly trend, and **Top 3 Root Causes** (ranked horizontal mini-bars).
  7. **Complication Rates Panel (Grouped Safety Card):**
     - Calculate each as $(\text{Events} / \text{Completed Cases}) \times 100$ (also display raw count `n` alongside `%` for clinical clarity):
       - **Pneumothorax Rate**
       - **Significant Bleeding Rate** (broken out by **Nashville Grade 3** and **Nashville Grade 4**, plus combined total)
       - **Sedation-Related Adverse Events** (combined rate with breakdown of **Unplanned Intubation** vs. **Reversal Agent Used**)
       - **Unplanned Escalation of Care** (hospital admission rate)

---

## 3. Customization & Admin Settings (`/settings`)
Protected by an optional lightweight local PIN (default `1234`, toggleable) to prevent accidental changes on clinical tablets.

- **Suite & Operational Configuration:**
  - Suite Display Name
  - Manage Rooms (add, rename, activate/deactivate rooms)
  - Operational Days (e.g., Mon–Fri) and Daily Operational Hours (e.g., `07:30` to `16:30`)
  - Default First Case Scheduled Start Time (e.g., `08:30`), FCOTS milestone trigger (`Wheels In` vs. `Scope In`), FCOTS grace period (minutes), and max valid turnover gap threshold (minutes)
- **Metric Goals & Alert Thresholds:**
  - Editable target (`Green`) and warning (`Amber`) thresholds for every KPI: FCOTS %, Turnover Time (min), Procedure Block Adherence %, Suite Utilization %, Same-Day Cancellation %, and each Complication Rate %.
- **Procedure Complexity Tiers (CRUD):**
  - Add, edit, reorder, archive, assign color badge, and set default scheduled block time (minutes).
  - Pre-seeded defaults:
    1. `Robot` (75 min)
    2. `EBUS` (45 min)
    3. `TBBx` (30 min)
	4. 'Airway' (15 min)	
- **Same-Day Cancellation / No-Show Reasons (CRUD):**
  - Add, edit, reorder, and archive root-cause buttons.
  - Pre-seeded defaults: `Patient No-Show`, `NPO Violation`, `Anticoagulation Not Held`, `Acute Medical Instability`, `Equipment / Technical Delay`, `Staffing / Room Availability`, `Patient Declined`.
- **De-Identified Data Export & Demo Seed Controls:**
  - Export de-identified CSV of case logs, cancellations, and weekly metric summaries for quality committee reviews.
  - Button to load/reset realistic 5-week de-identified sample data (clearly marked as demo/test utility).

---

# Core Data Model (Reference Schema)
Use this relational structure (no PHI columns anywhere):

```prisma
model Room {
  id        String   @id @default(cuid())
  name      String
  isActive  Boolean  @default(true)
  sortOrder Int      @default(0)
  cases     ProcedureCase[]
}

model ComplexityTier {
  id                  String   @id @default(cuid())
  name                String
  defaultBlockMinutes Int
  colorHex            String
  isActive            Boolean  @default(true)
  sortOrder           Int      @default(0)
  cases               ProcedureCase[]
  cancellations       CancellationEvent[]
}

model CancellationReason {
  id            String   @id @default(cuid())
  label         String
  isActive      Boolean  @default(true)
  sortOrder     Int      @default(0)
  cancellations CancellationEvent[]
}

model ProcedureCase {
  id                     String         @id @default(cuid())
  caseCode               String         // Anonymous daily token e.g. "RM1-001"
  operationalDate        String         // YYYY-MM-DD (local suite date)
  roomId                 String
  room                   Room           @relation(fields: [roomId], references: [id])
  complexityTierId       String
  complexityTier         ComplexityTier @relation(fields: [complexityTierId], references: [id])
  isFirstCaseOfDay       Boolean        @default(false)
  scheduledStartOverride String?        // Optional HH:mm override for FCOTS
  scheduledBlockMinutes  Int
  wheelsInAt             DateTime
  scopeInAt              DateTime?
  scopeOutAt             DateTime?
  wheelsOutAt            DateTime?
  turnoverMinutes        Float?         // Computed from prior case wheelsOutAt -> this wheelsInAt
  status                 String         // "IN_ROOM" | "SCOPE_ACTIVE" | "SCOPE_OUT" | "COMPLETED"
  // Complication flags (structured booleans only — zero free text)
  complicationPneumothorax      Boolean @default(false)
  bleedingNashvilleGrade        Int?    // null | 3 | 4
  sedationUnplannedIntubation   Boolean @default(false)
  sedationReversalAgentUsed     Boolean @default(false)
  unplannedEscalationAdmission  Boolean @default(false)
  createdAt              DateTime       @default(now())
}

model CancellationEvent {
  id               String             @id @default(cuid())
  operationalDate  String             // YYYY-MM-DD
  reasonId         String
  reason           CancellationReason @relation(fields: [reasonId], references: [id])
  complexityTierId String?
  complexityTier   ComplexityTier?    @relation(fields: [complexityTierId], references: [id])
  loggedAt         DateTime           @default(now())
}

model SuiteSettings {
  id                      Int     @id @default(1)
  suiteName               String  @default("Bronchoscopy Suite")
  operationalStartTime    String  @default("07:30")
  operationalEndTime      String  @default("16:30")
  operationalDaysJson     String  @default("[1,2,3,4,5]") // Mon-Fri
  defaultFirstCaseTime    String  @default("07:30")
  fcotsMilestone          String  @default("WHEELS_IN")   // "WHEELS_IN" | "SCOPE_IN"
  fcotsGraceMinutes       Int     @default(0)
  maxTurnoverMinutes      Int     @default(120)
  adminPin                String? @default("1234")
  metricGoalsJson         String  // JSON map of target & warning thresholds per KPI
}
```

---

# Implementation Milestones
1. **Scaffold & Schema:** Initialize the Next.js + TypeScript + Tailwind + SQLite/Prisma project, create migrations, and build a realistic 5-week de-identified seed script covering all 7 metric categories (including occasional complications and cancellations so every chart and alert state renders meaningfully).
2. **Metrics Engine:** Build a pure, well-tested server-side metrics calculation module (`src/lib/metrics.ts`) that computes Last Week aggregates, Monthly rolling trends (weekly buckets), and Goal status comparisons.
3. **API Routes:** Create clean REST API routes for live case state transitions, cancellations, report-card analytics, settings CRUD, and CSV export. Enforce strict Zod validation rejecting any unexpected fields.
4. **Build All 3 Views:**
   - `/logger` (Touch-first tablet dashboard with live timers, state machine, Nashville Grade 3/4 criteria labels, undo/edit-time, and 1-tap cancellations)
   - `/report-card` (No-scroll 1080p TV wallboard with Last Week vs. Goal cards, Monthly trend sparklines/charts, procedure mix, cancellation root causes, and safety/complication rates)
   - `/settings` (PIN-protected customization for metric goals, rooms, hours, complexity tiers, cancellation reasons, and CSV export)
5. **Root Navigation (`/`):** Clean launchpad letting staff immediately open **Live Room Logger (Tablet)**, **TV Report Card**, or **Admin Settings**.

---

# Verification & Definition of Done
Before marking the task complete, execute all of the following checks and fix any failures:
1. **Zero-PHI Audit:** Verify no database column, API schema, or UI input accepts free-text clinical notes or patient-identifying attributes.
2. **Unit Tests (`npm test`):** Write and run Vitest tests for `src/lib/metrics.ts` verifying:
   - FCOTS calculation with exact target match, grace period, late start, and scheduled start override
   - Room Turnover calculation (median/mean, exclusion of cross-day gaps and gaps exceeding `maxTurnoverMinutes`)
   - Procedure Duration variance vs. block time
   - Suite Utilization Rate across multi-room active hours
   - Cancellation rate denominator (`completed + cancellations`)
   - Complication rates (Pneumothorax, Nashville Grade 3 vs. Grade 4 bleeding, Sedation events, Unplanned escalation)
3. **End-to-End Browser Verification (`/browser`):**
   - Start the dev server with seeded 5-week data.
   - Verify `/logger` at tablet viewport (`1024x768`): walk through an entire case lifecycle (`Select Complexity` -> `Wheels In` -> `Scope In` -> `Scope Out` -> `Wheels Out` with a Grade 3 bleeding flag), verify Turnover Timer starts, and log a Same-Day Cancellation.
   - Verify `/report-card` at TV viewport (`1920x1080`): confirm zero horizontal/vertical overflow, clear contrast, Last Week vs. Goal badges, and Monthly trend charts populated accurately.
   - Verify `/settings`: edit a metric goal, add a custom cancellation reason and complexity tier, and confirm the new buttons immediately appear on `/logger` and thresholds immediately update on `/report-card`.