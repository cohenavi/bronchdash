import { NextResponse } from "next/server";
import { parseStrictBody, requireAdminPin } from "@/lib/api-utils";
import { parseDashboardConfig } from "@/lib/dashboard-config";
import { ensureSuiteBootstrap, prisma } from "@/lib/db";
import {
  normalizeAnesthesiaType,
  parseMetricGoals,
  parseOperationalDays,
} from "@/lib/defaults";
import { formatOperationalDate } from "@/lib/time";
import { importSuiteConfigSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

/**
 * GET /api/admin/config
 * Exports the entire suite configuration (settings, goals, TV layout, rooms,
 * attending physicians, complexity tiers, cancellation reasons, delay reasons)
 * as a Zero-PHI JSON file (excludes adminPin and all case/cancellation records).
 */
export async function GET() {
  const denied = await requireAdminPin();
  if (denied) return denied;

  await ensureSuiteBootstrap();

  const [
    settings,
    rooms,
    physicians,
    complexityTiers,
    cancellationReasons,
    delayReasons,
  ] = await Promise.all([
    prisma.suiteSettings.findUniqueOrThrow({ where: { id: 1 } }),
    prisma.room.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }),
    prisma.physician.findMany({ orderBy: [{ name: "asc" }] }),
    prisma.complexityTier.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    }),
    prisma.cancellationReason.findMany({
      orderBy: [{ sortOrder: "asc" }, { label: "asc" }],
    }),
    prisma.delayReason.findMany({
      orderBy: [{ sortOrder: "asc" }, { label: "asc" }],
    }),
  ]);

  const payload = {
    schemaVersion: 1 as const,
    exportedAt: new Date().toISOString(),
    settings: {
      suiteName: settings.suiteName,
      operationalStartTime: settings.operationalStartTime,
      operationalEndTime: settings.operationalEndTime,
      operationalDays: parseOperationalDays(settings.operationalDaysJson),
      defaultFirstCaseTime: settings.defaultFirstCaseTime,
      fcotsMilestone:
        settings.fcotsMilestone === "SCOPE_IN" ? "SCOPE_IN" : "WHEELS_IN",
      fcotsGraceMinutes: settings.fcotsGraceMinutes,
      maxTurnoverMinutes: settings.maxTurnoverMinutes,
      metricGoals: parseMetricGoals(settings.metricGoalsJson),
      dashboardConfig: parseDashboardConfig(settings.dashboardConfigJson),
    },
    rooms: rooms.map((r) => ({
      name: r.name,
      isActive: r.isActive,
      sortOrder: r.sortOrder,
    })),
    physicians: physicians.map((p) => ({
      name: p.name,
      isActive: p.isActive,
      sortOrder: p.sortOrder,
    })),
    complexityTiers: complexityTiers.map((t) => ({
      name: t.name,
      defaultBlockMinutes: t.defaultBlockMinutes,
      defaultAnesthesiaType: normalizeAnesthesiaType(t.defaultAnesthesiaType),
      colorHex: t.colorHex,
      isActive: t.isActive,
      sortOrder: t.sortOrder,
    })),
    cancellationReasons: cancellationReasons.map((r) => ({
      label: r.label,
      isActive: r.isActive,
      sortOrder: r.sortOrder,
    })),
    delayReasons: delayReasons.map((d) => ({
      label: d.label,
      category: d.category === "FCOTS" || d.category === "TURNOVER" ? d.category : "BOTH",
      isActive: d.isActive,
      sortOrder: d.sortOrder,
    })),
  };

  const today = formatOperationalDate(new Date());
  return new NextResponse(JSON.stringify(payload, null, 2) + "\n", {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="bronchdash-config-${today}.json"`,
      "Cache-Control": "no-store",
    },
  });
}

/**
 * POST /api/admin/config
 * Imports a previously saved suite configuration JSON file atomically.
 * Matches existing rooms/physicians/tiers/reasons by name/label (case-insensitive)
 * to preserve foreign keys on any existing cases; deletes unreferenced extras
 * (e.g. default items right after a Factory Reset) or archives referenced ones.
 */
export async function POST(request: Request) {
  const denied = await requireAdminPin();
  if (denied) return denied;

  await ensureSuiteBootstrap();

  const parsed = await parseStrictBody(request, importSuiteConfigSchema);
  if (parsed.error) return parsed.error;

  const cfg = parsed.data;

  const summary = await prisma.$transaction(async (tx) => {
    // 1. Update SuiteSettings (never overwrites adminPin)
    await tx.suiteSettings.update({
      where: { id: 1 },
      data: {
        suiteName: cfg.settings.suiteName,
        operationalStartTime: cfg.settings.operationalStartTime,
        operationalEndTime: cfg.settings.operationalEndTime,
        operationalDaysJson: JSON.stringify(
          Array.from(new Set(cfg.settings.operationalDays)).sort((a, b) => a - b)
        ),
        defaultFirstCaseTime: cfg.settings.defaultFirstCaseTime,
        fcotsMilestone: cfg.settings.fcotsMilestone,
        fcotsGraceMinutes: cfg.settings.fcotsGraceMinutes,
        maxTurnoverMinutes: cfg.settings.maxTurnoverMinutes,
        metricGoalsJson: JSON.stringify(cfg.settings.metricGoals),
        ...(cfg.settings.dashboardConfig
          ? { dashboardConfigJson: JSON.stringify(cfg.settings.dashboardConfig) }
          : {}),
      },
    });

    // 2. Sync Rooms
    const existingRooms = await tx.room.findMany({
      include: { _count: { select: { cases: true } } },
    });
    const matchedRoomIds = new Set<string>();
    for (let i = 0; i < cfg.rooms.length; i++) {
      const item = cfg.rooms[i];
      const match = existingRooms.find(
        (r) =>
          !matchedRoomIds.has(r.id) &&
          r.name.toLowerCase() === item.name.toLowerCase()
      );
      if (match) {
        matchedRoomIds.add(match.id);
        await tx.room.update({
          where: { id: match.id },
          data: {
            name: item.name,
            isActive: item.isActive,
            sortOrder: item.sortOrder ?? i,
          },
        });
      } else {
        await tx.room.create({
          data: {
            name: item.name,
            isActive: item.isActive,
            sortOrder: item.sortOrder ?? i,
          },
        });
      }
    }
    for (const r of existingRooms) {
      if (matchedRoomIds.has(r.id)) continue;
      if (r._count.cases === 0) {
        await tx.room.delete({ where: { id: r.id } });
      } else {
        await tx.room.update({ where: { id: r.id }, data: { isActive: false } });
      }
    }

    // 3. Sync Attending Physicians (alphabetical)
    const existingPhysicians = await tx.physician.findMany({
      include: { _count: { select: { cases: true } } },
    });
    const matchedPhysicianIds = new Set<string>();
    const sortedPhysicians = [...cfg.physicians].sort((a, b) =>
      a.name.localeCompare(b.name)
    );
    for (let i = 0; i < sortedPhysicians.length; i++) {
      const item = sortedPhysicians[i];
      const match = existingPhysicians.find(
        (p) =>
          !matchedPhysicianIds.has(p.id) &&
          p.name.toLowerCase() === item.name.toLowerCase()
      );
      if (match) {
        matchedPhysicianIds.add(match.id);
        await tx.physician.update({
          where: { id: match.id },
          data: {
            name: item.name,
            isActive: item.isActive,
            sortOrder: i,
          },
        });
      } else {
        await tx.physician.create({
          data: {
            name: item.name,
            isActive: item.isActive,
            sortOrder: i,
          },
        });
      }
    }
    for (const p of existingPhysicians) {
      if (matchedPhysicianIds.has(p.id)) continue;
      if (p._count.cases === 0) {
        await tx.physician.delete({ where: { id: p.id } });
      } else {
        await tx.physician.update({ where: { id: p.id }, data: { isActive: false } });
      }
    }

    // 4. Sync Complexity Tiers
    const existingTiers = await tx.complexityTier.findMany({
      include: { _count: { select: { cases: true, cancellations: true } } },
    });
    const matchedTierIds = new Set<string>();
    for (let i = 0; i < cfg.complexityTiers.length; i++) {
      const item = cfg.complexityTiers[i];
      const match = existingTiers.find(
        (t) =>
          !matchedTierIds.has(t.id) &&
          t.name.toLowerCase() === item.name.toLowerCase()
      );
      if (match) {
        matchedTierIds.add(match.id);
        await tx.complexityTier.update({
          where: { id: match.id },
          data: {
            name: item.name,
            defaultBlockMinutes: item.defaultBlockMinutes,
            defaultAnesthesiaType: item.defaultAnesthesiaType,
            colorHex: item.colorHex,
            isActive: item.isActive,
            sortOrder: item.sortOrder ?? i,
          },
        });
      } else {
        await tx.complexityTier.create({
          data: {
            name: item.name,
            defaultBlockMinutes: item.defaultBlockMinutes,
            defaultAnesthesiaType: item.defaultAnesthesiaType,
            colorHex: item.colorHex,
            isActive: item.isActive,
            sortOrder: item.sortOrder ?? i,
          },
        });
      }
    }
    for (const t of existingTiers) {
      if (matchedTierIds.has(t.id)) continue;
      if (t._count.cases === 0 && t._count.cancellations === 0) {
        await tx.complexityTier.delete({ where: { id: t.id } });
      } else {
        await tx.complexityTier.update({
          where: { id: t.id },
          data: { isActive: false },
        });
      }
    }

    // 5. Sync Cancellation Reasons
    const existingCancelReasons = await tx.cancellationReason.findMany({
      include: { _count: { select: { cancellations: true } } },
    });
    const matchedCancelIds = new Set<string>();
    for (let i = 0; i < cfg.cancellationReasons.length; i++) {
      const item = cfg.cancellationReasons[i];
      const match = existingCancelReasons.find(
        (r) =>
          !matchedCancelIds.has(r.id) &&
          r.label.toLowerCase() === item.label.toLowerCase()
      );
      if (match) {
        matchedCancelIds.add(match.id);
        await tx.cancellationReason.update({
          where: { id: match.id },
          data: {
            label: item.label,
            isActive: item.isActive,
            sortOrder: item.sortOrder ?? i,
          },
        });
      } else {
        await tx.cancellationReason.create({
          data: {
            label: item.label,
            isActive: item.isActive,
            sortOrder: item.sortOrder ?? i,
          },
        });
      }
    }
    for (const r of existingCancelReasons) {
      if (matchedCancelIds.has(r.id)) continue;
      if (r._count.cancellations === 0) {
        await tx.cancellationReason.delete({ where: { id: r.id } });
      } else {
        await tx.cancellationReason.update({
          where: { id: r.id },
          data: { isActive: false },
        });
      }
    }

    // 6. Sync Delay Reasons
    const existingDelayReasons = await tx.delayReason.findMany({
      include: { _count: { select: { cases: true } } },
    });
    const matchedDelayIds = new Set<string>();
    for (let i = 0; i < cfg.delayReasons.length; i++) {
      const item = cfg.delayReasons[i];
      const match = existingDelayReasons.find(
        (d) =>
          !matchedDelayIds.has(d.id) &&
          d.label.toLowerCase() === item.label.toLowerCase()
      );
      if (match) {
        matchedDelayIds.add(match.id);
        await tx.delayReason.update({
          where: { id: match.id },
          data: {
            label: item.label,
            category: item.category,
            isActive: item.isActive,
            sortOrder: item.sortOrder ?? i,
          },
        });
      } else {
        await tx.delayReason.create({
          data: {
            label: item.label,
            category: item.category,
            isActive: item.isActive,
            sortOrder: item.sortOrder ?? i,
          },
        });
      }
    }
    for (const d of existingDelayReasons) {
      if (matchedDelayIds.has(d.id)) continue;
      if (d._count.cases === 0) {
        await tx.delayReason.delete({ where: { id: d.id } });
      } else {
        await tx.delayReason.update({
          where: { id: d.id },
          data: { isActive: false },
        });
      }
    }

    return {
      rooms: cfg.rooms.length,
      physicians: cfg.physicians.length,
      complexityTiers: cfg.complexityTiers.length,
      cancellationReasons: cfg.cancellationReasons.length,
      delayReasons: cfg.delayReasons.length,
    };
  });

  return NextResponse.json({ ok: true, summary });
}
