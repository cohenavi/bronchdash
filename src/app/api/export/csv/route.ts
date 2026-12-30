import { NextResponse } from "next/server";
import { requireAdminPin } from "@/lib/api-utils";
import { ensureSuiteBootstrap, prisma } from "@/lib/db";
import { parseMetricGoals, parseOperationalDays } from "@/lib/defaults";
import { computeWindowMetrics } from "@/lib/metrics";
import {
  addDaysToOperationalDate,
  diffMinutes,
  formatOperationalDate,
  getCompletedWeekWindows,
  getIsoWeekday,
  WeekWindow,
} from "@/lib/time";

export const dynamic = "force-dynamic";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function buildRangeWeekWindows(fromDate: string, toDate: string): WeekWindow[] {
  const windows: WeekWindow[] = [];
  let cursor = fromDate;
  while (cursor <= toDate && windows.length < 104) {
    const dow = getIsoWeekday(cursor); // 1=Mon..7=Sun
    const daysToSunday = 7 - dow;
    const sunday = addDaysToOperationalDate(cursor, daysToSunday);
    const endDate = sunday < toDate ? sunday : toDate;
    windows.push({
      startDate: cursor,
      endDate,
      label: `${cursor} to ${endDate}`,
      shortLabel: cursor,
    });
    cursor = addDaysToOperationalDate(endDate, 1);
  }
  return windows;
}

