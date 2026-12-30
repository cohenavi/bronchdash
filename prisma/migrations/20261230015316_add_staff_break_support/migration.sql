-- AlterTable
ALTER TABLE "Room" ADD COLUMN "breakDate" TEXT;
ALTER TABLE "Room" ADD COLUMN "breakPrecedingCaseId" TEXT;
ALTER TABLE "Room" ADD COLUMN "breakStartedAt" DATETIME;

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_ProcedureCase" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "caseCode" TEXT NOT NULL,
    "operationalDate" TEXT NOT NULL,
    "roomId" TEXT NOT NULL,
    "complexityTierId" TEXT NOT NULL,
    "physicianId" TEXT,
    "patientClass" TEXT NOT NULL DEFAULT 'OUTPATIENT',
    "isAddOn" BOOLEAN NOT NULL DEFAULT false,
    "anesthesiaType" TEXT NOT NULL DEFAULT 'MOD_SED',
    "delayReasonId" TEXT,
    "isFirstCaseOfDay" BOOLEAN NOT NULL DEFAULT false,
    "scheduledStartOverride" TEXT,
    "scheduledBlockMinutes" INTEGER NOT NULL,
    "wheelsInAt" DATETIME NOT NULL,
    "patientReadyAt" DATETIME,
    "physicianInRoomAt" DATETIME,
    "scopeInAt" DATETIME,
    "scopeOutAt" DATETIME,
    "wheelsOutAt" DATETIME,
    "turnoverMinutes" REAL,
    "turnoverExcludedForBreak" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL,
    "complicationPneumothorax" BOOLEAN NOT NULL DEFAULT false,
    "bleedingNashvilleGrade" INTEGER,
    "sedationUnplannedIntubation" BOOLEAN NOT NULL DEFAULT false,
    "sedationReversalAgentUsed" BOOLEAN NOT NULL DEFAULT false,
    "unplannedEscalationAdmission" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ProcedureCase_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ProcedureCase_complexityTierId_fkey" FOREIGN KEY ("complexityTierId") REFERENCES "ComplexityTier" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ProcedureCase_physicianId_fkey" FOREIGN KEY ("physicianId") REFERENCES "Physician" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "ProcedureCase_delayReasonId_fkey" FOREIGN KEY ("delayReasonId") REFERENCES "DelayReason" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_ProcedureCase" ("anesthesiaType", "bleedingNashvilleGrade", "caseCode", "complexityTierId", "complicationPneumothorax", "createdAt", "delayReasonId", "id", "isAddOn", "isFirstCaseOfDay", "operationalDate", "patientClass", "patientReadyAt", "physicianId", "physicianInRoomAt", "roomId", "scheduledBlockMinutes", "scheduledStartOverride", "scopeInAt", "scopeOutAt", "sedationReversalAgentUsed", "sedationUnplannedIntubation", "status", "turnoverMinutes", "unplannedEscalationAdmission", "wheelsInAt", "wheelsOutAt") SELECT "anesthesiaType", "bleedingNashvilleGrade", "caseCode", "complexityTierId", "complicationPneumothorax", "createdAt", "delayReasonId", "id", "isAddOn", "isFirstCaseOfDay", "operationalDate", "patientClass", "patientReadyAt", "physicianId", "physicianInRoomAt", "roomId", "scheduledBlockMinutes", "scheduledStartOverride", "scopeInAt", "scopeOutAt", "sedationReversalAgentUsed", "sedationUnplannedIntubation", "status", "turnoverMinutes", "unplannedEscalationAdmission", "wheelsInAt", "wheelsOutAt" FROM "ProcedureCase";
DROP TABLE "ProcedureCase";
ALTER TABLE "new_ProcedureCase" RENAME TO "ProcedureCase";
CREATE INDEX "ProcedureCase_operationalDate_idx" ON "ProcedureCase"("operationalDate");
CREATE INDEX "ProcedureCase_roomId_operationalDate_idx" ON "ProcedureCase"("roomId", "operationalDate");
CREATE INDEX "ProcedureCase_physicianId_idx" ON "ProcedureCase"("physicianId");
CREATE INDEX "ProcedureCase_delayReasonId_idx" ON "ProcedureCase"("delayReasonId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
