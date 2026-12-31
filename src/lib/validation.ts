import { z } from "zod";

const HHMM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

export const hhmmSchema = z.string().regex(HHMM_REGEX, "Expected HH:mm (24h)");
export const operationalDateSchema = z
  .string()
  .regex(DATE_REGEX, "Expected YYYY-MM-DD");

export const patientClassSchema = z.enum(["OUTPATIENT", "INPATIENT"]);
export const anesthesiaTypeSchema = z.enum(["MOD_SED", "GA", "LOCAL"]);
export const delayCategorySchema = z.enum(["BOTH", "FCOTS", "TURNOVER"]);

export const createCaseSchema = z
  .object({
    roomId: z.string().min(1).max(64),
    complexityTierId: z.string().min(1).max(64),
    physicianId: z.string().min(1).max(64).nullable().optional(),
    patientClass: patientClassSchema.optional(),
    isAddOn: z.boolean().optional(),
    anesthesiaType: anesthesiaTypeSchema.optional(),
    delayReasonId: z.string().min(1).max(64).nullable().optional(),
    scheduledBlockMinutes: z.number().int().min(5).max(360).optional(),
    scheduledStartOverride: hhmmSchema.nullable().optional(),
    operationalDate: operationalDateSchema.optional(),
    wheelsInAt: z.string().datetime().optional(),
  })
  .strict();

export const updateCaseSchema = z
  .object({
    action: z
      .enum([
        "PATIENT_READY",
        "PHYSICIAN_IN_ROOM",
        "SCOPE_IN",
        "SCOPE_OUT",
        "WHEELS_OUT",
        "UNDO_STEP",
        "UPDATE_FLAGS",
        "ADJUST_TIMES",
        "SET_PHYSICIAN",
        "SET_CONTEXT",
        "SET_DELAY_REASON",
      ])
      .optional(),
    complexityTierId: z.string().min(1).max(64).optional(),
    physicianId: z.string().min(1).max(64).nullable().optional(),
    patientClass: patientClassSchema.optional(),
    isAddOn: z.boolean().optional(),
    anesthesiaType: anesthesiaTypeSchema.optional(),
    delayReasonId: z.string().min(1).max(64).nullable().optional(),
    scheduledBlockMinutes: z.number().int().min(5).max(360).optional(),
    scheduledStartOverride: hhmmSchema.nullable().optional(),
    wheelsInAt: z.string().datetime().optional(),
    patientReadyAt: z.string().datetime().nullable().optional(),
    physicianInRoomAt: z.string().datetime().nullable().optional(),
    scopeInAt: z.string().datetime().nullable().optional(),
    scopeOutAt: z.string().datetime().nullable().optional(),
    wheelsOutAt: z.string().datetime().nullable().optional(),
    complicationPneumothorax: z.boolean().optional(),
    bleedingNashvilleGrade: z
      .union([z.literal(3), z.literal(4), z.null()])
      .optional(),
    sedationUnplannedIntubation: z.boolean().optional(),
    sedationReversalAgentUsed: z.boolean().optional(),
    unplannedEscalationAdmission: z.boolean().optional(),
  })
  .strict();

export const createCancellationSchema = z
  .object({
    reasonId: z.string().min(1).max(64),
    complexityTierId: z.string().min(1).max(64).nullable().optional(),
    operationalDate: operationalDateSchema.optional(),
  })
  .strict();

export const createRoomSchema = z
  .object({
    name: z.string().trim().min(1).max(40),
    isActive: z.boolean().optional(),
    sortOrder: z.number().int().min(0).max(999).optional(),
  })
  .strict();

export const updateRoomSchema = z
  .object({
    name: z.string().trim().min(1).max(40).optional(),
    isActive: z.boolean().optional(),
    sortOrder: z.number().int().min(0).max(999).optional(),
    dayEndedDate: operationalDateSchema.nullable().optional(),
  })
  .strict();

export const endRoomDaySchema = z
  .object({
    operationalDate: operationalDateSchema.optional(),
    reopen: z.boolean().optional(),
  })
  .strict();

