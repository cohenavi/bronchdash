import { describe, expect, it } from "vitest";
import { DEFAULT_METRIC_GOALS } from "./defaults";
import {
  buildReportCard,
  CancellationMetricInput,
  CaseMetricInput,
  computeWindowMetrics,
  evaluateGoalStatus,
  MetricsConfig,
} from "./metrics";
import { combineDateAndHHMM } from "./time";

function makeConfig(overrides: Partial<MetricsConfig> = {}): MetricsConfig {
  return {
    operationalStartTime: "07:30",
    operationalEndTime: "16:30",
    operationalDays: [1, 2, 3, 4, 5],
    defaultFirstCaseTime: "08:30",
    fcotsMilestone: "WHEELS_IN",
    fcotsGraceMinutes: 0,
    maxTurnoverMinutes: 120,
    activeRoomCount: 2,
    metricGoals: DEFAULT_METRIC_GOALS,
    complexityTiers: [
      { id: "robot", name: "Robot", colorHex: "#0284c7", defaultBlockMinutes: 75, isActive: true },
      { id: "ebus", name: "EBUS", colorHex: "#0d9488", defaultBlockMinutes: 45, isActive: true },
      { id: "tbbx", name: "TBBx", colorHex: "#d97706", defaultBlockMinutes: 30, isActive: true },
      { id: "airway", name: "Airway", colorHex: "#475569", defaultBlockMinutes: 15, isActive: true },
    ],
    ...overrides,
  };
}

function makeCase(overrides: Partial<CaseMetricInput> = {}): CaseMetricInput {
  const date = overrides.operationalDate ?? "2026-12-14";
  const wheelsInAt = overrides.wheelsInAt ?? combineDateAndHHMM(date, "08:30");
  const scopeInAt = overrides.scopeInAt !== undefined ? overrides.scopeInAt : new Date(wheelsInAt.getTime() + 10 * 60000);
  const scopeOutAt =
    overrides.scopeOutAt !== undefined
      ? overrides.scopeOutAt
      : scopeInAt
      ? new Date(scopeInAt.getTime() + 40 * 60000)
      : null;
  const wheelsOutAt =
    overrides.wheelsOutAt !== undefined
      ? overrides.wheelsOutAt
      : scopeOutAt
      ? new Date(scopeOutAt.getTime() + 10 * 60000)
      : null;

  return {
    id: overrides.id ?? "c1",
    operationalDate: date,
    roomId: overrides.roomId ?? "rm1",
    complexityTierId: overrides.complexityTierId ?? "ebus",
    isFirstCaseOfDay: overrides.isFirstCaseOfDay ?? true,
    scheduledStartOverride: overrides.scheduledStartOverride ?? null,
    scheduledBlockMinutes: overrides.scheduledBlockMinutes ?? 45,
    wheelsInAt,
    patientReadyAt: overrides.patientReadyAt ?? null,
    scopeInAt,
    scopeOutAt,
    wheelsOutAt,
    turnoverExcludedForBreak: overrides.turnoverExcludedForBreak ?? false,
    anesthesiaType: overrides.anesthesiaType,
    status: overrides.status ?? "COMPLETED",
    complicationPneumothorax: overrides.complicationPneumothorax ?? false,
    bleedingNashvilleGrade: overrides.bleedingNashvilleGrade ?? null,
    sedationUnplannedIntubation: overrides.sedationUnplannedIntubation ?? false,
    sedationReversalAgentUsed: overrides.sedationReversalAgentUsed ?? false,
    unplannedEscalationAdmission: overrides.unplannedEscalationAdmission ?? false,
  };
}

const WEEK_WIN = {
  startDate: "2026-12-14",
  endDate: "2026-12-20",
  label: "Dec 14–20",
  shortLabel: "12/14",
};

