import { PrismaClient } from "@prisma/client";
import {
  DEFAULT_CANCELLATION_REASONS,
  DEFAULT_COMPLEXITY_TIERS,
  DEFAULT_DELAY_REASONS,
  DEFAULT_PHYSICIANS,
  DEFAULT_ROOMS,
  DEFAULT_SUITE_SETTINGS,
} from "./defaults";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

/**
 * Ensures core configuration tables (settings, rooms, complexity tiers, cancellation reasons, physicians, delay reasons)
 * are initialized even on a fresh database.
 */
export async function ensureSuiteBootstrap() {
  const existingSettings = await prisma.suiteSettings.findUnique({
    where: { id: 1 },
  });

  if (!existingSettings) {
    await prisma.suiteSettings.create({
      data: DEFAULT_SUITE_SETTINGS,
    });
  }

  const roomCount = await prisma.room.count();
  if (roomCount === 0) {
    for (const room of DEFAULT_ROOMS) {
      await prisma.room.create({ data: room });
    }
  }

  const tierCount = await prisma.complexityTier.count();
  if (tierCount === 0) {
    for (const tier of DEFAULT_COMPLEXITY_TIERS) {
      await prisma.complexityTier.create({ data: tier });
    }
  }

  const reasonCount = await prisma.cancellationReason.count();
  if (reasonCount === 0) {
    for (const reason of DEFAULT_CANCELLATION_REASONS) {
      await prisma.cancellationReason.create({ data: reason });
    }
  }

  const physicianCount = await prisma.physician.count();
  if (physicianCount === 0) {
    for (const physician of DEFAULT_PHYSICIANS) {
      await prisma.physician.create({ data: physician });
    }
  }

  const delayReasonCount = await prisma.delayReason.count();
  if (delayReasonCount === 0) {
    for (const dr of DEFAULT_DELAY_REASONS) {
      await prisma.delayReason.create({ data: dr });
    }
  }
}
