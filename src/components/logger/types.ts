import { MetricGoals } from "@/lib/defaults";

export type PatientClassValue = "OUTPATIENT" | "INPATIENT";
export type AnesthesiaTypeValue = "MOD_SED" | "GA" | "LOCAL";

export interface ComplexityTierDto {
  id: string;
  name: string;
  defaultBlockMinutes: number;
  defaultAnesthesiaType: AnesthesiaTypeValue;
  colorHex: string;
  isActive: boolean;
  sortOrder: number;
}

export interface CancellationReasonDto {
  id: string;
  label: string;
  isActive: boolean;
  sortOrder: number;
}

export interface PhysicianDto {
  id: string;
  name: string;
  isActive: boolean;
  sortOrder: number;
}

export interface DelayReasonDto {
  id: string;
  label: string;
  category: "BOTH" | "FCOTS" | "TURNOVER" | string;
  isActive: boolean;
  sortOrder: number;
}

export interface ProcedureCaseDto {
  id: string;
  caseCode: string;
  operationalDate: string;
  roomId: string;
  room: { id: string; name: string };
  complexityTierId: string;
  complexityTier: ComplexityTierDto;
  physicianId: string | null;
  physician: PhysicianDto | null;
  patientClass: PatientClassValue;
  isAddOn: boolean;
  anesthesiaType: AnesthesiaTypeValue;
  delayReasonId: string | null;
  delayReason: DelayReasonDto | null;
  isFirstCaseOfDay: boolean;
  scheduledStartOverride: string | null;
  scheduledBlockMinutes: number;
  wheelsInAt: string;
  patientReadyAt: string | null;
  physicianInRoomAt: string | null;
  scopeInAt: string | null;
  scopeOutAt: string | null;
  wheelsOutAt: string | null;
  turnoverMinutes: number | null;
  turnoverExcludedForBreak?: boolean;
  status: "IN_ROOM" | "SCOPE_ACTIVE" | "SCOPE_OUT" | "COMPLETED";
  complicationPneumothorax: boolean;
  bleedingNashvilleGrade: 3 | 4 | null;
  sedationUnplannedIntubation: boolean;
  sedationReversalAgentUsed: boolean;
  unplannedEscalationAdmission: boolean;
  createdAt: string;
}

export interface CancellationEventDto {
  id: string;
  operationalDate: string;
  reasonId: string;
  reason: CancellationReasonDto;
  complexityTierId: string | null;
  complexityTier: ComplexityTierDto | null;
  loggedAt: string;
}

export interface RoomStateDto {
  id: string;
  name: string;
  sortOrder: number;
  liveStatus:
    | "IDLE"
    | "IN_ROOM"
    | "SCOPE_ACTIVE"
    | "SCOPE_OUT"
    | "TURNOVER"
    | "ON_BREAK"
    | "DAY_ENDED";
  isDayEnded: boolean;
  breakStartedAt: string | null;
  breakExcludedTurnover: boolean;
  completedTodayCount: number;
  totalTodayCount: number;
  nextIsFirstCase: boolean;
  activeCase: ProcedureCaseDto | null;
  lastCompletedAt: string | null;
  lastPhysicianId: string | null;
}

export interface LoggerStateDto {
  operationalDate: string;
  serverNow: string;
  settings: {
    suiteName: string;
    operationalStartTime: string;
    operationalEndTime: string;
    operationalDays: number[];
    defaultFirstCaseTime: string;
    fcotsMilestone: "WHEELS_IN" | "SCOPE_IN";
    fcotsGraceMinutes: number;
    maxTurnoverMinutes: number;
    pinEnabled: boolean;
    metricGoals: MetricGoals;
  };
  rooms: RoomStateDto[];
  complexityTiers: ComplexityTierDto[];
  cancellationReasons: CancellationReasonDto[];
  physicians: PhysicianDto[];
  delayReasons: DelayReasonDto[];
  recentCasesToday: ProcedureCaseDto[];
  recentCancellationsToday: CancellationEventDto[];
}

export interface ComplicationFlags {
  complicationPneumothorax: boolean;
  bleedingNashvilleGrade: 3 | 4 | null;
  sedationUnplannedIntubation: boolean;
  sedationReversalAgentUsed: boolean;
  unplannedEscalationAdmission: boolean;
}

export function formatElapsedMMSS(startIso: string, nowMs: number, endIso?: string | null): string {
  const startMs = new Date(startIso).getTime();
  const targetMs = endIso ? new Date(endIso).getTime() : nowMs;
  const totalSec = Math.max(0, Math.floor((targetMs - startMs) / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function formatTimeClock(iso: string | null): string {
  if (!iso) return "—";
  const dt = new Date(iso);
  return `${String(dt.getHours()).padStart(2, "0")}:${String(dt.getMinutes()).padStart(2, "0")}`;
}

export function countFlaggedComplications(flags: ComplicationFlags): number {
  let n = 0;
  if (flags.complicationPneumothorax) n++;
  if (flags.bleedingNashvilleGrade !== null) n++;
  if (flags.sedationUnplannedIntubation) n++;
  if (flags.sedationReversalAgentUsed) n++;
  if (flags.unplannedEscalationAdmission) n++;
  return n;
}

export function evaluateCaseFcots(
  c: ProcedureCaseDto,
  defaultFirstCaseTime: string,
  fcotsMilestone: "WHEELS_IN" | "SCOPE_IN",
  fcotsGraceMinutes: number
): "ON_TIME" | "LATE" | "PENDING" | null {
  if (!c.isFirstCaseOfDay) return null;
  const targetHHMM = c.scheduledStartOverride || defaultFirstCaseTime;
  const [y, m, d] = c.operationalDate.split("-").map(Number);
  const [hh, mm] = targetHHMM.split(":").map(Number);
  const deadlineMs = new Date(y, (m || 1) - 1, d || 1, hh || 0, mm || 0, 0, 0).getTime() + fcotsGraceMinutes * 60000;
  const milestoneIso = fcotsMilestone === "SCOPE_IN" ? c.scopeInAt : c.wheelsInAt;
  if (!milestoneIso) return "PENDING";
  return new Date(milestoneIso).getTime() <= deadlineMs ? "ON_TIME" : "LATE";
}
