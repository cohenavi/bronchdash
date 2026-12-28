# BronchDash ToDo

## Planned Metrics & Workflow Enhancements

- [ ] **Additional Procedure Milestones & Metrics (`Patient Ready` & `Physician in Room`)**
  - Implementation of additional metrics to monitor including:
    - **Patient Ready** — occurs after `Wheels In` once the first time-out is completed (`patientReadyAt`).
    - **Physician in Room** — records when the attending physician enters the procedure room (`physicianInRoomAt`).
  - **Planned Touchpoints:**
    - Add optional `patientReadyAt` and `physicianInRoomAt` timestamps to `ProcedureCase` (Prisma schema + SQLite migration, strict Zod validation, zero patient PHI).
    - Add 1-tap buttons + touch time keypad support on `/logger` (and retroactive editing in `/settings/cases`).
    - Compute derived operational intervals:
      - `Wheels In → Patient Ready` (rooming & initial time-out prep duration)
      - `Patient Ready → Physician in Room` (physician arrival / wait gap)
      - `Physician in Room → Scope In` (physician-to-scope prep time)
    - Surface live status on `/live` and include in Admin Physician Room Monitoring (`/settings/cases`), Executive PDF Report (`/settings/report`), and CSV exports (keeping physician-specific metrics off `/report-card`).
