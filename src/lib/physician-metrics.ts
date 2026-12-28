import { combineDateAndHHMM, diffMinutes } from "./time";

export interface PhysicianSummaryRow {
  physicianId: string | null;
  physicianName: string;
  totalCases: number;
  completedCases: number;
  roomsWorked: Array<{ roomName: string; count: number }>;
  fcotsRatePercent: number | null;
  fcotsOnTime: number;
  fcotsTotal: number;
  avgVarianceMinutes: number | null;
  withinBlockPercent: number | null;
  avgPatientReadyToPhysicianMinutes: number | null;
  avgPhysicianToScopeMinutes: number | null;
  complicationsCount: number;
}

export interface PhysicianCaseInput {
  operationalDate: string;
  physicianId: string | null;
  physicianName: string | null;
  roomName: string;
  isFirstCaseOfDay: boolean;
  scheduledStartOverride: string | null;
  scheduledBlockMinutes: number;
  wheelsInAt: Date;
  patientReadyAt?: Date | null;
  physicianInRoomAt?: Date | null;
  scopeInAt: Date | null;
  scopeOutAt: Date | null;
  status: string;
  complicationPneumothorax: boolean;
  bleedingNashvilleGrade: number | null;
  sedationUnplannedIntubation: boolean;
  sedationReversalAgentUsed: boolean;
  unplannedEscalationAdmission: boolean;
}

export function computePhysicianSummary(
  cases: PhysicianCaseInput[],
  physicians: Array<{ id: string; name: string; isActive: boolean }>,
  settings: {
    defaultFirstCaseTime: string;
    fcotsMilestone: "WHEELS_IN" | "SCOPE_IN";
    fcotsGraceMinutes: number;
  }
): PhysicianSummaryRow[] {
  const buckets = new Map<
    string,
    { physicianId: string | null; name: string; list: PhysicianCaseInput[] }
  >();

  for (const p of physicians) {
    if (p.isActive) {
      buckets.set(p.id, { physicianId: p.id, name: p.name, list: [] });
    }
  }

  for (const c of cases) {
    const key = c.physicianId ?? "__UNASSIGNED__";
    const existing = buckets.get(key);
    if (existing) {
      existing.list.push(c);
    } else {
      buckets.set(key, {
        physicianId: c.physicianId,
        name: c.physicianName ?? "Unassigned",
        list: [c],
      });
    }
  }

  const rows: PhysicianSummaryRow[] = [];
  for (const { physicianId, name, list } of buckets.values()) {
    const completed = list.filter((c) => c.status === "COMPLETED");
    const roomCounts = new Map<string, number>();
    for (const c of list) {
      roomCounts.set(c.roomName, (roomCounts.get(c.roomName) ?? 0) + 1);
    }

    const firstCases = completed.filter((c) => c.isFirstCaseOfDay);
    let onTime = 0;
    for (const fc of firstCases) {
      const targetHHMM = fc.scheduledStartOverride || settings.defaultFirstCaseTime;
      const deadlineMs =
        combineDateAndHHMM(fc.operationalDate, targetHHMM).getTime() +
        settings.fcotsGraceMinutes * 60000;
      const ms =
        settings.fcotsMilestone === "SCOPE_IN" ? fc.scopeInAt : fc.wheelsInAt;
      if (ms && ms.getTime() <= deadlineMs) onTime++;
    }

    const variances: number[] = [];
    const readyToMdGaps: number[] = [];
    const mdToScopeGaps: number[] = [];
    let within = 0;
    let complicationsCount = 0;

    for (const c of completed) {
      if (c.scopeInAt && c.scopeOutAt) {
        const actual = diffMinutes(c.scopeInAt, c.scopeOutAt);
        if (actual >= 0) {
          variances.push(actual - c.scheduledBlockMinutes);
          if (actual <= c.scheduledBlockMinutes) within++;
        }
      }
      if (c.patientReadyAt && c.physicianInRoomAt) {
        readyToMdGaps.push(diffMinutes(c.patientReadyAt, c.physicianInRoomAt));
      }
      if (c.physicianInRoomAt && c.scopeInAt) {
        const gap = diffMinutes(c.physicianInRoomAt, c.scopeInAt);
        if (gap >= 0) mdToScopeGaps.push(gap);
      }
      if (
        c.complicationPneumothorax ||
        c.bleedingNashvilleGrade !== null ||
        c.sedationUnplannedIntubation ||
        c.sedationReversalAgentUsed ||
        c.unplannedEscalationAdmission
      ) {
        complicationsCount++;
      }
    }

    const avg = (arr: number[]) =>
      arr.length > 0
        ? Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 10) / 10
        : null;

    rows.push({
      physicianId,
      physicianName: name,
      totalCases: list.length,
      completedCases: completed.length,
      roomsWorked: Array.from(roomCounts.entries())
        .map(([roomName, count]) => ({ roomName, count }))
        .sort((a, b) => b.count - a.count || a.roomName.localeCompare(b.roomName)),
      fcotsRatePercent:
        firstCases.length > 0
          ? Math.round((onTime / firstCases.length) * 1000) / 10
          : null,
      fcotsOnTime: onTime,
      fcotsTotal: firstCases.length,
      avgVarianceMinutes: avg(variances),
      withinBlockPercent:
        variances.length > 0
          ? Math.round((within / variances.length) * 1000) / 10
          : null,
      avgPatientReadyToPhysicianMinutes: avg(readyToMdGaps),
      avgPhysicianToScopeMinutes: avg(mdToScopeGaps),
      complicationsCount,
    });
  }

  return rows.sort((a, b) => {
    if (a.physicianId === null) return 1;
    if (b.physicianId === null) return -1;
    return a.physicianName.localeCompare(b.physicianName);
  });
}
