import { MetricGoals, MetricThreshold } from "./defaults";
import {
  combineDateAndHHMM,
  diffMinutes,
  enumerateDatesInRange,
  getCompletedWeekWindows,
  getIsoWeekday,
  parseHHMMToMinutes,
  WeekWindow,
} from "./time";

export type GoalStatus = "MEETING_GOAL" | "WARNING" | "NEEDS_ATTENTION" | "NO_DATA";

export interface CaseMetricInput {
  id: string;
  operationalDate: string; // YYYY-MM-DD
  roomId: string;
  complexityTierId: string;
  isFirstCaseOfDay: boolean;
  scheduledStartOverride: string | null;
  scheduledBlockMinutes: number;
  wheelsInAt: Date;
  patientReadyAt?: Date | null;
  scopeInAt: Date | null;
  scopeOutAt: Date | null;
  wheelsOutAt: Date | null;
  turnoverMinutes?: number | null;
  turnoverExcludedForBreak?: boolean;
  status: string;
  patientClass?: string;
  isAddOn?: boolean;
  anesthesiaType?: string;
  delayReasonId?: string | null;
  delayReasonLabel?: string | null;
  complicationPneumothorax: boolean;
  bleedingNashvilleGrade: number | null;
  sedationUnplannedIntubation: boolean;
  sedationReversalAgentUsed: boolean;
  unplannedEscalationAdmission: boolean;
}

export interface CancellationMetricInput {
  id: string;
  operationalDate: string;
  reasonId: string;
  reasonLabel: string;
  complexityTierId: string | null;
}

export interface TierMeta {
  id: string;
  name: string;
  colorHex: string;
  defaultBlockMinutes: number;
  isActive: boolean;
  sortOrder?: number;
}

export interface MetricsConfig {
  operationalStartTime: string;
  operationalEndTime: string;
  operationalDays: number[]; // ISO 1=Mon..7=Sun
  defaultFirstCaseTime: string;
  fcotsMilestone: "WHEELS_IN" | "SCOPE_IN";
  fcotsGraceMinutes: number;
  maxTurnoverMinutes: number;
  activeRoomCount: number;
  metricGoals: MetricGoals;
  complexityTiers: TierMeta[];
  rooms?: Array<{ id: string; name: string }>;
}

export interface ProcedureMixItem {
  tierId: string;
  name: string;
  colorHex: string;
  count: number;
  percent: number;
}

export interface CancellationReasonRank {
  reasonId: string;
  label: string;
  count: number;
  sharePercent: number;
}

export interface DelayDriverRank {
  reasonId: string;
  label: string;
  count: number;
  fcotsCount: number;
  turnoverCount: number;
  sharePercent: number;
}

export interface CaseContextSummary {
  outpatientCount: number;
  outpatientPercent: number;
  inpatientCount: number;
  inpatientPercent: number;
  addOnCount: number;
  addOnPercent: number;
  modSedCount: number;
  modSedPercent: number;
  gaCount: number;
  gaPercent: number;
  localCount: number;
  localPercent: number;
}

export interface WindowMetrics {
  startDate: string;
  endDate: string;
  label: string;
  shortLabel: string;
  completedCases: number;
  fcots: {
    ratePercent: number | null;
    onTimeCount: number;
    totalFirstCases: number;
    status: GoalStatus;
  };
  turnover: {
    medianMinutes: number | null;
    meanMinutes: number | null;
    validCount: number;
    excludedOutlierCount: number;
    status: GoalStatus;
  };
  procedureDuration: {
    avgVarianceMinutes: number | null;
    withinBlockPercent: number | null;
    withinBlockCount: number;
    avgActualMinutes: number | null;
    measuredCount: number;
    status: GoalStatus;
  };
  utilization: {
    ratePercent: number | null;
    occupiedMinutes: number;
    validTurnoverMinutes: number;
    availableMinutes: number;
    operationalDaysCount: number;
    status: GoalStatus;
  };
  volumeAndMix: {
    totalCases: number;
    byTier: ProcedureMixItem[];
  };
  preScopePrep: {
    avgWheelsInToReadyMinutes: number | null;
    measuredCount: number;
  };
  phaseBreakdown: {
    avgWheelsInToReadyMinutes: number | null;
    avgReadyToScopeInMinutes: number | null;
    avgScopeDurationMinutes: number | null;
    avgScopeOutToWheelsOutMinutes: number | null;
    avgTotalRoomMinutes: number | null;
    measuredCount: number;
  };
  utilizationHeatmap: {
    hours: Array<{ hour: number; label: string }>;
    rows: Array<{
      weekday: number;
      dayLabel: string;
      dayOccurrences: number;
      cells: Array<{
        hour: number;
        occupiedMinutes: number;
        availableMinutes: number;
        utilizationPercent: number | null;
        caseCount: number;
        gaCaseCount: number;
      }>;
    }>;
    peakSlot: { dayLabel: string; hourLabel: string; utilizationPercent: number } | null;
    quietestSlot: { dayLabel: string; hourLabel: string; utilizationPercent: number } | null;
  };
  caseContext: CaseContextSummary;
  delayDrivers: {
    totalTagged: number;
    fcotsDelayedTagged: number;
    turnoverDelayedTagged: number;
    topReasons: DelayDriverRank[];
    allReasons: DelayDriverRank[];
  };
  cancellations: {
    count: number;
    denominator: number;
    ratePercent: number | null;
    topReasons: CancellationReasonRank[];
    allReasons: CancellationReasonRank[];
    status: GoalStatus;
  };
  complications: {
    pneumothorax: {
      count: number;
      ratePercent: number | null;
      status: GoalStatus;
    };
    bleeding: {
      combinedCount: number;
      combinedRatePercent: number | null;
      grade3Count: number;
      grade3RatePercent: number | null;
      grade4Count: number;
      grade4RatePercent: number | null;
      status: GoalStatus;
    };
    sedation: {
      combinedCount: number;
      combinedRatePercent: number | null;
      unplannedIntubationCount: number;
      unplannedIntubationRatePercent: number | null;
      reversalAgentCount: number;
      reversalAgentRatePercent: number | null;
      status: GoalStatus;
    };
    unplannedEscalation: {
      count: number;
      ratePercent: number | null;
      status: GoalStatus;
    };
  };
}