describe("metrics engine", () => {
  describe("FCOTS calculation", () => {
    it("handles exact target match, late start, grace period, scheduledStartOverride, and SCOPE_IN milestone", () => {
      const cases: CaseMetricInput[] = [
        // Exact target match (08:30 <= 08:30) -> ON TIME
        makeCase({
          id: "fc-exact",
          operationalDate: "2026-12-14",
          roomId: "rm1",
          isFirstCaseOfDay: true,
          wheelsInAt: combineDateAndHHMM("2026-12-14", "08:30"),
          scopeInAt: combineDateAndHHMM("2026-12-14", "08:40"),
        }),
        // 4 min late (08:34) -> LATE with 0 grace, ON TIME with 5 min grace
        makeCase({
          id: "fc-grace",
          operationalDate: "2026-12-14",
          roomId: "rm2",
          isFirstCaseOfDay: true,
          wheelsInAt: combineDateAndHHMM("2026-12-14", "08:34"),
          scopeInAt: combineDateAndHHMM("2026-12-14", "08:45"),
        }),
        // 15 min late (08:45) -> always LATE
        makeCase({
          id: "fc-late",
          operationalDate: "2026-12-15",
          roomId: "rm1",
          isFirstCaseOfDay: true,
          wheelsInAt: combineDateAndHHMM("2026-12-15", "08:45"),
          scopeInAt: combineDateAndHHMM("2026-12-15", "08:55"),
        }),
        // Scheduled start override to 09:30, started 09:28 -> ON TIME
        makeCase({
          id: "fc-override",
          operationalDate: "2026-12-15",
          roomId: "rm2",
          isFirstCaseOfDay: true,
          scheduledStartOverride: "09:30",
          wheelsInAt: combineDateAndHHMM("2026-12-15", "09:28"),
          scopeInAt: combineDateAndHHMM("2026-12-15", "09:38"),
        }),
        // Not a first case -> excluded from FCOTS denominator
        makeCase({
          id: "non-fc",
          operationalDate: "2026-12-15",
          roomId: "rm2",
          isFirstCaseOfDay: false,
          wheelsInAt: combineDateAndHHMM("2026-12-15", "11:00"),
        }),
      ];

      // 0 grace, WHEELS_IN -> 2/4 = 50%
      const resZeroGrace = computeWindowMetrics(cases, [], WEEK_WIN, makeConfig({ fcotsGraceMinutes: 0 }));
      expect(resZeroGrace.fcots.totalFirstCases).toBe(4);
      expect(resZeroGrace.fcots.onTimeCount).toBe(2);
      expect(resZeroGrace.fcots.ratePercent).toBe(50);

      // 5 min grace, WHEELS_IN -> 3/4 = 75%
      const resFiveGrace = computeWindowMetrics(cases, [], WEEK_WIN, makeConfig({ fcotsGraceMinutes: 5 }));
      expect(resFiveGrace.fcots.onTimeCount).toBe(3);
      expect(resFiveGrace.fcots.ratePercent).toBe(75);
      expect(resFiveGrace.fcots.status).toBe("WARNING");

      // SCOPE_IN mode with 10 min grace: fc-exact (08:40 <= 08:40) and fc-override (09:38 <= 09:40) -> 2/4 = 50%
      const resScopeIn = computeWindowMetrics(
        cases,
        [],
        WEEK_WIN,
        makeConfig({ fcotsMilestone: "SCOPE_IN", fcotsGraceMinutes: 10 })
      );
      expect(resScopeIn.fcots.onTimeCount).toBe(2);
      expect(resScopeIn.fcots.ratePercent).toBe(50);
    });
  });

  describe("Room Turnover calculation", () => {
    it("computes median and mean while excluding cross-day gaps and gaps exceeding maxTurnoverMinutes", () => {
      const cases: CaseMetricInput[] = [
        // Day 1 Room 1: Case 1 ends 09:30, Case 2 starts 09:45 (15m), ends 10:30, Case 3 starts 10:55 (25m), ends 11:45, Case 4 starts 14:15 (150m -> EXCLUDED > 120m)
        makeCase({
          id: "d1-r1-1",
          operationalDate: "2026-12-14",
          roomId: "rm1",
          wheelsInAt: combineDateAndHHMM("2026-12-14", "08:30"),
          wheelsOutAt: combineDateAndHHMM("2026-12-14", "09:30"),
        }),
        makeCase({
          id: "d1-r1-2",
          operationalDate: "2026-12-14",
          roomId: "rm1",
          isFirstCaseOfDay: false,
          wheelsInAt: combineDateAndHHMM("2026-12-14", "09:45"),
          wheelsOutAt: combineDateAndHHMM("2026-12-14", "10:30"),
        }),
        makeCase({
          id: "d1-r1-3",
          operationalDate: "2026-12-14",
          roomId: "rm1",
          isFirstCaseOfDay: false,
          wheelsInAt: combineDateAndHHMM("2026-12-14", "10:55"),
          wheelsOutAt: combineDateAndHHMM("2026-12-14", "11:45"),
        }),
        makeCase({
          id: "d1-r1-4-long-gap",
          operationalDate: "2026-12-14",
          roomId: "rm1",
          isFirstCaseOfDay: false,
          wheelsInAt: combineDateAndHHMM("2026-12-14", "14:15"),
          wheelsOutAt: combineDateAndHHMM("2026-12-14", "15:00"),
        }),
        // Day 2 Room 1: Case 1 starts 08:30 (cross-day gap must be excluded), ends 09:15; Case 2 starts 09:35 (20m)
        makeCase({
          id: "d2-r1-1",
          operationalDate: "2026-12-15",
          roomId: "rm1",
          wheelsInAt: combineDateAndHHMM("2026-12-15", "08:30"),
          wheelsOutAt: combineDateAndHHMM("2026-12-15", "09:15"),
        }),
        makeCase({
          id: "d2-r1-2",
          operationalDate: "2026-12-15",
          roomId: "rm1",
          isFirstCaseOfDay: false,
          wheelsInAt: combineDateAndHHMM("2026-12-15", "09:35"),
          wheelsOutAt: combineDateAndHHMM("2026-12-15", "10:20"),
        }),
        // Day 2 Room 2: Case 1 ends 09:20, Case 2 starts 09:50 (30m)
        makeCase({
          id: "d2-r2-1",
          operationalDate: "2026-12-15",
          roomId: "rm2",
          wheelsInAt: combineDateAndHHMM("2026-12-15", "08:30"),
          wheelsOutAt: combineDateAndHHMM("2026-12-15", "09:20"),
        }),
        makeCase({
          id: "d2-r2-2",
          operationalDate: "2026-12-15",
          roomId: "rm2",
          isFirstCaseOfDay: false,
          wheelsInAt: combineDateAndHHMM("2026-12-15", "09:50"),
          wheelsOutAt: combineDateAndHHMM("2026-12-15", "10:40"),
        }),
      ];

      // Valid turnovers: [15, 20, 25, 30] -> median = 22.5, mean = 22.5, excludedOutlierCount = 1
      const res = computeWindowMetrics(cases, [], WEEK_WIN, makeConfig({ maxTurnoverMinutes: 120 }));
      expect(res.turnover.validCount).toBe(4);
      expect(res.turnover.excludedOutlierCount).toBe(1);
      expect(res.turnover.medianMinutes).toBe(22.5);
      expect(res.turnover.meanMinutes).toBe(22.5);
      expect(res.turnover.status).toBe("WARNING");
    });

    it("excludes same-day gaps marked as staff breaks from turnover metrics", () => {
      const cases: CaseMetricInput[] = [
        makeCase({
          id: "brk-1",
          operationalDate: "2026-12-14",
          roomId: "rm1",
          wheelsInAt: combineDateAndHHMM("2026-12-14", "08:30"),
          wheelsOutAt: combineDateAndHHMM("2026-12-14", "09:15"),
        }),
        // 15m normal turnover
        makeCase({
          id: "brk-2",
          operationalDate: "2026-12-14",
          roomId: "rm1",
          isFirstCaseOfDay: false,
          wheelsInAt: combineDateAndHHMM("2026-12-14", "09:30"),
          wheelsOutAt: combineDateAndHHMM("2026-12-14", "10:15"),
        }),
        // 55m lunch/staff break -> excluded even though <= 120m maxTurnoverMinutes
        makeCase({
          id: "brk-3-after-break",
          operationalDate: "2026-12-14",
          roomId: "rm1",
          isFirstCaseOfDay: false,
          turnoverExcludedForBreak: true,
          wheelsInAt: combineDateAndHHMM("2026-12-14", "11:10"),
          wheelsOutAt: combineDateAndHHMM("2026-12-14", "11:55"),
        }),
      ];

      const res = computeWindowMetrics(cases, [], WEEK_WIN, makeConfig({ maxTurnoverMinutes: 120 }));
      expect(res.turnover.validCount).toBe(1);
      expect(res.turnover.excludedOutlierCount).toBe(1);
      expect(res.turnover.medianMinutes).toBe(15);
      expect(res.turnover.meanMinutes).toBe(15);
    });
  });

  describe("Procedure Duration variance vs scheduled block time", () => {
    it("computes average signed variance and % within scheduled block", () => {
      const cases: CaseMetricInput[] = [
        // 45m block, actual 35m -> -10m (within)
        makeCase({
          id: "dur-1",
          scheduledBlockMinutes: 45,
          scopeInAt: combineDateAndHHMM("2026-12-14", "08:40"),
          scopeOutAt: combineDateAndHHMM("2026-12-14", "09:15"),
        }),
        // 75m block, actual 75m -> 0m (exact match -> within)
        makeCase({
          id: "dur-2",
          scheduledBlockMinutes: 75,
          scopeInAt: combineDateAndHHMM("2026-12-14", "10:00"),
          scopeOutAt: combineDateAndHHMM("2026-12-14", "11:15"),
        }),
        // 30m block, actual 46m -> +16m (over)
        makeCase({
          id: "dur-3",
          scheduledBlockMinutes: 30,
          scopeInAt: combineDateAndHHMM("2026-12-14", "12:00"),
          scopeOutAt: combineDateAndHHMM("2026-12-14", "12:46"),
        }),
      ];

      const res = computeWindowMetrics(cases, [], WEEK_WIN, makeConfig());
      // Variances: [-10, 0, +16] -> mean = +2.0 min; within block = 2/3 = 66.7%
      expect(res.procedureDuration.measuredCount).toBe(3);
      expect(res.procedureDuration.avgVarianceMinutes).toBe(2);
      expect(res.procedureDuration.withinBlockCount).toBe(2);
      expect(res.procedureDuration.withinBlockPercent).toBe(66.7);
      expect(res.procedureDuration.status).toBe("NEEDS_ATTENTION");
    });
  });

  describe("Suite Utilization Rate", () => {
    it("computes (occupied + valid turnover) / total available minutes across active rooms", () => {
      // Single-day window (Mon 2026-12-14), 2 active rooms, 08:00-12:00 (240 min/room = 480 available min)
      const oneDayWin = {
        startDate: "2026-12-14",
        endDate: "2026-12-14",
        label: "Dec 14",
        shortLabel: "12/14",
      };
      const cases: CaseMetricInput[] = [
        // Room 1 Case 1: 08:00-09:00 (60m occupied)
        makeCase({
          id: "u1",
          roomId: "rm1",
          wheelsInAt: combineDateAndHHMM("2026-12-14", "08:00"),
          wheelsOutAt: combineDateAndHHMM("2026-12-14", "09:00"),
        }),
        // Room 1 Case 2: 09:20-10:40 (20m valid turnover + 80m occupied)
        makeCase({
          id: "u2",
          roomId: "rm1",
          isFirstCaseOfDay: false,
          wheelsInAt: combineDateAndHHMM("2026-12-14", "09:20"),
          wheelsOutAt: combineDateAndHHMM("2026-12-14", "10:40"),
        }),
        // Room 2 Case 1: 08:00-11:20 (200m occupied)
        makeCase({
          id: "u3",
          roomId: "rm2",
          wheelsInAt: combineDateAndHHMM("2026-12-14", "08:00"),
          wheelsOutAt: combineDateAndHHMM("2026-12-14", "11:20"),
        }),
      ];
      // Occupied = 60 + 80 + 200 = 340m; valid turnover = 20m; numerator = 360m
      // Available = 1 day * 2 rooms * 240m = 480m -> 360 / 480 = 75.0%
      const res = computeWindowMetrics(
        cases,
        [],
        oneDayWin,
        makeConfig({
          operationalStartTime: "08:00",
          operationalEndTime: "12:00",
          activeRoomCount: 2,
        })
      );
      expect(res.utilization.occupiedMinutes).toBe(340);
      expect(res.utilization.validTurnoverMinutes).toBe(20);
      expect(res.utilization.availableMinutes).toBe(480);
      expect(res.utilization.ratePercent).toBe(75);
      expect(res.utilization.status).toBe("MEETING_GOAL");
    });
  });

  describe("Same-Day Cancellations & Root Cause Ranking", () => {
    it("uses completed + cancellations as denominator and ranks Top 3 root causes", () => {
      const cases = Array.from({ length: 18 }, (_, i) =>
        makeCase({ id: `c-${i}`, operationalDate: "2026-12-15" })
      );
      const cancellations: CancellationMetricInput[] = [
        { id: "x1", operationalDate: "2026-12-14", reasonId: "r1", reasonLabel: "Patient No-Show", complexityTierId: "ebus" },
        { id: "x2", operationalDate: "2026-12-15", reasonId: "r1", reasonLabel: "Patient No-Show", complexityTierId: "tbbx" },
        { id: "x3", operationalDate: "2026-12-16", reasonId: "r2", reasonLabel: "NPO Violation", complexityTierId: "robot" },
        { id: "x4", operationalDate: "2026-12-17", reasonId: "r3", reasonLabel: "Anticoagulation Not Held", complexityTierId: null },
        { id: "x5", operationalDate: "2026-12-18", reasonId: "r2", reasonLabel: "NPO Violation", complexityTierId: "ebus" },
        { id: "x6", operationalDate: "2026-12-18", reasonId: "r1", reasonLabel: "Patient No-Show", complexityTierId: "airway" },
        { id: "x7", operationalDate: "2026-12-18", reasonId: "r4", reasonLabel: "Equipment Delay", complexityTierId: null },
      ];
      // 7 cancellations / (18 + 7) = 7/25 = 28.0%
      const res = computeWindowMetrics(cases, cancellations, WEEK_WIN, makeConfig());
      expect(res.cancellations.count).toBe(7);
      expect(res.cancellations.denominator).toBe(25);
      expect(res.cancellations.ratePercent).toBe(28);
      expect(res.cancellations.topReasons).toHaveLength(3);
      expect(res.cancellations.topReasons[0]).toMatchObject({ label: "Patient No-Show", count: 3 });
      expect(res.cancellations.topReasons[1]).toMatchObject({ label: "NPO Violation", count: 2 });
      expect(res.cancellations.topReasons[2]).toMatchObject({ label: "Anticoagulation Not Held", count: 1 });
    });
  });

  describe("Complication rates", () => {
    it("calculates Pneumothorax, Nashville Grade 3/4 bleeding, Sedation sub-events, and Unplanned Escalation", () => {
      const cases: CaseMetricInput[] = Array.from({ length: 50 }, (_, i) =>
        makeCase({
          id: `comp-${i}`,
          operationalDate: "2026-12-16",
          complicationPneumothorax: i === 0 || i === 1, // 2/50 = 4.0%
          bleedingNashvilleGrade: i === 2 || i === 3 ? 3 : i === 4 ? 4 : null, // G3=2 (4%), G4=1 (2%), Combined=3 (6%)
          sedationUnplannedIntubation: i === 5, // 1/50 = 2%
          sedationReversalAgentUsed: i === 5 || i === 6, // 2/50 = 4%, Combined distinct cases = 2/50 = 4%
          unplannedEscalationAdmission: i === 7, // 1/50 = 2%
        })
      );

      const res = computeWindowMetrics(cases, [], WEEK_WIN, makeConfig());
      expect(res.complications.pneumothorax).toMatchObject({
        count: 2,
        ratePercent: 4,
        status: "WARNING",
      });
      expect(res.complications.bleeding).toMatchObject({
        combinedCount: 3,
        combinedRatePercent: 6,
        grade3Count: 2,
        grade3RatePercent: 4,
        grade4Count: 1,
        grade4RatePercent: 2,
        status: "NEEDS_ATTENTION",
      });
      expect(res.complications.sedation).toMatchObject({
        combinedCount: 2,
        combinedRatePercent: 4,
        unplannedIntubationCount: 1,
        unplannedIntubationRatePercent: 2,
        reversalAgentCount: 2,
        reversalAgentRatePercent: 4,
        status: "NEEDS_ATTENTION",
      });
      expect(res.complications.unplannedEscalation).toMatchObject({
        count: 1,
        ratePercent: 2,
        status: "WARNING",
      });
    });
  });

  describe("Report Card 4-week rolling structure & goal evaluation", () => {
    it("builds 4 completed Mon–Sun weekly buckets and computes directional deltas", () => {
      const cases: CaseMetricInput[] = [
        makeCase({ id: "w1", operationalDate: "2026-11-24", wheelsInAt: combineDateAndHHMM("2026-11-24", "08:40") }),
        makeCase({ id: "w2", operationalDate: "2026-12-01", wheelsInAt: combineDateAndHHMM("2026-12-01", "08:25") }),
        makeCase({ id: "w3", operationalDate: "2026-12-08", wheelsInAt: combineDateAndHHMM("2026-12-08", "08:28") }),
        makeCase({ id: "w4", operationalDate: "2026-12-15", wheelsInAt: combineDateAndHHMM("2026-12-15", "08:20") }),
      ];
      const rc = buildReportCard(cases, [], "2026-12-25", "Bronchoscopy Suite", makeConfig());
      expect(rc.weeklyTrend).toHaveLength(4);
      expect(rc.lastWeekWindow.startDate).toBe("2026-12-14");
      expect(rc.lastWeekWindow.endDate).toBe("2026-12-20");
      expect(rc.lastWeek.fcots.ratePercent).toBe(100);
      // Weekly FCOTS: [0, 100, 100, 100] -> avg 75 -> delta +25
      expect(rc.deltasVsMonthlyAvg.fcotsPercent).toBe(25);
      expect(evaluateGoalStatus(null, { target: 85, warning: 75 }, "higher_is_better")).toBe("NO_DATA");
    });
  });

  describe("Case Phase Breakdown calculation", () => {
    it("computes average minutes for Wheels In -> Ready -> Scope In -> Scope Out -> Wheels Out", () => {
      const cases: CaseMetricInput[] = [
        // Case 1: WI 08:30 -> Ready 08:36 (6m) -> Scope In 08:40 (4m) -> Scope Out 09:20 (40m) -> WO 09:30 (10m) = 60m
        makeCase({
          id: "ph-1",
          operationalDate: "2026-12-14",
          wheelsInAt: combineDateAndHHMM("2026-12-14", "08:30"),
          patientReadyAt: combineDateAndHHMM("2026-12-14", "08:36"),
          scopeInAt: combineDateAndHHMM("2026-12-14", "08:40"),
          scopeOutAt: combineDateAndHHMM("2026-12-14", "09:20"),
          wheelsOutAt: combineDateAndHHMM("2026-12-14", "09:30"),
        }),
        // Case 2: WI 10:00 -> Ready 10:10 (10m) -> Scope In 10:16 (6m) -> Scope Out 10:46 (30m) -> WO 10:54 (8m) = 54m
        makeCase({
          id: "ph-2",
          operationalDate: "2026-12-14",
          isFirstCaseOfDay: false,
          wheelsInAt: combineDateAndHHMM("2026-12-14", "10:00"),
          patientReadyAt: combineDateAndHHMM("2026-12-14", "10:10"),
          scopeInAt: combineDateAndHHMM("2026-12-14", "10:16"),
          scopeOutAt: combineDateAndHHMM("2026-12-14", "10:46"),
          wheelsOutAt: combineDateAndHHMM("2026-12-14", "10:54"),
        }),
      ];

      const res = computeWindowMetrics(cases, [], WEEK_WIN, makeConfig());
      expect(res.phaseBreakdown).toEqual({
        avgWheelsInToReadyMinutes: 8,
        avgReadyToScopeInMinutes: 5,
        avgScopeDurationMinutes: 35,
        avgScopeOutToWheelsOutMinutes: 9,
        avgTotalRoomMinutes: 57,
        measuredCount: 2,
      });
    });
  });

  describe("Day-of-Week x Hour-of-Day Utilization Heatmap", () => {
    it("computes per-weekday hourly utilization percentages, GA counts, and peak/quietest slots", () => {
      // 2 active rooms, operational 08:00-12:00 (4 full hourly slots: 8a, 9a, 10a, 11a)
      // On Monday 2026-12-14:
      //   Room 1: 08:00-09:30 (60m in 8a, 30m in 9a) GA
      //   Room 2: 08:00-09:00 (60m in 8a) MOD_SED
      // -> Mon 8a: 120m occupied / (1 * 2 * 60 = 120m available) = 100%, 2 cases, 1 GA
      // -> Mon 9a: 30m occupied / 120m available = 25%, 1 case, 1 GA
      const cases: CaseMetricInput[] = [
        makeCase({
          id: "hm-1",
          operationalDate: "2026-12-14",
          roomId: "rm1",
          anesthesiaType: "GA",
          wheelsInAt: combineDateAndHHMM("2026-12-14", "08:00"),
          wheelsOutAt: combineDateAndHHMM("2026-12-14", "09:30"),
        }),
        makeCase({
          id: "hm-2",
          operationalDate: "2026-12-14",
          roomId: "rm2",
          anesthesiaType: "MOD_SED",
          wheelsInAt: combineDateAndHHMM("2026-12-14", "08:00"),
          wheelsOutAt: combineDateAndHHMM("2026-12-14", "09:00"),
        }),
      ];

      const res = computeWindowMetrics(
        cases,
        [],
        WEEK_WIN,
        makeConfig({
          activeRoomCount: 2,
          operationalStartTime: "08:00",
          operationalEndTime: "12:00",
          operationalDays: [1, 2, 3, 4, 5],
        })
      );

      expect(res.utilizationHeatmap.hours.map((h) => h.label)).toEqual([
        "8a",
        "9a",
        "10a",
        "11a",
      ]);
      const monRow = res.utilizationHeatmap.rows.find((r) => r.weekday === 1)!;
      const mon8a = monRow.cells.find((c) => c.hour === 8)!;
      const mon9a = monRow.cells.find((c) => c.hour === 9)!;
      expect(mon8a.utilizationPercent).toBe(100);
      expect(mon8a.caseCount).toBe(2);
      expect(mon8a.gaCaseCount).toBe(1);
      expect(mon9a.utilizationPercent).toBe(25);
      expect(mon9a.gaCaseCount).toBe(1);
      expect(res.utilizationHeatmap.peakSlot).toEqual({
        dayLabel: "Mon",
        hourLabel: "8a",
        utilizationPercent: 100,
      });
      expect(res.utilizationHeatmap.quietestSlot?.utilizationPercent).toBe(0);
    });
  });
});