export const roomBreakSchema = z
  .object({
    operationalDate: operationalDateSchema.optional(),
    endBreak: z.boolean().optional(),
  })
  .strict();

export const createPhysicianSchema = z
  .object({
    name: z.string().trim().min(1).max(60),
    isActive: z.boolean().optional(),
    sortOrder: z.number().int().min(0).max(999).optional(),
  })
  .strict();

export const updatePhysicianSchema = z
  .object({
    name: z.string().trim().min(1).max(60).optional(),
    isActive: z.boolean().optional(),
    sortOrder: z.number().int().min(0).max(999).optional(),
  })
  .strict();

export const createDelayReasonSchema = z
  .object({
    label: z.string().trim().min(1).max(60),
    category: delayCategorySchema.optional(),
    isActive: z.boolean().optional(),
    sortOrder: z.number().int().min(0).max(999).optional(),
  })
  .strict();

export const updateDelayReasonSchema = z
  .object({
    label: z.string().trim().min(1).max(60).optional(),
    category: delayCategorySchema.optional(),
    isActive: z.boolean().optional(),
    sortOrder: z.number().int().min(0).max(999).optional(),
  })
  .strict();

export const createComplexityTierSchema = z
  .object({
    name: z.string().trim().min(1).max(40),
    defaultBlockMinutes: z.number().int().min(5).max(360),
    defaultAnesthesiaType: anesthesiaTypeSchema.optional(),
    colorHex: z.string().regex(HEX_COLOR_REGEX, "Expected #RRGGBB hex color"),
    isActive: z.boolean().optional(),
    sortOrder: z.number().int().min(0).max(999).optional(),
  })
  .strict();

export const updateComplexityTierSchema = z
  .object({
    name: z.string().trim().min(1).max(40).optional(),
    defaultBlockMinutes: z.number().int().min(5).max(360).optional(),
    defaultAnesthesiaType: anesthesiaTypeSchema.optional(),
    colorHex: z
      .string()
      .regex(HEX_COLOR_REGEX, "Expected #RRGGBB hex color")
      .optional(),
    isActive: z.boolean().optional(),
    sortOrder: z.number().int().min(0).max(999).optional(),
  })
  .strict();

export const createCancellationReasonSchema = z
  .object({
    label: z.string().trim().min(1).max(60),
    isActive: z.boolean().optional(),
    sortOrder: z.number().int().min(0).max(999).optional(),
  })
  .strict();

export const updateCancellationReasonSchema = z
  .object({
    label: z.string().trim().min(1).max(60).optional(),
    isActive: z.boolean().optional(),
    sortOrder: z.number().int().min(0).max(999).optional(),
  })
  .strict();

const thresholdSchema = z
  .object({
    target: z.number().min(0).max(1000),
    warning: z.number().min(0).max(1000),
  })
  .strict();

export const metricGoalsSchema = z
  .object({
    fcotsPercent: thresholdSchema,
    turnoverMinutes: thresholdSchema,
    blockAdherencePercent: thresholdSchema,
    utilizationPercent: thresholdSchema,
    cancellationRatePercent: thresholdSchema,
    pneumothoraxPercent: thresholdSchema,
    bleedingPercent: thresholdSchema,
    sedationPercent: thresholdSchema,
    escalationPercent: thresholdSchema,
  })
  .strict();

export const dashboardWidgetConfigSchema = z
  .object({
    id: z.enum([
      "fcots",
      "turnover",
      "procedureDuration",
      "utilization",
      "volumeMix",
      "cancellations",
      "complications",
      "roomThroughput",
      "weeklyScorecard",
      "delayDrivers",
      "phaseBreakdown",
      "utilizationHeatmap",
    ]),
    visible: z.boolean(),
    row: z.enum(["top", "bottom"]),
    order: z.number().int().min(0).max(50),
    size: z.enum(["compact", "standard", "wide"]),
    chartStyle: z.enum(["bar", "line", "area", "none"]).optional(),
    mixStyle: z.enum(["stacked", "donut", "bars"]).optional(),
  })
  .strict();