export interface TrendPoint {
  label: string;
  shortLabel: string;
  startDate: string;
  endDate: string;
  fcotsPercent: number | null;
  turnoverMedian: number | null;
  blockAdherencePercent: number | null;
  avgVarianceMinutes: number | null;
  utilizationPercent: number | null;
  cancellationRatePercent: number | null;
  completedCases: number;
}

export interface RoomThroughputItem {
  roomId: string;
  roomName: string;
  lastWeekCases: number;
  monthlyCases: number;
  lastWeekTurnoverMedian: number | null;
  monthlyTurnoverMedian: number | null;
}

export interface ReportCardPayload {
  generatedAt: string;
  suiteName: string;
  referenceDate: string;
  lastWeekWindow: WeekWindow;
  monthlyWindow: {
    startDate: string;
    endDate: string;
    label: string;
  };
  goals: MetricGoals;
  lastWeek: WindowMetrics;
  monthly: WindowMetrics;
  weeklyTrend: TrendPoint[];
  roomBreakdown: RoomThroughputItem[];
  deltasVsMonthlyAvg: {
    fcotsPercent: number | null;
    turnoverMedian: number | null;
    blockAdherencePercent: number | null;
    avgVarianceMinutes: number | null;
    utilizationPercent: number | null;
    cancellationRatePercent: number | null;
  };
}

export function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export function evaluateGoalStatus(
  value: number | null,
  threshold: MetricThreshold,
  direction: "higher_is_better" | "lower_is_better"
): GoalStatus {
  if (value === null || Number.isNaN(value)) return "NO_DATA";
  if (direction === "higher_is_better") {
    if (value >= threshold.target) return "MEETING_GOAL";
    if (value >= threshold.warning) return "WARNING";
    return "NEEDS_ATTENTION";
  } else {
    if (value <= threshold.target) return "MEETING_GOAL";
    if (value <= threshold.warning) return "WARNING";
    return "NEEDS_ATTENTION";
  }
}

export function computeMedian(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return (sorted[mid - 1] + sorted[mid]) / 2;
  }
  return sorted[mid];
}

export function computeMean(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((acc, v) => acc + v, 0) / values.length;
}

/**
 * Computes valid same-room, same-day turnovers (Case N wheelsOutAt -> Case N+1 wheelsInAt),
 * excluding cross-day gaps and gaps exceeding maxTurnoverMinutes.
 */
export function extractValidTurnovers(
  completedCases: CaseMetricInput[],
  maxTurnoverMinutes: number
): { validGaps: number[]; excludedOutliers: number } {
  const grouped = new Map<string, CaseMetricInput[]>();
  for (const c of completedCases) {
    const key = `${c.roomId}::${c.operationalDate}`;
    const list = grouped.get(key) ?? [];
    list.push(c);
    grouped.set(key, list);
  }

  const validGaps: number[] = [];
  let excludedOutliers = 0;

  for (const cases of grouped.values()) {
    cases.sort((a, b) => a.wheelsInAt.getTime() - b.wheelsInAt.getTime());
    for (let i = 1; i < cases.length; i++) {
      const prev = cases[i - 1];
      const curr = cases[i];
      if (curr.turnoverExcludedForBreak) {
        excludedOutliers++;
        continue;
      }
      if (!prev.wheelsOutAt || !curr.wheelsInAt) continue;
      const gap = diffMinutes(prev.wheelsOutAt, curr.wheelsInAt);
      if (gap < 0) continue;
      if (gap > maxTurnoverMinutes) {
        excludedOutliers++;
        continue;
      }
      validGaps.push(gap);
    }
  }

  return { validGaps, excludedOutliers };
}

