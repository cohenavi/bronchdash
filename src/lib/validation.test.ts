import { describe, expect, it } from "vitest";
import { DEFAULT_DASHBOARD_CONFIG } from "./dashboard-config";
import { DEFAULT_METRIC_GOALS } from "./defaults";
import {
  adminCreateCaseSchema,
  adminResetDatabaseSchema,
  adminUpdateCaseSchema,
  changePinSchema,
  createCancellationSchema,
  createCaseSchema,
  createDelayReasonSchema,
  createPhysicianSchema,
  dashboardConfigSchema,
  importSuiteConfigSchema,
  updateCaseSchema,
} from "./validation";

describe("Zero-PHI strict Zod validation", () => {
  const forbiddenPhiFields: Array<Record<string, unknown>> = [
    { patientName: "Jane Doe" },
    { mrn: "1234567" },
    { dob: "1970-01-01" },
    { age: 64 },
    { sex: "F" },
    { address: "123 Main St" },
    { notes: "Patient had mild hypoxia" },
    { clinicalNotes: "Right upper lobe biopsy" },
  ];

  it("rejects any unexpected or patient PHI field on createCaseSchema while accepting context and delay fields", () => {
    const base = {
      roomId: "rm1",
      complexityTierId: "ebus",
      physicianId: "phy-1",
      patientClass: "INPATIENT" as const,
      isAddOn: true,
      anesthesiaType: "GA" as const,
      delayReasonId: "dr-1",
    };
    expect(createCaseSchema.safeParse(base).success).toBe(true);
    for (const extra of forbiddenPhiFields) {
      expect(createCaseSchema.safeParse({ ...base, ...extra }).success).toBe(false);
    }
  });

  it("rejects any unexpected or patient PHI field on updateCaseSchema", () => {
    const base = {
      action: "SET_CONTEXT" as const,
      patientClass: "INPATIENT" as const,
      isAddOn: true,
      anesthesiaType: "GA" as const,
      delayReasonId: "dr-2",
    };
    expect(updateCaseSchema.safeParse(base).success).toBe(true);
    expect(
      updateCaseSchema.safeParse({ ...base, anesthesiaType: "LOCAL" }).success
    ).toBe(true);
    expect(
      updateCaseSchema.safeParse({ ...base, patientClass: "ICU" }).success
    ).toBe(false);
    expect(
      updateCaseSchema.safeParse({ ...base, anesthesiaType: "MAC" }).success
    ).toBe(false);
    for (const extra of forbiddenPhiFields) {
      expect(updateCaseSchema.safeParse({ ...base, ...extra }).success).toBe(false);
    }
  });

  it("rejects any unexpected or patient PHI field on createCancellationSchema", () => {
    const base = { reasonId: "r1" };
    expect(createCancellationSchema.safeParse(base).success).toBe(true);
    for (const extra of forbiddenPhiFields) {
      expect(createCancellationSchema.safeParse({ ...base, ...extra }).success).toBe(
        false
      );
    }
  });

  it("validates physician/delay CRUD, dashboard config with playlist, changePin, and admin case schemas strictly", () => {
    const validCreate = {
      operationalDate: "2026-12-20",
      roomId: "rm1",
      complexityTierId: "ebus",
      physicianId: "phy-cohen",
      patientClass: "OUTPATIENT" as const,
      isAddOn: false,
      anesthesiaType: "MOD_SED" as const,
      delayReasonId: null,
      scheduledBlockMinutes: 45,
      wheelsInAt: "2026-12-20T08:30:00.000Z",
    };
    expect(adminCreateCaseSchema.safeParse(validCreate).success).toBe(true);
    expect(
      adminUpdateCaseSchema.safeParse({
        scheduledBlockMinutes: 60,
        physicianId: null,
        patientClass: "INPATIENT",
        isAddOn: true,
        anesthesiaType: "GA",
      }).success
    ).toBe(true);
    expect(createPhysicianSchema.safeParse({ name: "Cohen" }).success).toBe(true);
    expect(
      createDelayReasonSchema.safeParse({ label: "Anesthesia Delay", category: "BOTH" })
        .success
    ).toBe(true);
    expect(dashboardConfigSchema.safeParse(DEFAULT_DASHBOARD_CONFIG).success).toBe(true);
    expect(
      changePinSchema.safeParse({ currentPin: "1234", newPin: "5678" }).success
    ).toBe(true);
    expect(
      changePinSchema.safeParse({ currentPin: "1234", newPin: "12" }).success
    ).toBe(false);
    expect(
      adminResetDatabaseSchema.safeParse({
        mode: "CLEAR_RECORDS",
        confirm: "DELETE_ALL",
      }).success
    ).toBe(true);
    expect(
      adminResetDatabaseSchema.safeParse({
        mode: "CLEAR_RECORDS",
        confirm: "wrong",
      }).success
    ).toBe(false);

    for (const extra of forbiddenPhiFields) {
      expect(
        adminCreateCaseSchema.safeParse({ ...validCreate, ...extra }).success
      ).toBe(false);
      expect(
        adminUpdateCaseSchema.safeParse({ scheduledBlockMinutes: 60, ...extra })
          .success
      ).toBe(false);
      expect(
        changePinSchema.safeParse({ currentPin: "1234", newPin: "5678", ...extra })
          .success
      ).toBe(false);
    }
  });

  it("validates suite configuration import payload and rejects unexpected/PHI fields", () => {
    const validConfig = {
      schemaVersion: 1 as const,
      exportedAt: "2026-12-31T15:00:00.000Z",
      settings: {
        suiteName: "Bronchoscopy Suite",
        operationalStartTime: "07:30",
        operationalEndTime: "16:30",
        operationalDays: [1, 2, 3, 4, 5],
        defaultFirstCaseTime: "08:30",
        fcotsMilestone: "WHEELS_IN" as const,
        fcotsGraceMinutes: 0,
        maxTurnoverMinutes: 120,
        metricGoals: DEFAULT_METRIC_GOALS,
        dashboardConfig: DEFAULT_DASHBOARD_CONFIG,
      },
      rooms: [{ name: "Bronch 1", isActive: true, sortOrder: 0 }],
      physicians: [{ name: "Cohen", isActive: true, sortOrder: 0 }],
      complexityTiers: [
        {
          name: "Robot",
          defaultBlockMinutes: 75,
          defaultAnesthesiaType: "GA" as const,
          colorHex: "#0284c7",
          isActive: true,
          sortOrder: 0,
        },
        {
          name: "Airway",
          defaultBlockMinutes: 15,
          defaultAnesthesiaType: "LOCAL" as const,
          colorHex: "#475569",
          isActive: true,
          sortOrder: 1,
        },
      ],
      cancellationReasons: [{ label: "Patient No-Show", isActive: true, sortOrder: 0 }],
      delayReasons: [{ label: "Anesthesia Delay", category: "BOTH" as const, isActive: true, sortOrder: 0 }],
    };

    expect(importSuiteConfigSchema.safeParse(validConfig).success).toBe(true);
    expect(
      importSuiteConfigSchema.safeParse({
        ...validConfig,
        settings: { ...validConfig.settings, adminPin: "1234" },
      }).success
    ).toBe(false);

    for (const extra of forbiddenPhiFields) {
      expect(
        importSuiteConfigSchema.safeParse({ ...validConfig, ...extra }).success
      ).toBe(false);
    }
  });
});
