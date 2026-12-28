-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_ComplexityTier" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "defaultBlockMinutes" INTEGER NOT NULL,
    "defaultAnesthesiaType" TEXT NOT NULL DEFAULT 'MOD_SED',
    "colorHex" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0
);
INSERT INTO "new_ComplexityTier" ("colorHex", "defaultBlockMinutes", "id", "isActive", "name", "sortOrder") SELECT "colorHex", "defaultBlockMinutes", "id", "isActive", "name", "sortOrder" FROM "ComplexityTier";
DROP TABLE "ComplexityTier";
ALTER TABLE "new_ComplexityTier" RENAME TO "ComplexityTier";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- Set Robot complexity tier default sedation to GA and normalize legacy ICU/MAC values
UPDATE "ComplexityTier" SET "defaultAnesthesiaType" = 'GA' WHERE LOWER("name") = 'robot';
UPDATE "ProcedureCase" SET "patientClass" = 'INPATIENT' WHERE "patientClass" = 'ICU';
UPDATE "ProcedureCase" SET "anesthesiaType" = 'MOD_SED' WHERE "anesthesiaType" = 'MAC';