function csvCell(val: unknown): string {
  if (val === null || val === undefined) return "";
  const str = String(val);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function toCsv(headers: string[], rows: unknown[][]): string {
  const lines = [headers.map(csvCell).join(",")];
  for (const row of rows) {
    lines.push(row.map(csvCell).join(","));
  }
  return lines.join("\n") + "\n";
}

export async function GET(request: Request) {
  const denied = await requireAdminPin();
  if (denied) return denied;

  await ensureSuiteBootstrap();
  const url = new URL(request.url);
  const type = url.searchParams.get("type") ?? "cases";
  const fromParam = url.searchParams.get("from")?.trim() || null;
  const toParam = url.searchParams.get("to")?.trim() || null;
  const today = formatOperationalDate(new Date());

  if (fromParam && !DATE_RE.test(fromParam)) {
    return NextResponse.json(
      { error: "Invalid 'from' date; expected YYYY-MM-DD" },
      { status: 400 }
    );
  }
  if (toParam && !DATE_RE.test(toParam)) {
    return NextResponse.json(
      { error: "Invalid 'to' date; expected YYYY-MM-DD" },
      { status: 400 }
    );
  }
  if (fromParam && toParam && fromParam > toParam) {
    return NextResponse.json(
      { error: "'from' date must be on or before 'to' date" },
      { status: 400 }
    );
  }

  const dateWhere =
    fromParam || toParam
      ? {
          operationalDate: {
            ...(fromParam ? { gte: fromParam } : {}),
            ...(toParam ? { lte: toParam } : {}),
          },
        }
      : undefined;

  const fileRangeSuffix =
    fromParam && toParam
      ? `${fromParam}_to_${toParam}`
      : fromParam
      ? `from_${fromParam}`
      : toParam
      ? `through_${toParam}`
      : today;

  if (type === "cases") {
    const cases = await prisma.procedureCase.findMany({
      where: dateWhere,
      include: { room: true, complexityTier: true, physician: true, delayReason: true },
      orderBy: [{ operationalDate: "desc" }, { wheelsInAt: "asc" }],
    });

    const headers = [
      "case_code",
      "operational_date",
      "room",
      "physician",
      "complexity_tier",
      "patient_class",
      "is_add_on",
      "anesthesia_type",
      "delay_reason",
      "status",
      "is_first_case",
      "scheduled_start_override",
      "scheduled_block_min",
      "wheels_in_iso",
      "patient_ready_iso",
      "physician_in_room_iso",
      "scope_in_iso",
      "scope_out_iso",
      "wheels_out_iso",
      "wheels_in_to_ready_min",
      "ready_to_physician_min",
      "physician_to_scope_min",
      "procedure_duration_min",
      "block_variance_min",
      "room_occupied_min",
      "turnover_min",
      "pneumothorax",
      "bleeding_nashville_grade",
      "sedation_unplanned_intubation",
      "sedation_reversal_agent",
      "unplanned_escalation_admission",
    ];

    const rows = cases.map((c) => {
      const wiToReady = c.patientReadyAt
        ? Math.round(diffMinutes(c.wheelsInAt, c.patientReadyAt) * 10) / 10
        : "";
      const readyToMd =
        c.patientReadyAt && c.physicianInRoomAt
          ? Math.round(diffMinutes(c.patientReadyAt, c.physicianInRoomAt) * 10) / 10
          : "";
      const mdToScope =
        c.physicianInRoomAt && c.scopeInAt
          ? Math.round(diffMinutes(c.physicianInRoomAt, c.scopeInAt) * 10) / 10
          : "";
      const procMin =
        c.scopeInAt && c.scopeOutAt
          ? Math.round(diffMinutes(c.scopeInAt, c.scopeOutAt) * 10) / 10
          : "";
      const variance =
        typeof procMin === "number"
          ? Math.round((procMin - c.scheduledBlockMinutes) * 10) / 10
          : "";
      const occMin = c.wheelsOutAt
        ? Math.round(diffMinutes(c.wheelsInAt, c.wheelsOutAt) * 10) / 10
        : "";
      return [
        c.caseCode,
        c.operationalDate,
        c.room.name,
        c.physician?.name ?? "",
        c.complexityTier.name,
        c.patientClass,
        c.isAddOn,
        c.anesthesiaType,
        c.delayReason?.label ?? "",
        c.status,
        c.isFirstCaseOfDay,
        c.scheduledStartOverride ?? "",
        c.scheduledBlockMinutes,
        c.wheelsInAt.toISOString(),
        c.patientReadyAt ? c.patientReadyAt.toISOString() : "",
        c.physicianInRoomAt ? c.physicianInRoomAt.toISOString() : "",
        c.scopeInAt ? c.scopeInAt.toISOString() : "",
        c.scopeOutAt ? c.scopeOutAt.toISOString() : "",
        c.wheelsOutAt ? c.wheelsOutAt.toISOString() : "",
        wiToReady,
        readyToMd,
        mdToScope,
        procMin,
        variance,
        occMin,
        c.turnoverMinutes ?? "",
        c.complicationPneumothorax,
        c.bleedingNashvilleGrade ?? "",
        c.sedationUnplannedIntubation,
        c.sedationReversalAgentUsed,
        c.unplannedEscalationAdmission,
      ];
    });

    const csv = toCsv(headers, rows);
    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="bronchdash-cases-deidentified-${fileRangeSuffix}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  }

  if (type === "cancellations") {
    const events = await prisma.cancellationEvent.findMany({
      where: dateWhere,
      include: { reason: true, complexityTier: true },
      orderBy: [{ operationalDate: "desc" }, { loggedAt: "desc" }],
    });

    const headers = [
      "event_id",
      "operational_date",
      "root_cause",
      "complexity_tier",
      "logged_at_iso",
    ];
    const rows = events.map((e) => [
      e.id,
      e.operationalDate,
      e.reason.label,
      e.complexityTier?.name ?? "",
      e.loggedAt.toISOString(),
    ]);

    const csv = toCsv(headers, rows);
    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="bronchdash-cancellations-deidentified-${fileRangeSuffix}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  }

  if (type === "weekly") {
    const windows =
      fromParam || toParam
        ? buildRangeWeekWindows(
            fromParam ?? addDaysToOperationalDate(toParam ?? today, -55),
            toParam ?? today
          )
        : getCompletedWeekWindows(today, 8);
    const earliest = windows[0]?.startDate ?? today;
    const latest = windows[windows.length - 1]?.endDate ?? today;

    const [settings, activeRooms, tiers, cases, cancellations] = await Promise.all([
      prisma.suiteSettings.findUniqueOrThrow({ where: { id: 1 } }),
      prisma.room.findMany({ where: { isActive: true } }),
      prisma.complexityTier.findMany({ orderBy: { sortOrder: "asc" } }),
      prisma.procedureCase.findMany({
        where: {
          operationalDate: { gte: earliest, lte: latest },
          status: "COMPLETED",
        },
      }),
      prisma.cancellationEvent.findMany({
        where: { operationalDate: { gte: earliest, lte: latest } },
        include: { reason: true },
      }),
    ]);

    const config = {
      operationalStartTime: settings.operationalStartTime,
      operationalEndTime: settings.operationalEndTime,
      operationalDays: parseOperationalDays(settings.operationalDaysJson),
      defaultFirstCaseTime: settings.defaultFirstCaseTime,
      fcotsMilestone: (settings.fcotsMilestone === "SCOPE_IN"
        ? "SCOPE_IN"
        : "WHEELS_IN") as "WHEELS_IN" | "SCOPE_IN",
      fcotsGraceMinutes: settings.fcotsGraceMinutes,
      maxTurnoverMinutes: settings.maxTurnoverMinutes,
      activeRoomCount: Math.max(1, activeRooms.length),
      metricGoals: parseMetricGoals(settings.metricGoalsJson),
      complexityTiers: tiers,
    };

    const mappedCancellations = cancellations.map((c) => ({
      id: c.id,
      operationalDate: c.operationalDate,
      reasonId: c.reasonId,
      reasonLabel: c.reason.label,
      complexityTierId: c.complexityTierId,
    }));

    const headers = [
      "week_start",
      "week_end",
      "completed_cases",
      "fcots_percent",
      "turnover_median_min",
      "turnover_mean_min",
      "avg_block_variance_min",
      "within_block_percent",
      "utilization_percent",
      "cancellation_count",
      "cancellation_rate_percent",
      "pneumothorax_count",
      "pneumothorax_rate_percent",
      "bleeding_g3_count",
      "bleeding_g4_count",
      "bleeding_combined_rate_percent",
      "sedation_intubation_count",
      "sedation_reversal_count",
      "sedation_combined_rate_percent",
      "escalation_count",
      "escalation_rate_percent",
    ];

    const rows = windows.map((w) => {
      const m = computeWindowMetrics(cases, mappedCancellations, w, config);
      return [
        w.startDate,
        w.endDate,
        m.completedCases,
        m.fcots.ratePercent ?? "",
        m.turnover.medianMinutes ?? "",
        m.turnover.meanMinutes ?? "",
        m.procedureDuration.avgVarianceMinutes ?? "",
        m.procedureDuration.withinBlockPercent ?? "",
        m.utilization.ratePercent ?? "",
        m.cancellations.count,
        m.cancellations.ratePercent ?? "",
        m.complications.pneumothorax.count,
        m.complications.pneumothorax.ratePercent ?? "",
        m.complications.bleeding.grade3Count,
        m.complications.bleeding.grade4Count,
        m.complications.bleeding.combinedRatePercent ?? "",
        m.complications.sedation.unplannedIntubationCount,
        m.complications.sedation.reversalAgentCount,
        m.complications.sedation.combinedRatePercent ?? "",
        m.complications.unplannedEscalation.count,
        m.complications.unplannedEscalation.ratePercent ?? "",
      ];
    });

    const csv = toCsv(headers, rows);
    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="bronchdash-weekly-summary-${fileRangeSuffix}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  }

  return NextResponse.json(
    { error: "Invalid export type; expected cases, cancellations, or weekly" },
    { status: 400 }
  );
}
