export type DashboardWidgetId =
  | "fcots"
  | "turnover"
  | "procedureDuration"
  | "utilization"
  | "volumeMix"
  | "cancellations"
  | "complications"
  | "roomThroughput"
  | "weeklyScorecard"
  | "delayDrivers"
  | "phaseBreakdown"
  | "utilizationHeatmap";

export type KpiChartStyle = "bar" | "line" | "area" | "none";
export type MixDisplayStyle = "stacked" | "donut" | "bars";
export type DashboardTheme = "light" | "dark" | "high_contrast";
export type DashboardTimeframe = "last_week" | "four_week";
export type DashboardRow = "top" | "bottom";
export type WidgetSize = "compact" | "standard" | "wide";
export type PlaylistSlideId = "report_card" | "live_board";

export interface DashboardPlaylistConfig {
  enabled: boolean;
  intervalSeconds: 30 | 45 | 60 | 90;
  slides: PlaylistSlideId[];
}

export interface DashboardWidgetConfig {
  id: DashboardWidgetId;
  visible: boolean;
  row: DashboardRow;
  order: number;
  size: WidgetSize;
  chartStyle?: KpiChartStyle;
  mixStyle?: MixDisplayStyle;
}

export interface DashboardConfig {
  theme: DashboardTheme;
  primaryTimeframe: DashboardTimeframe;
  showGoalLines: boolean;
  showDeltas: boolean;
  kioskMode: boolean;
  refreshSeconds: 0 | 15 | 30 | 60;
  playlist: DashboardPlaylistConfig;
  widgets: DashboardWidgetConfig[];
}

export interface WidgetCatalogEntry {
  id: DashboardWidgetId;
  title: string;
  description: string;
  defaultRow: DashboardRow;
  supportsChartStyle?: boolean;
  supportsMixStyle?: boolean;
}

export const DASHBOARD_WIDGET_CATALOG: WidgetCatalogEntry[] = [
  {
    id: "fcots",
    title: "First Case On-Time Starts",
    description: "FCOTS % vs. target with 4-week trend",
    defaultRow: "top",
    supportsChartStyle: true,
  },
  {
    id: "turnover",
    title: "Room Turnover Time",
    description: "Median & mean same-day room turnover minutes",
    defaultRow: "top",
    supportsChartStyle: true,
  },
  {
    id: "procedureDuration",
    title: "Procedure Duration vs. Block",
    description: "Signed variance vs. scheduled block and % within block",
    defaultRow: "top",
    supportsChartStyle: true,
  },
  {
    id: "utilization",
    title: "Suite Utilization Rate",
    description: "Occupied + valid turnover hours vs. available suite hours",
    defaultRow: "top",
    supportsChartStyle: true,
  },
  {
    id: "volumeMix",
    title: "Case Volume & Procedure Mix",
    description: "Completed volume segmented by complexity tier",
    defaultRow: "bottom",
    supportsMixStyle: true,
  },
  {
    id: "cancellations",
    title: "Cancellations & No-Shows",
    description: "Same-day cancellation rate, trend, and Top 3 root causes",
    defaultRow: "bottom",
    supportsChartStyle: true,
  },
  {
    id: "complications",
    title: "Safety & Complication Rates",
    description: "Pneumothorax, Nashville Grade 3/4 bleeding, sedation & escalation",
    defaultRow: "bottom",
  },
  {
    id: "roomThroughput",
    title: "Room-by-Room Activity",
    description: "Completed cases & median turnover broken out by procedure room",
    defaultRow: "bottom",
  },
  {
    id: "weeklyScorecard",
    title: "4-Week Executive Scorecard",
    description: "Side-by-side weekly table of all key operational metrics",
    defaultRow: "bottom",
  },
  {
    id: "delayDrivers",
    title: "Top Delay Drivers",
    description: "Root causes behind late first-case starts and long room turnovers",
    defaultRow: "bottom",
  },
  {
    id: "phaseBreakdown",
    title: "Case Phase Breakdown",
    description: "Average time spent in Prep, Ready→Scope, Procedure, and Recovery Exit",
    defaultRow: "bottom",
  },
  {
    id: "utilizationHeatmap",
    title: "Utilization Heatmap (Day × Hour)",
    description: "Hourly room load by weekday to spot overloaded vs. underutilized blocks",
    defaultRow: "bottom",
  },
];

export const DEFAULT_DASHBOARD_CONFIG: DashboardConfig = {
  theme: "light",
  primaryTimeframe: "last_week",
  showGoalLines: true,
  showDeltas: true,
  kioskMode: false,
  refreshSeconds: 15,
  playlist: {
    enabled: false,
    intervalSeconds: 45,
    slides: ["report_card", "live_board"],
  },
  widgets: [
    { id: "fcots", visible: true, row: "top", order: 0, size: "standard", chartStyle: "bar" },
    { id: "turnover", visible: true, row: "top", order: 1, size: "standard", chartStyle: "bar" },
    { id: "procedureDuration", visible: true, row: "top", order: 2, size: "standard", chartStyle: "bar" },
    { id: "utilization", visible: true, row: "top", order: 3, size: "standard", chartStyle: "bar" },
    { id: "volumeMix", visible: true, row: "bottom", order: 0, size: "standard", mixStyle: "stacked" },
    { id: "cancellations", visible: true, row: "bottom", order: 1, size: "compact", chartStyle: "area" },
    { id: "complications", visible: true, row: "bottom", order: 2, size: "wide" },
    { id: "roomThroughput", visible: false, row: "bottom", order: 3, size: "standard" },
    { id: "weeklyScorecard", visible: false, row: "bottom", order: 4, size: "wide" },
    { id: "delayDrivers", visible: false, row: "bottom", order: 5, size: "standard" },
    { id: "phaseBreakdown", visible: false, row: "bottom", order: 6, size: "standard" },
    { id: "utilizationHeatmap", visible: false, row: "bottom", order: 7, size: "wide" },
  ],
};

