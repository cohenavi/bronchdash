export interface MetricThreshold {
  target: number;
  warning: number;
}

export interface MetricGoals {
  fcotsPercent: MetricThreshold;
  turnoverMinutes: MetricThreshold;
  blockAdherencePercent: MetricThreshold;
  utilizationPercent: MetricThreshold;
  cancellationRatePercent: MetricThreshold;
  pneumothoraxPercent: MetricThreshold;
  bleedingPercent: MetricThreshold;
  sedationPercent: MetricThreshold;
  escalationPercent: MetricThreshold;
}

export const DEFAULT_METRIC_GOALS: MetricGoals = {
  fcotsPercent: { target: 85, warning: 75 },
  turnoverMinutes: { target: 20, warning: 28 },
  blockAdherencePercent: { target: 80, warning: 70 },
  utilizationPercent: { target: 75, warning: 65 },
  cancellationRatePercent: { target: 5, warning: 8 },
  pneumothoraxPercent: { target: 2, warning: 4 },
  bleedingPercent: { target: 1.5, warning: 3 },
  sedationPercent: { target: 1, warning: 2.5 },
  escalationPercent: { target: 1, warning: 2.5 },
};

export const DEFAULT_ROOMS = [
  { name: "Bronch 1", sortOrder: 0 },
  { name: "Bronch 2", sortOrder: 1 },
  { name: "Pleural 3", sortOrder: 2 },
] as const;

export const DEFAULT_COMPLEXITY_TIERS = [
  { name: "Robot", defaultBlockMinutes: 75, defaultAnesthesiaType: "GA", colorHex: "#0284c7", sortOrder: 0 },
  { name: "EBUS", defaultBlockMinutes: 45, defaultAnesthesiaType: "MOD_SED", colorHex: "#0d9488", sortOrder: 1 },
  { name: "TBBx", defaultBlockMinutes: 30, defaultAnesthesiaType: "MOD_SED", colorHex: "#d97706", sortOrder: 2 },
  { name: "Airway", defaultBlockMinutes: 15, defaultAnesthesiaType: "MOD_SED", colorHex: "#475569", sortOrder: 3 },
] as const;

export const DEFAULT_CANCELLATION_REASONS = [
  { label: "Patient No-Show", sortOrder: 0 },
  { label: "NPO Violation", sortOrder: 1 },
  { label: "Anticoagulation Not Held", sortOrder: 2 },
  { label: "Acute Medical Instability", sortOrder: 3 },
  { label: "Equipment / Technical Delay", sortOrder: 4 },
  { label: "Staffing / Room Availability", sortOrder: 5 },
  { label: "Patient Declined", sortOrder: 6 },
] as const;

export const DEFAULT_PHYSICIANS = [
  { name: "Alnijoumi", sortOrder: 0 },
  { name: "Cohen", sortOrder: 1 },
  { name: "Debiane", sortOrder: 2 },
  { name: "Diaz", sortOrder: 3 },
  { name: "Kapadia", sortOrder: 4 },
  { name: "Kassab", sortOrder: 5 },
  { name: "Peralta", sortOrder: 6 },
  { name: "Simoff", sortOrder: 7 },
] as const;

export const DEFAULT_DELAY_REASONS = [
  { label: "Pre-Op / Patient Late", category: "BOTH", sortOrder: 0 },
  { label: "Anesthesia Delay", category: "BOTH", sortOrder: 1 },
  { label: "Inpatient Transport", category: "BOTH", sortOrder: 2 },
  { label: "Room Turnover / Cleaning", category: "TURNOVER", sortOrder: 3 },
  { label: "Scope / Robot Setup", category: "BOTH", sortOrder: 4 },
  { label: "Attending Delay", category: "BOTH", sortOrder: 5 },
  { label: "Consent / Paperwork", category: "FCOTS", sortOrder: 6 },
] as const;

export const PATIENT_CLASS_OPTIONS = [
  { value: "OUTPATIENT", label: "Outpatient", shortLabel: "OP" },
  { value: "INPATIENT", label: "Inpatient", shortLabel: "IP" },
] as const;

export const ANESTHESIA_TYPE_OPTIONS = [
  { value: "MOD_SED", label: "Mod Sed", shortLabel: "Mod Sed" },
  { value: "GA", label: "General (GA)", shortLabel: "GA" },
  { value: "LOCAL", label: "Local", shortLabel: "Local" },
] as const;

export type AnesthesiaType = (typeof ANESTHESIA_TYPE_OPTIONS)[number]["value"];

export function normalizeAnesthesiaType(value: string | null | undefined): AnesthesiaType {
  if (value === "GA") return "GA";
  if (value === "LOCAL") return "LOCAL";
  return "MOD_SED";
}

export function formatAnesthesiaShortLabel(value: string | null | undefined): string {
  if (value === "GA") return "GA";
  if (value === "LOCAL") return "Local";
  return "Mod Sed";
}

export const DEFAULT_SUITE_SETTINGS = {
  id: 1,
  suiteName: "Bronchoscopy Suite",
  operationalStartTime: "07:30",
  operationalEndTime: "16:30",
  operationalDaysJson: "[1,2,3,4,5]",
  defaultFirstCaseTime: "08:30",
  fcotsMilestone: "WHEELS_IN" as const,
  fcotsGraceMinutes: 0,
  maxTurnoverMinutes: 120,
  adminPin: "1234",
  metricGoalsJson: JSON.stringify(DEFAULT_METRIC_GOALS),
  dashboardConfigJson: null as string | null,
};

export function parseMetricGoals(json: string | null | undefined): MetricGoals {
  if (!json) return { ...DEFAULT_METRIC_GOALS };
  try {
    const parsed = JSON.parse(json) as Partial<MetricGoals>;
    return {
      fcotsPercent: parsed.fcotsPercent ?? DEFAULT_METRIC_GOALS.fcotsPercent,
      turnoverMinutes: parsed.turnoverMinutes ?? DEFAULT_METRIC_GOALS.turnoverMinutes,
      blockAdherencePercent:
        parsed.blockAdherencePercent ?? DEFAULT_METRIC_GOALS.blockAdherencePercent,
      utilizationPercent: parsed.utilizationPercent ?? DEFAULT_METRIC_GOALS.utilizationPercent,
      cancellationRatePercent:
        parsed.cancellationRatePercent ?? DEFAULT_METRIC_GOALS.cancellationRatePercent,
      pneumothoraxPercent:
        parsed.pneumothoraxPercent ?? DEFAULT_METRIC_GOALS.pneumothoraxPercent,
      bleedingPercent: parsed.bleedingPercent ?? DEFAULT_METRIC_GOALS.bleedingPercent,
      sedationPercent: parsed.sedationPercent ?? DEFAULT_METRIC_GOALS.sedationPercent,
      escalationPercent: parsed.escalationPercent ?? DEFAULT_METRIC_GOALS.escalationPercent,
    };
  } catch {
    return { ...DEFAULT_METRIC_GOALS };
  }
}

export function parseOperationalDays(json: string | null | undefined): number[] {
  if (!json) return [1, 2, 3, 4, 5];
  try {
    const parsed = JSON.parse(json);
    if (Array.isArray(parsed)) {
      const valid = parsed
        .map((n) => Number(n))
        .filter((n) => Number.isInteger(n) && n >= 1 && n <= 7);
      if (valid.length > 0) return Array.from(new Set(valid)).sort((a, b) => a - b);
    }
  } catch {
    // fallback
  }
  return [1, 2, 3, 4, 5];
}