export function computeWindowMetrics(
  cases: CaseMetricInput[],
  cancellations: CancellationMetricInput[],
  window: { startDate: string; endDate: string; label: string; shortLabel: string },
  config: MetricsConfig
): WindowMetrics {
  const completedCases = cases.filter(
    (c) =>
      c.status === "COMPLETED" &&
      c.operationalDate >= window.startDate &&
      c.operationalDate <= window.endDate
  );

  const windowCancellations = cancellations.filter(
    (ev) =>
      ev.operationalDate >= window.startDate &&
      ev.operationalDate <= window.endDate
  );

  const totalCompleted = completedCases.length;

  // 1. FCOTS
  const firstCases = completedCases.filter((c) => c.isFirstCaseOfDay);
  let onTimeCount = 0;
  for (const fc of firstCases) {
    const targetHHMM = fc.scheduledStartOverride || config.defaultFirstCaseTime;
    const targetDate = combineDateAndHHMM(fc.operationalDate, targetHHMM);
    const deadlineMs = targetDate.getTime() + config.fcotsGraceMinutes * 60000;
    const milestoneDate =
      config.fcotsMilestone === "SCOPE_IN" ? fc.scopeInAt : fc.wheelsInAt;
    if (milestoneDate && milestoneDate.getTime() <= deadlineMs) {
      onTimeCount++;
    }
  }
  const fcotsRate =
    firstCases.length > 0 ? round1((onTimeCount / firstCases.length) * 100) : null;

  // 2. Room Turnover
  const { validGaps, excludedOutliers } = extractValidTurnovers(
    completedCases,
    config.maxTurnoverMinutes
  );
  const rawMedian = computeMedian(validGaps);
  const rawMean = computeMean(validGaps);
  const turnoverMedian = rawMedian !== null ? round1(rawMedian) : null;
  const turnoverMean = rawMean !== null ? round1(rawMean) : null;

  // 3. Procedure Duration vs Scheduled Block Time
  const durations: number[] = [];
  const variances: number[] = [];
  let withinBlockCount = 0;
  for (const c of completedCases) {
    if (!c.scopeInAt || !c.scopeOutAt) continue;
    const actual = diffMinutes(c.scopeInAt, c.scopeOutAt);
    if (actual < 0) continue;
    durations.push(actual);
    const variance = actual - c.scheduledBlockMinutes;
    variances.push(variance);
    if (actual <= c.scheduledBlockMinutes) {
      withinBlockCount++;
    }
  }
  const measuredDurationCount = durations.length;
  const avgVarianceRaw = computeMean(variances);
  const avgActualRaw = computeMean(durations);
  const avgVarianceMinutes = avgVarianceRaw !== null ? round1(avgVarianceRaw) : null;
  const avgActualMinutes = avgActualRaw !== null ? round1(avgActualRaw) : null;
  const withinBlockPercent =
    measuredDurationCount > 0
      ? round1((withinBlockCount / measuredDurationCount) * 100)
      : null;

  // 4. Suite Utilization Rate
  let occupiedMinutes = 0;
  const activeDatesWithCases = new Set<string>();
  for (const c of completedCases) {
    activeDatesWithCases.add(c.operationalDate);
    if (c.wheelsOutAt) {
      const occ = diffMinutes(c.wheelsInAt, c.wheelsOutAt);
      if (occ > 0) occupiedMinutes += occ;
    }
  }
  const validTurnoverMinutes = validGaps.reduce((acc, g) => acc + g, 0);

  const datesInWindow = enumerateDatesInRange(window.startDate, window.endDate);
  const operationalDaysSet = new Set(config.operationalDays);
  let operationalDaysCount = 0;
  for (const d of datesInWindow) {
    const weekday = getIsoWeekday(d);
    if (operationalDaysSet.has(weekday) || activeDatesWithCases.has(d)) {
      operationalDaysCount++;
    }
  }

  const dailyOperationalMinutes = Math.max(
    1,
    parseHHMMToMinutes(config.operationalEndTime) -
      parseHHMMToMinutes(config.operationalStartTime)
  );
  const availableMinutes =
    operationalDaysCount * Math.max(1, config.activeRoomCount) * dailyOperationalMinutes;

  const utilizationRate =
    availableMinutes > 0 && totalCompleted > 0
      ? round1(((occupiedMinutes + validTurnoverMinutes) / availableMinutes) * 100)
      : totalCompleted === 0 && availableMinutes > 0
      ? 0
      : null;

  // 5. Case Volume & Procedure Mix
  const tierCounts = new Map<string, number>();
  for (const c of completedCases) {
    tierCounts.set(c.complexityTierId, (tierCounts.get(c.complexityTierId) ?? 0) + 1);
  }
  const byTier: ProcedureMixItem[] = [];
  const seenTiers = new Set<string>();
  for (const tier of config.complexityTiers) {
    const count = tierCounts.get(tier.id) ?? 0;
    if (tier.isActive || count > 0) {
      seenTiers.add(tier.id);
      byTier.push({
        tierId: tier.id,
        name: tier.name,
        colorHex: tier.colorHex,
        count,
        percent: totalCompleted > 0 ? round1((count / totalCompleted) * 100) : 0,
      });
    }
  }
  for (const [tierId, count] of tierCounts.entries()) {
    if (!seenTiers.has(tierId)) {
      byTier.push({
        tierId,
        name: "Other",
        colorHex: "#64748b",
        count,
        percent: totalCompleted > 0 ? round1((count / totalCompleted) * 100) : 0,
      });
    }
  }

  // 5a. Pre-Scope Rooming & 4-Phase Case Breakdown (Zero-Physician, Zero-PHI)
  const wiToReadyMins: number[] = [];
  const readyToScopeMins: number[] = [];
  const scopePhaseMins: number[] = [];
  const scopeOutToWoMins: number[] = [];
  const totalRoomMins: number[] = [];
  let fullPhaseCount = 0;

  for (const c of completedCases) {
    let hasAll = true;
    if (c.patientReadyAt) {
      const gap = diffMinutes(c.wheelsInAt, c.patientReadyAt);
      if (gap >= 0) wiToReadyMins.push(gap);
      else hasAll = false;
    } else {
      hasAll = false;
    }

    if (c.patientReadyAt && c.scopeInAt) {
      const gap = diffMinutes(c.patientReadyAt, c.scopeInAt);
      if (gap >= 0) readyToScopeMins.push(gap);
      else hasAll = false;
    } else {
      hasAll = false;
    }

    if (c.scopeInAt && c.scopeOutAt) {
      const gap = diffMinutes(c.scopeInAt, c.scopeOutAt);
      if (gap >= 0) scopePhaseMins.push(gap);
      else hasAll = false;
    } else {
      hasAll = false;
    }

    if (c.scopeOutAt && c.wheelsOutAt) {
      const gap = diffMinutes(c.scopeOutAt, c.wheelsOutAt);
      if (gap >= 0) scopeOutToWoMins.push(gap);
      else hasAll = false;
    } else {
      hasAll = false;
    }

    if (c.wheelsOutAt) {
      const gap = diffMinutes(c.wheelsInAt, c.wheelsOutAt);
      if (gap >= 0) totalRoomMins.push(gap);
    }

    if (hasAll) fullPhaseCount++;
  }
  const wiToReadyMean = computeMean(wiToReadyMins);
  const readyToScopeMean = computeMean(readyToScopeMins);
  const scopePhaseMean = computeMean(scopePhaseMins);
  const scopeOutToWoMean = computeMean(scopeOutToWoMins);
  const totalRoomMean = computeMean(totalRoomMins);

  // 5a-2. Day-of-Week × Hour-of-Day Utilization Heatmap (Zero-PHI, Zero-Physician)
  const WEEKDAY_LABELS: Record<number, string> = {
    1: "Mon",
    2: "Tue",
    3: "Wed",
    4: "Thu",
    5: "Fri",
    6: "Sat",
    7: "Sun",
  };
  const formatHourShort = (h: number) => {
    if (h === 0) return "12a";
    if (h < 12) return `${h}a`;
    if (h === 12) return "12p";
    return `${h - 12}p`;
  };

  const opStartMin = parseHHMMToMinutes(config.operationalStartTime);
  const opEndMin = Math.max(opStartMin + 60, parseHHMMToMinutes(config.operationalEndTime));
  const startHour = Math.max(0, Math.floor(opStartMin / 60));
  const endHourExclusive = Math.min(24, Math.ceil(opEndMin / 60));
  const heatmapHours: Array<{ hour: number; label: string; slotOpMinutes: number }> = [];
  for (let h = startHour; h < endHourExclusive; h++) {
    const slotStart = h * 60;
    const slotEnd = (h + 1) * 60;
    const overlap = Math.max(0, Math.min(opEndMin, slotEnd) - Math.max(opStartMin, slotStart));
    if (overlap > 0) {
      heatmapHours.push({ hour: h, label: formatHourShort(h), slotOpMinutes: overlap });
    }
  }

  const weekdayOccurrences = new Map<number, number>();
  for (const d of datesInWindow) {
    const wd = getIsoWeekday(d);
    if (operationalDaysSet.has(wd) || activeDatesWithCases.has(d)) {
      weekdayOccurrences.set(wd, (weekdayOccurrences.get(wd) ?? 0) + 1);
    }
  }

  const sortedWeekdays = Array.from(
    new Set([...config.operationalDays, ...Array.from(weekdayOccurrences.keys())])
  ).sort((a, b) => a - b);

  // Pre-accumulate per (weekday, hour)
  const cellAccum = new Map<
    string,
    { occupiedMinutes: number; caseCount: number; gaCaseCount: number }
  >();
  for (const c of completedCases) {
    if (!c.wheelsOutAt) continue;
    const wd = getIsoWeekday(c.operationalDate);
    const dayMidnightMs = combineDateAndHHMM(c.operationalDate, "00:00").getTime();
    const caseStartMs = c.wheelsInAt.getTime();
    const caseEndMs = c.wheelsOutAt.getTime();
    if (caseEndMs <= caseStartMs) continue;
    const isGa = (c.anesthesiaType ?? "MOD_SED") === "GA";

    for (const hInfo of heatmapHours) {
      const slotStartMs = dayMidnightMs + hInfo.hour * 3600000;
      const slotEndMs = slotStartMs + 3600000;
      const overlapMs = Math.min(caseEndMs, slotEndMs) - Math.max(caseStartMs, slotStartMs);
      if (overlapMs > 0) {
        const key = `${wd}::${hInfo.hour}`;
        const acc = cellAccum.get(key) ?? {
          occupiedMinutes: 0,
          caseCount: 0,
          gaCaseCount: 0,
        };
        acc.occupiedMinutes += overlapMs / 60000;
        acc.caseCount += 1;
        if (isGa) acc.gaCaseCount += 1;
        cellAccum.set(key, acc);
      }
    }
  }

  const roomMultiplier = Math.max(1, config.activeRoomCount);
  let peakSlot: { dayLabel: string; hourLabel: string; utilizationPercent: number } | null = null;
  let quietestSlot: { dayLabel: string; hourLabel: string; utilizationPercent: number } | null = null;

  const heatmapRows = sortedWeekdays.map((wd) => {
    const dayLabel = WEEKDAY_LABELS[wd] ?? `D${wd}`;
    const dayOcc = weekdayOccurrences.get(wd) ?? 0;
    const cells = heatmapHours.map((hInfo) => {
      const acc = cellAccum.get(`${wd}::${hInfo.hour}`);
      const occMin = round1(acc?.occupiedMinutes ?? 0);
      const availMin = round1(dayOcc * roomMultiplier * hInfo.slotOpMinutes);
      const utilPct =
        availMin > 0 ? round1((occMin / availMin) * 100) : null;

      if (utilPct !== null && totalCompleted > 0) {
        if (!peakSlot || utilPct > peakSlot.utilizationPercent) {
          peakSlot = {
            dayLabel,
            hourLabel: hInfo.label,
            utilizationPercent: utilPct,
          };
        }
        // Prefer full operational hours (60m) for quietest slot if available
        if (
          hInfo.slotOpMinutes >= 45 &&
          (!quietestSlot || utilPct < quietestSlot.utilizationPercent)
        ) {
          quietestSlot = {
            dayLabel,
            hourLabel: hInfo.label,
            utilizationPercent: utilPct,
          };
        }
      }

      return {
        hour: hInfo.hour,
        occupiedMinutes: occMin,
        availableMinutes: availMin,
        utilizationPercent: utilPct,
        caseCount: acc?.caseCount ?? 0,
        gaCaseCount: acc?.gaCaseCount ?? 0,
      };
    });

    return {
      weekday: wd,
      dayLabel,
      dayOccurrences: dayOcc,
      cells,
    };
  });

  const utilizationHeatmap = {
    hours: heatmapHours.map(({ hour, label }) => ({ hour, label })),
    rows: heatmapRows,
    peakSlot,
    quietestSlot,
  };

  // 5b. Case Context Breakdown (Outpatient/Inpatient, Add-On, Mod Sed/GA/Local)
  let outpatientCount = 0;
  let inpatientCount = 0;
  let addOnCount = 0;
  let modSedCount = 0;
  let gaCount = 0;
  let localCount = 0;

  for (const c of completedCases) {
    const pClass = c.patientClass ?? "OUTPATIENT";
    if (pClass === "INPATIENT" || pClass === "ICU") inpatientCount++;
    else outpatientCount++;

    if (c.isAddOn) addOnCount++;

    const anes = c.anesthesiaType ?? "MOD_SED";
    if (anes === "GA") gaCount++;
    else if (anes === "LOCAL") localCount++;
    else modSedCount++;
  }

  const pct0 = (n: number) => (totalCompleted > 0 ? round1((n / totalCompleted) * 100) : 0);
  const caseContext: CaseContextSummary = {
    outpatientCount,
    outpatientPercent: pct0(outpatientCount),
    inpatientCount,
    inpatientPercent: pct0(inpatientCount),
    addOnCount,
    addOnPercent: pct0(addOnCount),
    modSedCount,
    modSedPercent: pct0(modSedCount),
    gaCount,
    gaPercent: pct0(gaCount),
    localCount,
    localPercent: pct0(localCount),
  };

  // 5c. Top Delay Drivers (late FCOTS & long turnovers)
  const delayMap = new Map<
    string,
    { reasonId: string; label: string; count: number; fcotsCount: number; turnoverCount: number }
  >();
  let totalDelayTagged = 0;
  let fcotsDelayedTagged = 0;
  let turnoverDelayedTagged = 0;

  for (const c of completedCases) {
    if (!c.delayReasonId) continue;
    totalDelayTagged++;
    if (c.isFirstCaseOfDay) fcotsDelayedTagged++;
    else turnoverDelayedTagged++;

    const label = c.delayReasonLabel || "Other Delay";
    const existing = delayMap.get(c.delayReasonId);
    if (existing) {
      existing.count++;
      if (c.isFirstCaseOfDay) existing.fcotsCount++;
      else existing.turnoverCount++;
    } else {
      delayMap.set(c.delayReasonId, {
        reasonId: c.delayReasonId,
        label,
        count: 1,
        fcotsCount: c.isFirstCaseOfDay ? 1 : 0,
        turnoverCount: c.isFirstCaseOfDay ? 0 : 1,
      });
    }
  }

  const allDelayReasons: DelayDriverRank[] = Array.from(delayMap.values())
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
    .map((d) => ({
      reasonId: d.reasonId,
      label: d.label,
      count: d.count,
      fcotsCount: d.fcotsCount,
      turnoverCount: d.turnoverCount,
      sharePercent: totalDelayTagged > 0 ? round1((d.count / totalDelayTagged) * 100) : 0,
    }));

  // 6. Same-Day Cancellations & No-Shows
  const cancelCount = windowCancellations.length;
  const cancelDenominator = totalCompleted + cancelCount;
  const cancellationRate =
    cancelDenominator > 0 ? round1((cancelCount / cancelDenominator) * 100) : null;

  const reasonMap = new Map<string, { reasonId: string; label: string; count: number }>();
  for (const ev of windowCancellations) {
    const existing = reasonMap.get(ev.reasonId);
    if (existing) {
      existing.count++;
    } else {
      reasonMap.set(ev.reasonId, {
        reasonId: ev.reasonId,
        label: ev.reasonLabel,
        count: 1,
      });
    }
  }
  const allReasons: CancellationReasonRank[] = Array.from(reasonMap.values())
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
    .map((r) => ({
      reasonId: r.reasonId,
      label: r.label,
      count: r.count,
      sharePercent: cancelCount > 0 ? round1((r.count / cancelCount) * 100) : 0,
    }));

  // 7. Complication Rates
  const pct = (n: number) => (totalCompleted > 0 ? round1((n / totalCompleted) * 100) : null);

  let pneumothoraxCount = 0;
  let bleedG3Count = 0;
  let bleedG4Count = 0;
  let sedationIntubationCount = 0;
  let sedationReversalCount = 0;
  let sedationCombinedCount = 0;
  let escalationCount = 0;

  for (const c of completedCases) {
    if (c.complicationPneumothorax) pneumothoraxCount++;
    if (c.bleedingNashvilleGrade === 3) bleedG3Count++;
    if (c.bleedingNashvilleGrade === 4) bleedG4Count++;
    if (c.sedationUnplannedIntubation) sedationIntubationCount++;
    if (c.sedationReversalAgentUsed) sedationReversalCount++;
    if (c.sedationUnplannedIntubation || c.sedationReversalAgentUsed) {
      sedationCombinedCount++;
    }
    if (c.unplannedEscalationAdmission) escalationCount++;
  }

  const bleedCombinedCount = bleedG3Count + bleedG4Count;
  const pneumoRate = pct(pneumothoraxCount);
  const bleedCombinedRate = pct(bleedCombinedCount);
  const sedationCombinedRate = pct(sedationCombinedCount);
  const escalationRate = pct(escalationCount);

  return {
    startDate: window.startDate,
    endDate: window.endDate,
    label: window.label,
    shortLabel: window.shortLabel,
    completedCases: totalCompleted,
    fcots: {
      ratePercent: fcotsRate,
      onTimeCount,
      totalFirstCases: firstCases.length,
      status: evaluateGoalStatus(
        fcotsRate,
        config.metricGoals.fcotsPercent,
        "higher_is_better"
      ),
    },
    turnover: {
      medianMinutes: turnoverMedian,
      meanMinutes: turnoverMean,
      validCount: validGaps.length,
      excludedOutlierCount: excludedOutliers,
      status: evaluateGoalStatus(
        turnoverMedian,
        config.metricGoals.turnoverMinutes,
        "lower_is_better"
      ),
    },
    procedureDuration: {
      avgVarianceMinutes,
      withinBlockPercent,
      withinBlockCount,
      avgActualMinutes,
      measuredCount: measuredDurationCount,
      status: evaluateGoalStatus(
        withinBlockPercent,
        config.metricGoals.blockAdherencePercent,
        "higher_is_better"
      ),
    },
    utilization: {
      ratePercent: utilizationRate,
      occupiedMinutes: round1(occupiedMinutes),
      validTurnoverMinutes: round1(validTurnoverMinutes),
      availableMinutes: round1(availableMinutes),
      operationalDaysCount,
      status: evaluateGoalStatus(
        utilizationRate,
        config.metricGoals.utilizationPercent,
        "higher_is_better"
      ),
    },
    volumeAndMix: {
      totalCases: totalCompleted,
      byTier,
    },
    preScopePrep: {
      avgWheelsInToReadyMinutes:
        wiToReadyMean !== null ? round1(wiToReadyMean) : null,
      measuredCount: wiToReadyMins.length,
    },
    phaseBreakdown: {
      avgWheelsInToReadyMinutes:
        wiToReadyMean !== null ? round1(wiToReadyMean) : null,
      avgReadyToScopeInMinutes:
        readyToScopeMean !== null ? round1(readyToScopeMean) : null,
      avgScopeDurationMinutes:
        scopePhaseMean !== null ? round1(scopePhaseMean) : null,
      avgScopeOutToWheelsOutMinutes:
        scopeOutToWoMean !== null ? round1(scopeOutToWoMean) : null,
      avgTotalRoomMinutes:
        totalRoomMean !== null ? round1(totalRoomMean) : null,
      measuredCount: fullPhaseCount,
    },
    utilizationHeatmap,
    caseContext,
    delayDrivers: {
      totalTagged: totalDelayTagged,
      fcotsDelayedTagged,
      turnoverDelayedTagged,
      topReasons: allDelayReasons.slice(0, 5),
      allReasons: allDelayReasons,
    },
    cancellations: {
      count: cancelCount,
      denominator: cancelDenominator,
      ratePercent: cancellationRate,
      topReasons: allReasons.slice(0, 3),
      allReasons,
      status: evaluateGoalStatus(
        cancellationRate,
        config.metricGoals.cancellationRatePercent,
        "lower_is_better"
      ),
    },
    complications: {
      pneumothorax: {
        count: pneumothoraxCount,
        ratePercent: pneumoRate,
        status: evaluateGoalStatus(
          pneumoRate,
          config.metricGoals.pneumothoraxPercent,
          "lower_is_better"
        ),
      },
      bleeding: {
        combinedCount: bleedCombinedCount,
        combinedRatePercent: bleedCombinedRate,
        grade3Count: bleedG3Count,
        grade3RatePercent: pct(bleedG3Count),
        grade4Count: bleedG4Count,
        grade4RatePercent: pct(bleedG4Count),
        status: evaluateGoalStatus(
          bleedCombinedRate,
          config.metricGoals.bleedingPercent,
          "lower_is_better"
        ),
      },
      sedation: {
        combinedCount: sedationCombinedCount,
        combinedRatePercent: sedationCombinedRate,
        unplannedIntubationCount: sedationIntubationCount,
        unplannedIntubationRatePercent: pct(sedationIntubationCount),
        reversalAgentCount: sedationReversalCount,
        reversalAgentRatePercent: pct(sedationReversalCount),
        status: evaluateGoalStatus(
          sedationCombinedRate,
          config.metricGoals.sedationPercent,
          "lower_is_better"
        ),
      },
      unplannedEscalation: {
        count: escalationCount,
        ratePercent: escalationRate,
        status: evaluateGoalStatus(
          escalationRate,
          config.metricGoals.escalationPercent,
          "lower_is_better"
        ),
      },
    },
  };
}