export function parseDashboardConfig(json: string | null | undefined): DashboardConfig {
  if (!json) {
    return {
      ...DEFAULT_DASHBOARD_CONFIG,
      playlist: {
        ...DEFAULT_DASHBOARD_CONFIG.playlist,
        slides: [...DEFAULT_DASHBOARD_CONFIG.playlist.slides],
      },
      widgets: DEFAULT_DASHBOARD_CONFIG.widgets.map((w) => ({ ...w })),
    };
  }
  try {
    const parsed = JSON.parse(json) as Partial<DashboardConfig>;
    const byId = new Map<DashboardWidgetId, DashboardWidgetConfig>();
    if (Array.isArray(parsed.widgets)) {
      for (const item of parsed.widgets) {
        if (item && typeof item.id === "string") {
          byId.set(item.id as DashboardWidgetId, item);
        }
      }
    }

    const mergedWidgets: DashboardWidgetConfig[] = DEFAULT_DASHBOARD_CONFIG.widgets.map(
      (def) => {
        const custom = byId.get(def.id);
        if (!custom) return { ...def };
        return {
          id: def.id,
          visible: typeof custom.visible === "boolean" ? custom.visible : def.visible,
          row: custom.row === "top" || custom.row === "bottom" ? custom.row : def.row,
          order: typeof custom.order === "number" ? custom.order : def.order,
          size:
            custom.size === "compact" ||
            custom.size === "standard" ||
            custom.size === "wide"
              ? custom.size
              : def.size,
          chartStyle:
            custom.chartStyle === "bar" ||
            custom.chartStyle === "line" ||
            custom.chartStyle === "area" ||
            custom.chartStyle === "none"
              ? custom.chartStyle
              : def.chartStyle,
          mixStyle:
            custom.mixStyle === "stacked" ||
            custom.mixStyle === "donut" ||
            custom.mixStyle === "bars"
              ? custom.mixStyle
              : def.mixStyle,
        };
      }
    );

    const theme =
      parsed.theme === "light" ||
      parsed.theme === "dark" ||
      parsed.theme === "high_contrast"
        ? parsed.theme
        : DEFAULT_DASHBOARD_CONFIG.theme;

    const primaryTimeframe =
      parsed.primaryTimeframe === "last_week" ||
      parsed.primaryTimeframe === "four_week"
        ? parsed.primaryTimeframe
        : DEFAULT_DASHBOARD_CONFIG.primaryTimeframe;

    const refreshSeconds =
      parsed.refreshSeconds === 0 ||
      parsed.refreshSeconds === 15 ||
      parsed.refreshSeconds === 30 ||
      parsed.refreshSeconds === 60
        ? parsed.refreshSeconds
        : DEFAULT_DASHBOARD_CONFIG.refreshSeconds;

    const rawPlaylist = parsed.playlist;
    const validSlides = Array.isArray(rawPlaylist?.slides)
      ? rawPlaylist.slides.filter(
          (s): s is PlaylistSlideId => s === "report_card" || s === "live_board"
        )
      : [];
    const playlist: DashboardPlaylistConfig = {
      enabled:
        typeof rawPlaylist?.enabled === "boolean"
          ? rawPlaylist.enabled
          : DEFAULT_DASHBOARD_CONFIG.playlist.enabled,
      intervalSeconds:
        rawPlaylist?.intervalSeconds === 30 ||
        rawPlaylist?.intervalSeconds === 45 ||
        rawPlaylist?.intervalSeconds === 60 ||
        rawPlaylist?.intervalSeconds === 90
          ? rawPlaylist.intervalSeconds
          : DEFAULT_DASHBOARD_CONFIG.playlist.intervalSeconds,
      slides:
        validSlides.length > 0
          ? Array.from(new Set(validSlides))
          : [...DEFAULT_DASHBOARD_CONFIG.playlist.slides],
    };

    return {
      theme,
      primaryTimeframe,
      showGoalLines:
        typeof parsed.showGoalLines === "boolean"
          ? parsed.showGoalLines
          : DEFAULT_DASHBOARD_CONFIG.showGoalLines,
      showDeltas:
        typeof parsed.showDeltas === "boolean"
          ? parsed.showDeltas
          : DEFAULT_DASHBOARD_CONFIG.showDeltas,
      kioskMode:
        typeof parsed.kioskMode === "boolean"
          ? parsed.kioskMode
          : DEFAULT_DASHBOARD_CONFIG.kioskMode,
      refreshSeconds,
      playlist,
      widgets: mergedWidgets,
    };
  } catch {
    return {
      ...DEFAULT_DASHBOARD_CONFIG,
      playlist: {
        ...DEFAULT_DASHBOARD_CONFIG.playlist,
        slides: [...DEFAULT_DASHBOARD_CONFIG.playlist.slides],
      },
      widgets: DEFAULT_DASHBOARD_CONFIG.widgets.map((w) => ({ ...w })),
    };
  }
}
