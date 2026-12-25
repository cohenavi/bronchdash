import { describe, expect, it } from "vitest";
import {
  adminCreateCaseSchema,
  adminResetDatabaseSchema,
  adminUpdateCaseSchema,
  changePinSchema,
  createCancellationSchema,
  createCaseSchema,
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
    { physicianName: "Dr. Smith" },
    { staffId: "RN-442" },
    { notes: "Patient had mild hypoxia" },
    { clinicalNotes: "Right upper lobe biopsy" },
  ];

  it("rejects any unexpected or PHI field on createCaseSchema", () => {
    const base = { roomId: "rm1", complexityTierId: "ebus" };
    expect(createCaseSchema.safeParse(base).success).toBe(true);
    for (const extra of forbiddenPhiFields) {
      expect(createCaseSchema.safeParse({ ...base, ...extra }).success).toBe(false);
    }
  });

  it("rejects any unexpected or PHI field on updateCaseSchema", () => {
    const base = { action: "WHEELS_OUT", bleedingNashvilleGrade: 3 };
    expect(updateCaseSchema.safeParse(base).success).toBe(true);
    for (const extra of forbiddenPhiFields) {
      expect(updateCaseSchema.safeParse({ ...base, ...extra }).success).toBe(false);
    }
  });

  it("rejects any unexpected or PHI field on createCancellationSchema", () => {
    const base = { reasonId: "r1" };
    expect(createCancellationSchema.safeParse(base).success).toBe(true);
    for (const extra of forbiddenPhiFields) {
      expect(createCancellationSchema.safeParse({ ...base, ...extra }).success).toBe(
        false
      );
    }
  });

  it("rejects any unexpected or PHI field on admin case create/update, changePin, and reset schemas", () => {
    const validCreate = {
      operationalDate: "2026-12-20",
      roomId: "rm1",
      complexityTierId: "ebus",
      scheduledBlockMinutes: 45,
      wheelsInAt: "2026-12-20T08:30:00.000Z",
    };
    expect(adminCreateCaseSchema.safeParse(validCreate).success).toBe(true);
    expect(
      adminUpdateCaseSchema.safeParse({ scheduledBlockMinutes: 60 }).success
    ).toBe(true);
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
});