export const dashboardPlaylistSchema = z
  .object({
    enabled: z.boolean(),
    intervalSeconds: z.union([
      z.literal(30),
      z.literal(45),
      z.literal(60),
      z.literal(90),
    ]),
    slides: z.array(z.enum(["report_card", "live_board"])).min(1).max(4),
  })
  .strict();

export const dashboardConfigSchema = z
  .object({
    theme: z.enum(["light", "dark", "high_contrast"]),
    primaryTimeframe: z.enum(["last_week", "four_week"]),
    showGoalLines: z.boolean(),
    showDeltas: z.boolean(),
    kioskMode: z.boolean(),
    refreshSeconds: z.union([
      z.literal(0),
      z.literal(15),
      z.literal(30),
      z.literal(60),
    ]),
    playlist: dashboardPlaylistSchema.optional(),
    widgets: z.array(dashboardWidgetConfigSchema).min(1).max(20),
  })
  .strict();

export const updateSettingsSchema = z
  .object({
    suiteName: z.string().trim().min(1).max(80).optional(),
    operationalStartTime: hhmmSchema.optional(),
    operationalEndTime: hhmmSchema.optional(),
    operationalDays: z.array(z.number().int().min(1).max(7)).min(1).max(7).optional(),
    defaultFirstCaseTime: hhmmSchema.optional(),
    fcotsMilestone: z.enum(["WHEELS_IN", "SCOPE_IN"]).optional(),
    fcotsGraceMinutes: z.number().int().min(0).max(60).optional(),
    maxTurnoverMinutes: z.number().int().min(15).max(480).optional(),
    adminPin: z
      .string()
      .regex(/^\d{4,8}$/, "PIN must be 4 to 8 digits")
      .nullable()
      .optional(),
    metricGoals: metricGoalsSchema.optional(),
    dashboardConfig: dashboardConfigSchema.optional(),
  })
  .strict();

export const verifyPinSchema = z
  .object({
    pin: z.string().min(1).max(16),
  })
  .strict();

export const changePinSchema = z
  .object({
    currentPin: z.string().min(1).max(16),
    newPin: z.string().regex(/^\d{4,8}$/, "New PIN must be 4 to 8 digits"),
  })
  .strict();

export const adminCreateCaseSchema = z
  .object({
    operationalDate: operationalDateSchema,
    roomId: z.string().min(1).max(64),
    complexityTierId: z.string().min(1).max(64),
    physicianId: z.string().min(1).max(64).nullable().optional(),
    patientClass: patientClassSchema.optional(),
    isAddOn: z.boolean().optional(),
    anesthesiaType: anesthesiaTypeSchema.optional(),
    delayReasonId: z.string().min(1).max(64).nullable().optional(),
    scheduledBlockMinutes: z.number().int().min(5).max(360),
    scheduledStartOverride: hhmmSchema.nullable().optional(),
    wheelsInAt: z.string().datetime(),
    patientReadyAt: z.string().datetime().nullable().optional(),
    physicianInRoomAt: z.string().datetime().nullable().optional(),
    scopeInAt: z.string().datetime().nullable().optional(),
    scopeOutAt: z.string().datetime().nullable().optional(),
    wheelsOutAt: z.string().datetime().nullable().optional(),
    status: z.enum(["IN_ROOM", "SCOPE_ACTIVE", "SCOPE_OUT", "COMPLETED"]).optional(),
    complicationPneumothorax: z.boolean().optional(),
    bleedingNashvilleGrade: z
      .union([z.literal(3), z.literal(4), z.null()])
      .optional(),
    sedationUnplannedIntubation: z.boolean().optional(),
    sedationReversalAgentUsed: z.boolean().optional(),
    unplannedEscalationAdmission: z.boolean().optional(),
  })
  .strict();

