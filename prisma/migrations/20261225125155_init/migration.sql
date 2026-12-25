-- CreateTable
CREATE TABLE "Room" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "dayEndedDate" TEXT
);

-- CreateTable
CREATE TABLE "ComplexityTier" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "defaultBlockMinutes" INTEGER NOT NULL,
    "colorHex" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0
);

-- CreateTable
CREATE TABLE "CancellationReason" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "label" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0
);

-- CreateTable
CREATE TABLE "ProcedureCase" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "caseCode" TEXT NOT NULL,
    "operationalDate" TEXT NOT NULL,
    "roomId" TEXT NOT NULL,
    "complexityTierId" TEXT NOT NULL,
    "isFirstCaseOfDay" BOOLEAN NOT NULL DEFAULT false,
    "scheduledStartOverride" TEXT,
    "scheduledBlockMinutes" INTEGER NOT NULL,
    "wheelsInAt" DATETIME NOT NULL,
    "scopeInAt" DATETIME,
    "scopeOutAt" DATETIME,
    "wheelsOutAt" DATETIME,
    "turnoverMinutes" REAL,
    "status" TEXT NOT NULL,
    "complicationPneumothorax" BOOLEAN NOT NULL DEFAULT false,
    "bleedingNashvilleGrade" INTEGER,
    "sedationUnplannedIntubation" BOOLEAN NOT NULL DEFAULT false,
    "sedationReversalAgentUsed" BOOLEAN NOT NULL DEFAULT false,
    "unplannedEscalationAdmission" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ProcedureCase_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ProcedureCase_complexityTierId_fkey" FOREIGN KEY ("complexityTierId") REFERENCES "ComplexityTier" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "CancellationEvent" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "operationalDate" TEXT NOT NULL,
    "reasonId" TEXT NOT NULL,
    "complexityTierId" TEXT,
    "loggedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CancellationEvent_reasonId_fkey" FOREIGN KEY ("reasonId") REFERENCES "CancellationReason" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "CancellationEvent_complexityTierId_fkey" FOREIGN KEY ("complexityTierId") REFERENCES "ComplexityTier" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "SuiteSettings" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT DEFAULT 1,
    "suiteName" TEXT NOT NULL DEFAULT 'Bronchoscopy Suite',
    "operationalStartTime" TEXT NOT NULL DEFAULT '07:30',
    "operationalEndTime" TEXT NOT NULL DEFAULT '16:30',
    "operationalDaysJson" TEXT NOT NULL DEFAULT '[1,2,3,4,5]',
    "defaultFirstCaseTime" TEXT NOT NULL DEFAULT '08:30',
    "fcotsMilestone" TEXT NOT NULL DEFAULT 'WHEELS_IN',
    "fcotsGraceMinutes" INTEGER NOT NULL DEFAULT 0,
    "maxTurnoverMinutes" INTEGER NOT NULL DEFAULT 120,
    "adminPin" TEXT DEFAULT '1234',
    "metricGoalsJson" TEXT NOT NULL
);

-- CreateIndex
CREATE INDEX "ProcedureCase_operationalDate_idx" ON "ProcedureCase"("operationalDate");

-- CreateIndex
CREATE INDEX "ProcedureCase_roomId_operationalDate_idx" ON "ProcedureCase"("roomId", "operationalDate");

-- CreateIndex
CREATE INDEX "CancellationEvent_operationalDate_idx" ON "CancellationEvent"("operationalDate");