function calcDeltaVsAvg(
  current: number | null,
  series: Array<number | null>
): number | null {
  if (current === null) return null;
  const nonNull = series.filter((v): v is number => v !== null);
  if (nonNull.length === 0) return null;
  const avg = nonNull.reduce((acc, v) => acc + v, 0) / nonNull.length;
  return round1(current - avg);
}

export function buildReportCard(
  cases: CaseMetricInput[],
  cancellations: CancellationMetricInput[],
  referenceDateStr: string,
  suiteName: string,
  config: MetricsConfig
): ReportCardPayload {
  const weekWindows = getCompletedWeekWindows(referenceDateStr, 4);
  const weeklyMetrics = weekWindows.map((w) =>
    computeWindowMetrics(cases, cancellations, w, config)
  );

  const lastWeekWindow = weekWindows[weekWindows.length - 1];
  const lastWeek = weeklyMetrics[weeklyMetrics.length - 1];

  const monthlyStart = weekWindows[0].startDate;
  const monthlyEnd = lastWeekWindow.endDate;
  const monthlyWindow = {
    startDate: monthlyStart,
    endDate: monthlyEnd,
    label: `Rolling 4 Weeks (${weekWindows[0].shortLabel}–${lastWeekWindow.label})`,
    shortLabel: "4-Wk",
  };

  const monthly = computeWindowMetrics(cases, cancellations, monthlyWindow, config);

  const weeklyTrend: TrendPoint[] = weeklyMetrics.map((wm) => ({
    label: wm.label,
    shortLabel: wm.shortLabel,
    startDate: wm.startDate,
    endDate: wm.endDate,
    fcotsPercent: wm.fcots.ratePercent,
    turnoverMedian: wm.turnover.medianMinutes,
    blockAdherencePercent: wm.procedureDuration.withinBlockPercent,
    avgVarianceMinutes: wm.procedureDuration.avgVarianceMinutes,
    utilizationPercent: wm.utilization.ratePercent,
    cancellationRatePercent: wm.cancellations.ratePercent,
    completedCases: wm.completedCases,
  }));

  const completedInMonth = cases.filter(
    (c) =>
      c.status === "COMPLETED" &&
      c.operationalDate >= monthlyStart &&
      c.operationalDate <= monthlyEnd
  );
  const completedInLastWeek = completedInMonth.filter(
    (c) =>
      c.operationalDate >= lastWeekWindow.startDate &&
      c.operationalDate <= lastWeekWindow.endDate
  );

  const roomBreakdown: RoomThroughputItem[] = (config.rooms ?? []).map((room) => {
    const lwCases = completedInLastWeek.filter((c) => c.roomId === room.id);
    const moCases = completedInMonth.filter((c) => c.roomId === room.id);
    const lwTurn = computeMedian(
      extractValidTurnovers(lwCases, config.maxTurnoverMinutes).validGaps
    );
    const moTurn = computeMedian(
      extractValidTurnovers(moCases, config.maxTurnoverMinutes).validGaps
    );
    return {
      roomId: room.id,
      roomName: room.name,
      lastWeekCases: lwCases.length,
      monthlyCases: moCases.length,
      lastWeekTurnoverMedian: lwTurn !== null ? round1(lwTurn) : null,
      monthlyTurnoverMedian: moTurn !== null ? round1(moTurn) : null,
    };
  });

  return {
    generatedAt: new Date().toISOString(),
    suiteName,
    referenceDate: referenceDateStr,
    lastWeekWindow,
    monthlyWindow: {
      startDate: monthlyStart,
      endDate: monthlyEnd,
      label: monthlyWindow.label,
    },
    goals: config.metricGoals,
    lastWeek,
    monthly,
    weeklyTrend,
    roomBreakdown,
    deltasVsMonthlyAvg: {
      fcotsPercent: calcDeltaVsAvg(
        lastWeek.fcots.ratePercent,
        weeklyTrend.map((t) => t.fcotsPercent)
      ),
      turnoverMedian: calcDeltaVsAvg(
        lastWeek.turnover.medianMinutes,
        weeklyTrend.map((t) => t.turnoverMedian)
      ),
      blockAdherencePercent: calcDeltaVsAvg(
        lastWeek.procedureDuration.withinBlockPercent,
        weeklyTrend.map((t) => t.blockAdherencePercent)
      ),
      avgVarianceMinutes: calcDeltaVsAvg(
        lastWeek.procedureDuration.avgVarianceMinutes,
        weeklyTrend.map((t) => t.avgVarianceMinutes)
      ),
      utilizationPercent: calcDeltaVsAvg(
        lastWeek.utilization.ratePercent,
        weeklyTrend.map((t) => t.utilizationPercent)
      ),
      cancellationRatePercent: calcDeltaVsAvg(
        lastWeek.cancellations.ratePercent,
        weeklyTrend.map((t) => t.cancellationRatePercent)
      ),
    },
  };
}