export const adminUpdateCaseSchema = z
  .object({
    operationalDate: operationalDateSchema.optional(),
    roomId: z.string().min(1).max(64).optional(),
    complexityTierId: z.string().min(1).max(64).optional(),
    physicianId: z.string().min(1).max(64).nullable().optional(),
    patientClass: patientClassSchema.optional(),
    isAddOn: z.boolean().optional(),
    anesthesiaType: anesthesiaTypeSchema.optional(),
    delayReasonId: z.string().min(1).max(64).nullable().optional(),
    scheduledBlockMinutes: z.number().int().min(5).max(360).optional(),
    scheduledStartOverride: hhmmSchema.nullable().optional(),
    wheelsInAt: z.string().datetime().optional(),
    patientReadyAt: z.string().datetime().nullable().optional(),
    physicianInRoomAt: z.string().datetime().nullable().optional(),
    scopeInAt: z.string().datetime().nullable().optional(),
    scopeOutAt: z.string().datetime().nullable().optional(),
    wheelsOutAt: z.string().datetime().nullable().optional(),
    status: z.enum(["IN_ROOM", "SCOPE_ACTIVE", "SCOPE_OUT", "COMPLETED"]).optional(),
    complicationPneumothorax: z.boolean().optional(),
    bleedingNashvilleGrade: z
      .union([z.literal(3), z.literal(4), z.null()])
      .optional(),
    sedationUnplannedIntubation: z.boolean().optional(),
    sedationReversalAgentUsed: z.boolean().optional(),
    unplannedEscalationAdmission: z.boolean().optional(),
  })
  .strict();

export const adminResetDatabaseSchema = z
  .object({
    mode: z.enum(["CLEAR_RECORDS", "FACTORY_RESET"]),
    confirm: z.literal("DELETE_ALL"),
  })
  .strict();

export const importSuiteConfigSchema = z
  .object({
    schemaVersion: z.literal(1),
    exportedAt: z.string().datetime().optional(),
    settings: z
      .object({
        suiteName: z.string().trim().min(1).max(80),
        operationalStartTime: hhmmSchema,
        operationalEndTime: hhmmSchema,
        operationalDays: z.array(z.number().int().min(1).max(7)).min(1).max(7),
        defaultFirstCaseTime: hhmmSchema,
        fcotsMilestone: z.enum(["WHEELS_IN", "SCOPE_IN"]),
        fcotsGraceMinutes: z.number().int().min(0).max(60),
        maxTurnoverMinutes: z.number().int().min(15).max(480),
        metricGoals: metricGoalsSchema,
        dashboardConfig: dashboardConfigSchema.optional(),
      })
      .strict(),
    rooms: z
      .array(
        z
          .object({
            name: z.string().trim().min(1).max(40),
            isActive: z.boolean().default(true),
            sortOrder: z.number().int().min(0).max(999).default(0),
          })
          .strict()
      )
      .min(1)
      .max(50),
    physicians: z
      .array(
        z
          .object({
            name: z.string().trim().min(1).max(60),
            isActive: z.boolean().default(true),
            sortOrder: z.number().int().min(0).max(999).default(0),
          })
          .strict()
      )
      .max(200),
    complexityTiers: z
      .array(
        z
          .object({
            name: z.string().trim().min(1).max(40),
            defaultBlockMinutes: z.number().int().min(5).max(360),
            defaultAnesthesiaType: anesthesiaTypeSchema.default("MOD_SED"),
            colorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
            isActive: z.boolean().default(true),
            sortOrder: z.number().int().min(0).max(999).default(0),
          })
          .strict()
      )
      .min(1)
      .max(50),
    cancellationReasons: z
      .array(
        z
          .object({
            label: z.string().trim().min(1).max(80),
            isActive: z.boolean().default(true),
            sortOrder: z.number().int().min(0).max(999).default(0),
          })
          .strict()
      )
      .max(100),
    delayReasons: z
      .array(
        z
          .object({
            label: z.string().trim().min(1).max(80),
            category: delayCategorySchema.default("BOTH"),
            isActive: z.boolean().default(true),
            sortOrder: z.number().int().min(0).max(999).default(0),
          })
          .strict()
      )
      .max(100),
  })
  .strict();

export const rollbackSnapshotSchema = z
  .object({
    filename: z
      .string()
      .trim()
      .min(4)
      .max(180)
      .regex(/^[a-zA-Z0-9._-]+\.(db|bak)$/, "Invalid snapshot filename"),
    source: z.enum(["backups", "safety"]).default("backups"),
  })
  .strict();

