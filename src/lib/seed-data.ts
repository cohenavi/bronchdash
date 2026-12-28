import {
  CancellationReason,
  ComplexityTier,
  DelayReason,
  Physician,
  PrismaClient,
  Room,
} from "@prisma/client";
import {
  DEFAULT_CANCELLATION_REASONS,
  DEFAULT_COMPLEXITY_TIERS,
  DEFAULT_DELAY_REASONS,
  DEFAULT_PHYSICIANS,
  DEFAULT_ROOMS,
  DEFAULT_SUITE_SETTINGS,
} from "./defaults";
import {
  addDaysToOperationalDate,
  combineDateAndHHMM,
  formatOperationalDate,
  generateAnonymousCaseCode,
  getCompletedWeekWindows,
  getIsoWeekday,
} from "./time";

function createRng(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export async function seedDemoDatabase(
  prisma: PrismaClient,
  referenceDate: Date = new Date()
) {
  const rand = createRng(20261225);

  // Clear existing transactional and config data for a clean demo reset
  await prisma.cancellationEvent.deleteMany();
  await prisma.procedureCase.deleteMany();
  await prisma.room.deleteMany();
  await prisma.complexityTier.deleteMany();
  await prisma.cancellationReason.deleteMany();
  await prisma.physician.deleteMany();
  await prisma.delayReason.deleteMany();

  await prisma.suiteSettings.upsert({
    where: { id: 1 },
    update: DEFAULT_SUITE_SETTINGS,
    create: DEFAULT_SUITE_SETTINGS,
  });

  const rooms: Room[] = [];
  for (const r of DEFAULT_ROOMS) {
    rooms.push(await prisma.room.create({ data: r }));
  }

  const tiers: ComplexityTier[] = [];
  for (const t of DEFAULT_COMPLEXITY_TIERS) {
    tiers.push(await prisma.complexityTier.create({ data: t }));
  }

  const reasons: CancellationReason[] = [];
  for (const cr of DEFAULT_CANCELLATION_REASONS) {
    reasons.push(await prisma.cancellationReason.create({ data: cr }));
  }

  const physicians: Physician[] = [];
  for (const p of DEFAULT_PHYSICIANS) {
    physicians.push(await prisma.physician.create({ data: p }));
  }

  const delayReasons: DelayReason[] = [];
  for (const dr of DEFAULT_DELAY_REASONS) {
    delayReasons.push(await prisma.delayReason.create({ data: dr }));
  }

  const todayStr = formatOperationalDate(referenceDate);
  // Seed 5 weeks total: 4 completed Mon-Sun weeks + earlier days of current week (up to yesterday)
  const completedWeeks = getCompletedWeekWindows(todayStr, 4);
  const startDate = completedWeeks[0].startDate;
  const yesterdayStr = addDaysToOperationalDate(todayStr, -1);

  // Weighted tier picker: Robot 25%, EBUS 35%, TBBx 23%, Airway 17%
  const pickTier = (roomIdx: number) => {
    const r = rand();
    if (roomIdx === 2) {
      // Pleural 3 does slightly more TBBx & Airway + some EBUS
      if (r < 0.12) return tiers[0]; // Robot
      if (r < 0.42) return tiers[1]; // EBUS
      if (r < 0.72) return tiers[2]; // TBBx
      return tiers[3]; // Airway
    }
    if (r < 0.28) return tiers[0]; // Robot
    if (r < 0.64) return tiers[1]; // EBUS
    if (r < 0.85) return tiers[2]; // TBBx
    return tiers[3]; // Airway
  };

  // Weighted cancellation reason picker so Top 3 Root Causes emerge clearly
  const pickReason = () => {
    const r = rand();
    if (r < 0.28) return reasons[0]; // Patient No-Show
    if (r < 0.50) return reasons[1]; // NPO Violation
    if (r < 0.70) return reasons[2]; // Anticoagulation Not Held
    if (r < 0.83) return reasons[3]; // Acute Medical Instability
    if (r < 0.91) return reasons[4]; // Equipment / Technical Delay
    if (r < 0.96) return reasons[5]; // Staffing / Room Availability
    return reasons[6]; // Patient Declined
  };

  let cursor = startDate;
  let totalCasesCreated = 0;
  let totalCancellationsCreated = 0;

  // Track last week start/end to guarantee representative safety events in Last Week
  const lastWeek = completedWeeks[completedWeeks.length - 1];
  let lastWeekCaseIndex = 0;

  while (cursor <= yesterdayStr) {
    const weekday = getIsoWeekday(cursor);
    if (weekday >= 1 && weekday <= 5) {
      const inLastWeek = cursor >= lastWeek.startDate && cursor <= lastWeek.endDate;
      // Determine week index (0..3 for completed weeks, 4 for current week)
      const weekIdx = completedWeeks.findIndex(
        (w) => cursor >= w.startDate && cursor <= w.endDate
      );

      for (let roomIdx = 0; roomIdx < rooms.length; roomIdx++) {
        const room = rooms[roomIdx];
        // Assign a primary attending physician to this room block for the day
        const roomDayPhysician =
          physicians[Math.floor(rand() * physicians.length)];
        // 3 to 4 cases per room per operational day (yields ~45-55 cases/week across 3 rooms)
        const casesInRoom = roomIdx === 2 ? (rand() < 0.55 ? 3 : 2) : rand() < 0.6 ? 4 : 3;

        let priorWheelsOut: Date | null = null;
        let currentCursorMin = 8 * 60 + 30; // Default 08:30 first case target

        for (let seq = 1; seq <= casesInRoom; seq++) {
          const isFirst = seq === 1;
          const tier = pickTier(roomIdx);

          let wheelsInAt: Date;
          let turnoverMinutes: number | null = null;

          if (isFirst) {
            // Week-over-week slight improvement in FCOTS (~78% -> ~87%)
            const onTimeProb = weekIdx === 0 ? 0.76 : weekIdx === 1 ? 0.8 : weekIdx === 2 ? 0.84 : 0.87;
            const offsetMin =
              rand() < onTimeProb
                ? -Math.floor(rand() * 14) // 0 to 13 min early
                : 3 + Math.floor(rand() * 18); // 3 to 20 min late
            const startMin = 8 * 60 + 30 + offsetMin;
            wheelsInAt = combineDateAndHHMM(cursor, "00:00");
            wheelsInAt = new Date(wheelsInAt.getTime() + startMin * 60000);
          } else {
            // Turnover between 14 and 29 min normally; occasional intentional 135-150 min afternoon gap
            const isLongGap = seq === casesInRoom && roomIdx === 2 && rand() < 0.14;
            const gapMin = isLongGap
              ? 130 + Math.floor(rand() * 25)
              : Math.round((15 + rand() * 11 + (weekIdx === 0 ? 3 : 0)) * 10) / 10;
            wheelsInAt = new Date(priorWheelsOut!.getTime() + gapMin * 60000);
            turnoverMinutes = gapMin;
          }

          // Check we don't drift way past 17:15
          const wheelsInMinOfDay =
            wheelsInAt.getHours() * 60 + wheelsInAt.getMinutes();
          if (wheelsInMinOfDay > 16 * 60 + 25) break;

          // Pre-scope prep: 9-16 min, split into Patient Ready (first time-out done) + Physician in Room
          const prepMin = 9 + Math.floor(rand() * 8);
          const scopeInAt = new Date(wheelsInAt.getTime() + prepMin * 60000);
          const readyOffsetMin = Math.min(prepMin - 3, 4 + Math.floor(rand() * 4)); // 4-7 min after Wheels In
          const patientReadyAt = new Date(wheelsInAt.getTime() + readyOffsetMin * 60000);
          // Physician arrives between 1 min before Patient Ready and (prepMin - 2) min after Wheels In
          const mdDeltaFromReady = Math.floor(rand() * 6) - 1; // -1 to +4 min relative to Patient Ready
          const mdOffsetMin = Math.max(
            2,
            Math.min(prepMin - 2, readyOffsetMin + mdDeltaFromReady)
          );
          const physicianInRoomAt = new Date(wheelsInAt.getTime() + mdOffsetMin * 60000);

          // Actual scope duration relative to scheduled block
          const overBlock = rand() < 0.21;
          const varianceMin = overBlock
            ? 2 + Math.floor(rand() * 16)
            : -Math.floor(rand() * Math.min(14, Math.floor(tier.defaultBlockMinutes * 0.38)));
          const actualScopeMin = Math.max(8, tier.defaultBlockMinutes + varianceMin);
          const scopeOutAt = new Date(scopeInAt.getTime() + actualScopeMin * 60000);

          // Recovery / room exit: 8-14 min
          const exitMin = 8 + Math.floor(rand() * 7);
          const wheelsOutAt = new Date(scopeOutAt.getTime() + exitMin * 60000);

          // Structured clinical safety events (realistic low prevalence, zero PHI)
          let complicationPneumothorax = false;
          let bleedingNashvilleGrade: number | null = null;
          let sedationUnplannedIntubation = false;
          let sedationReversalAgentUsed = false;
          let unplannedEscalationAdmission = false;

          if (inLastWeek) {
            lastWeekCaseIndex++;
            // Place deterministic clinically realistic rare events in Last Week so safety panel shows real counts
            if (lastWeekCaseIndex === 9) complicationPneumothorax = true;
            if (lastWeekCaseIndex === 18) bleedingNashvilleGrade = 3;
            if (lastWeekCaseIndex === 31) sedationReversalAgentUsed = true;
          } else {
            const p = rand();
            if (p < 0.024) complicationPneumothorax = true;
            else if (p < 0.042) bleedingNashvilleGrade = 3;
            else if (p < 0.049) bleedingNashvilleGrade = 4;
            else if (p < 0.059) sedationReversalAgentUsed = true;
            else if (p < 0.066) sedationUnplannedIntubation = true;
            else if (p < 0.075) unplannedEscalationAdmission = true;
          }

          // Case context pills (realistic bronchoscopy suite mix, zero patient PHI)
          const classRoll = rand();
          const patientClass =
            classRoll < 0.72 ? "OUTPATIENT" : classRoll < 0.92 ? "INPATIENT" : "ICU";
          const isAddOn = patientClass === "ICU" ? rand() < 0.65 : patientClass === "INPATIENT" ? rand() < 0.35 : rand() < 0.08;
          const anesthesiaType =
            tier.name === "Robot"
              ? "GA"
              : tier.name === "EBUS"
                ? rand() < 0.65
                  ? "GA"
                  : "MAC"
                : rand() < 0.55
                  ? "MOD_SED"
                  : rand() < 0.85
                    ? "MAC"
                    : "GA";

          // Assign delay reason when FCOTS is late or turnover exceeds 20m goal
          let delayReasonId: string | null = null;
          const isLateFcots =
            isFirst && wheelsInAt.getHours() * 60 + wheelsInAt.getMinutes() > 8 * 60 + 30;
          const isLongTurnover =
            !isFirst && turnoverMinutes !== null && turnoverMinutes > 20 && turnoverMinutes <= 120;
          if (isLateFcots) {
            const fcotsReasons = delayReasons.filter((d) => d.category !== "TURNOVER");
            delayReasonId =
              fcotsReasons[Math.floor(rand() * fcotsReasons.length)]?.id ?? null;
          } else if (isLongTurnover && rand() < 0.78) {
            const turnoverReasons = delayReasons.filter((d) => d.category !== "FCOTS");
            delayReasonId =
              turnoverReasons[Math.floor(rand() * turnoverReasons.length)]?.id ?? null;
          }

          await prisma.procedureCase.create({
            data: {
              caseCode: generateAnonymousCaseCode(roomIdx + 1, seq),
              operationalDate: cursor,
              roomId: room.id,
              complexityTierId: tier.id,
              physicianId: roomDayPhysician.id,
              patientClass,
              isAddOn,
              anesthesiaType,
              delayReasonId,
              isFirstCaseOfDay: isFirst,
              scheduledStartOverride: null,
              scheduledBlockMinutes: tier.defaultBlockMinutes,
              wheelsInAt,
              patientReadyAt,
              physicianInRoomAt,
              scopeInAt,
              scopeOutAt,
              wheelsOutAt,
              turnoverMinutes,
              status: "COMPLETED",
              complicationPneumothorax,
              bleedingNashvilleGrade,
              sedationUnplannedIntubation,
              sedationReversalAgentUsed,
              unplannedEscalationAdmission,
            },
          });

          totalCasesCreated++;
          priorWheelsOut = wheelsOutAt;
          currentCursorMin = wheelsOutAt.getHours() * 60 + wheelsOutAt.getMinutes();
          void currentCursorMin;
        }
      }

      // Same-day cancellations (~0 to 1 per operational day, ~3 per week)
      const cancelProb = inLastWeek ? 0.58 : 0.65;
      if (rand() < cancelProb) {
        const reason = pickReason();
        const tier = pickTier(0);
        const loggedAt = combineDateAndHHMM(
          cursor,
          `${String(8 + Math.floor(rand() * 6)).padStart(2, "0")}:${String(
            Math.floor(rand() * 60)
          ).padStart(2, "0")}`
        );
        await prisma.cancellationEvent.create({
          data: {
            operationalDate: cursor,
            reasonId: reason.id,
            complexityTierId: tier.id,
            loggedAt,
          },
        });
        totalCancellationsCreated++;
      }
    }

    cursor = addDaysToOperationalDate(cursor, 1);
  }

  return {
    rooms: rooms.length,
    physicians: physicians.length,
    complexityTiers: tiers.length,
    cancellationReasons: reasons.length,
    cases: totalCasesCreated,
    cancellations: totalCancellationsCreated,
    startDate,
    endDate: yesterdayStr,
  };
}
