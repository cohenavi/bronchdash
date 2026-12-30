"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Building2,
  CalendarX2,
  CheckCircle2,
  Clock,
  Pause,
  Play,
  RefreshCw,
  Settings,
  ShieldCheck,
  SkipForward,
  SlidersHorizontal,
  Table2,
  Tablet,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from "recharts";
import {
  DashboardConfig,
  DashboardWidgetConfig,
  DEFAULT_DASHBOARD_CONFIG,
} from "@/lib/dashboard-config";
import { ReportCardPayload } from "@/lib/metrics";
import { LiveBoardClient } from "@/components/live/LiveBoardClient";
import { DashboardCustomizeDrawer } from "./DashboardCustomizeDrawer";
import { KpiTrendCard } from "./KpiTrendCard";
import { StatusBadge } from "./StatusBadge";

interface ReportCardApiResponse extends ReportCardPayload {
  dashboardConfig: DashboardConfig;
  adminAuthorized: boolean;
  pinEnabled: boolean;
}

function fmtPct(v: number | null): string {
  return v === null ? "—" : `${v.toFixed(1)}%`;
}

function fmtSignedMin(v: number | null): string {
  if (v === null) return "—";
  const prefix = v > 0 ? "+" : "";
  return `${prefix}${v.toFixed(1)}m`;
}

function topGridColsClass(count: number): string {
  if (count <= 1) return "grid-cols-1";
  if (count === 2) return "grid-cols-1 md:grid-cols-2";
  if (count === 3) return "grid-cols-1 md:grid-cols-3";
  return "grid-cols-1 md:grid-cols-2 xl:grid-cols-4";
}

function sizeWeight(size: DashboardWidgetConfig["size"]): number {
  if (size === "compact") return 3;
  if (size === "wide") return 5;
  return 4;
}

export function ReportCardClient() {
  const [data, setData] = useState<ReportCardApiResponse | null>(null);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [clockText, setClockText] = useState("");
  const [error, setError] = useState<string | null>(null);

  // TV Playlist Auto-Rotation state
  const [playlistSlideIdx, setPlaylistSlideIdx] = useState(0);
  const [playlistPaused, setPlaylistPaused] = useState(false);

  // Customization drawer state (live preview via draftConfig)
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [draftConfig, setDraftConfig] = useState<DashboardConfig | null>(null);
  const [savingConfig, setSavingConfig] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  const loadData = useCallback(async () => {
    try {
      const res = await fetch("/api/report-card", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load Report Card metrics");
      const json: ReportCardApiResponse = await res.json();
      setData(json);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Refresh error");
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const activeConfig: DashboardConfig =
    draftConfig ?? data?.dashboardConfig ?? DEFAULT_DASHBOARD_CONFIG;

  const playlistSlides =
    activeConfig.playlist?.enabled && activeConfig.playlist.slides.length > 0
      ? activeConfig.playlist.slides
      : (["report_card"] as const);

  const activeSlide =
    playlistSlides[playlistSlideIdx % playlistSlides.length] ?? "report_card";

  useEffect(() => {
    if (
      !activeConfig.playlist?.enabled ||
      playlistSlides.length <= 1 ||
      playlistPaused ||
      drawerOpen
    ) {
      return;
    }
    const id = setInterval(() => {
      setPlaylistSlideIdx((prev) => (prev + 1) % playlistSlides.length);
    }, activeConfig.playlist.intervalSeconds * 1000);
    return () => clearInterval(id);
  }, [
    activeConfig.playlist?.enabled,
    activeConfig.playlist?.intervalSeconds,
    playlistSlides.length,
    playlistPaused,
    drawerOpen,
  ]);

  useEffect(() => {
    const secs = activeConfig.refreshSeconds;
    if (!autoRefresh || secs === 0 || drawerOpen) return;
    const id = setInterval(loadData, secs * 1000);
    return () => clearInterval(id);
  }, [autoRefresh, activeConfig.refreshSeconds, drawerOpen, loadData]);

  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      setClockText(
        now.toLocaleString("en-US", {
          weekday: "short",
          month: "short",
          day: "numeric",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        })
      );
    };
    updateClock();
    const t = setInterval(updateClock, 15000);
    return () => clearInterval(t);
  }, []);

  const openCustomizer = () => {
    if (data) {
      setDraftConfig({
        ...data.dashboardConfig,
        widgets: data.dashboardConfig.widgets.map((w) => ({ ...w })),
      });
    }
    setDrawerOpen(true);
  };

  const handleSaveConfig = async (next: DashboardConfig) => {
    setSavingConfig(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dashboardConfig: next }),
      });
      if (!res.ok) {
        const body = await res.json();
        throw new Error(body.error || "Could not save TV dashboard layout");
      }
      setDrawerOpen(false);
      setDraftConfig(null);
      setToast("TV Dashboard layout saved");
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSavingConfig(false);
    }
  };

  if (!data) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-[#eef3f8] text-slate-700 font-semibold">
        {error ? `Error: ${error}` : "Loading Suite Report Card..."}
      </div>
    );
  }

  const { lastWeek, monthly, weeklyTrend, goals, deltasVsMonthlyAvg, roomBreakdown } =
    data;

  const isDark = activeConfig.theme === "dark";
  const isHC = activeConfig.theme === "high_contrast";
  const heroIsMonthly = activeConfig.primaryTimeframe === "four_week";
  const primaryWin = heroIsMonthly ? monthly : lastWeek;
  const compareWin = heroIsMonthly ? lastWeek : monthly;
  const compareLabel = heroIsMonthly ? "Last Wk" : "4-Wk";

  const cardSurface = isDark
    ? "bg-[#111c2e] border-slate-700/90 text-slate-100"
    : isHC
    ? "bg-white border-2 border-slate-900 text-slate-950"
    : "bg-white border-slate-200/95 text-slate-900";

  const subtleBox = isDark
    ? "bg-slate-800/70 border-slate-700 text-slate-100"
    : "bg-slate-50 border-slate-200/80 text-slate-900";

  const tickXColor = isDark ? "#cbd5e1" : "#475569";
  const tickYColor = isDark ? "#94a3b8" : "#64748b";
  const refLineColor = isDark ? "#e2e8f0" : "#0f172a";

  const topReasonsSource =
    monthly.cancellations.topReasons.length > 0
      ? monthly.cancellations.topReasons
      : lastWeek.cancellations.topReasons;
  const maxReasonCount = Math.max(1, ...topReasonsSource.map((r) => r.count));

  const cancellationSeries = weeklyTrend.map((w) => ({
    name: w.shortLabel,
    val: w.cancellationRatePercent ?? 0,
  }));

  const volumeSeries = weeklyTrend.map((w, idx) => ({
    name: w.shortLabel,
    val: w.completedCases,
    isLast: idx === weeklyTrend.length - 1,
  }));

  const visibleTop = activeConfig.widgets
    .filter((w) => w.visible && w.row === "top")
    .sort((a, b) => a.order - b.order);
  const visibleBottom = activeConfig.widgets
    .filter((w) => w.visible && w.row === "bottom")
    .sort((a, b) => a.order - b.order);

  const renderWidget = (w: DashboardWidgetConfig) => {
    switch (w.id) {
      case "fcots":
        return (
          <KpiTrendCard
            key={w.id}
            id="kpi-fcots"
            title="First Case On-Time Starts"
            heroValue={fmtPct(primaryWin.fcots.ratePercent)}
            secondaryValue={`${primaryWin.fcots.onTimeCount}/${primaryWin.fcots.totalFirstCases} on time`}
            goalLabel={`≥ ${goals.fcotsPercent.target}%`}
            status={primaryWin.fcots.status}
            delta={deltasVsMonthlyAvg.fcotsPercent}
            deltaUnit=" pts"
            higherIsBetter
            footnote={`${compareLabel} Rate: ${fmtPct(compareWin.fcots.ratePercent)}`}
            series={weeklyTrend.map((pt) => ({
              shortLabel: pt.shortLabel,
              value: pt.fcotsPercent,
            }))}
            targetLine={goals.fcotsPercent.target}
            yDomain={[0, 100]}
            chartStyle={w.chartStyle ?? "bar"}
            theme={activeConfig.theme}
            showGoalLine={activeConfig.showGoalLines}
            showDelta={activeConfig.showDeltas}
          />
        );

      case "turnover":
        return (
          <KpiTrendCard
            key={w.id}
            id="kpi-turnover"
            title="Room Turnover Time"
            heroValue={
              primaryWin.turnover.medianMinutes !== null
                ? `${primaryWin.turnover.medianMinutes.toFixed(1)}m`
                : "—"
            }
            secondaryValue={
              primaryWin.turnover.meanMinutes !== null
                ? `Mean ${primaryWin.turnover.meanMinutes.toFixed(1)}m`
                : "—"
            }
            goalLabel={`≤ ${goals.turnoverMinutes.target}m median`}
            status={primaryWin.turnover.status}
            delta={deltasVsMonthlyAvg.turnoverMedian}
            deltaUnit="m"
            higherIsBetter={false}
            footnote={`n=${primaryWin.turnover.validCount} turnovers · ${compareLabel} Med ${
              compareWin.turnover.medianMinutes !== null
                ? `${compareWin.turnover.medianMinutes.toFixed(1)}m`
                : "—"
            }`}
            series={weeklyTrend.map((pt) => ({
              shortLabel: pt.shortLabel,
              value: pt.turnoverMedian,
            }))}
            targetLine={goals.turnoverMinutes.target}
            chartStyle={w.chartStyle ?? "bar"}
            theme={activeConfig.theme}
            showGoalLine={activeConfig.showGoalLines}
            showDelta={activeConfig.showDeltas}
          />
        );

      case "procedureDuration":
        return (
          <KpiTrendCard
            key={w.id}
            id="kpi-procedure-duration"
            title="Procedure Duration vs. Block"
            heroValue={fmtSignedMin(primaryWin.procedureDuration.avgVarianceMinutes)}
            secondaryValue={`${fmtPct(primaryWin.procedureDuration.withinBlockPercent)} in block`}
            goalLabel={`≥ ${goals.blockAdherencePercent.target}% within block`}
            status={primaryWin.procedureDuration.status}
            delta={deltasVsMonthlyAvg.blockAdherencePercent}
            deltaUnit=" pts"
            higherIsBetter
            footnote={`Avg scope ${
              primaryWin.procedureDuration.avgActualMinutes !== null
                ? `${primaryWin.procedureDuration.avgActualMinutes.toFixed(1)}m`
                : "—"
            } · ${primaryWin.procedureDuration.withinBlockCount}/${primaryWin.procedureDuration.measuredCount} in block`}
            series={weeklyTrend.map((pt) => ({
              shortLabel: pt.shortLabel,
              value: pt.blockAdherencePercent,
            }))}
            targetLine={goals.blockAdherencePercent.target}
            yDomain={[0, 100]}
            chartStyle={w.chartStyle ?? "bar"}
            theme={activeConfig.theme}
            showGoalLine={activeConfig.showGoalLines}
            showDelta={activeConfig.showDeltas}
          />
        );

      case "utilization":
        return (
          <KpiTrendCard
            key={w.id}
            id="kpi-utilization"
            title="Suite Utilization Rate"
            heroValue={fmtPct(primaryWin.utilization.ratePercent)}
            secondaryValue={`${Math.round(
              (primaryWin.utilization.occupiedMinutes +
                primaryWin.utilization.validTurnoverMinutes) /
                60
            )}h / ${Math.round(primaryWin.utilization.availableMinutes / 60)}h`}
            goalLabel={`≥ ${goals.utilizationPercent.target}%`}
            status={primaryWin.utilization.status}
            delta={deltasVsMonthlyAvg.utilizationPercent}
            deltaUnit=" pts"
            higherIsBetter
            footnote={`${compareLabel} Util: ${fmtPct(compareWin.utilization.ratePercent)} · ${
              primaryWin.utilization.operationalDaysCount
            } op days`}
            series={weeklyTrend.map((pt) => ({
              shortLabel: pt.shortLabel,
              value: pt.utilizationPercent,
            }))}
            targetLine={goals.utilizationPercent.target}
            yDomain={[0, 100]}
            chartStyle={w.chartStyle ?? "bar"}
            theme={activeConfig.theme}
            showGoalLine={activeConfig.showGoalLines}
            showDelta={activeConfig.showDeltas}
          />
        );

      case "volumeMix": {
        const mixStyle = w.mixStyle ?? "stacked";
        const mixTiers = primaryWin.volumeAndMix.byTier;
        const maxTierCount = Math.max(1, ...mixTiers.map((t) => t.count));

        return (
          <article
            key={w.id}
            id="kpi-volume-mix"
            className={`rounded-2xl border shadow-xs px-5 py-4 flex flex-col justify-between min-h-0 overflow-hidden ${cardSurface}`}
          >
            <div className="min-h-0 flex flex-col">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-sky-600" />
                  <h2
                    className={`text-sm font-extrabold uppercase tracking-wider ${
                      isDark ? "text-slate-300" : "text-slate-600"
                    }`}
                  >
                    Case Volume &amp; Procedure Mix
                  </h2>
                </div>
                <span className="text-xs font-bold text-slate-400">
                  {heroIsMonthly ? "4-Week Focus" : "Last Week Focus"}
                </span>
              </div>

              <div className="mt-2.5 grid grid-cols-2 gap-3">
                <div className={`rounded-xl border px-3.5 py-2 ${subtleBox}`}>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Last Week Volume
                  </div>
                  <div className="text-3xl font-black tabular-nums leading-tight mt-0.5">
                    {lastWeek.volumeAndMix.totalCases}
                    <span className="text-sm font-bold text-slate-400 ml-1.5">
                      cases
                    </span>
                  </div>
                </div>
                <div className={`rounded-xl border px-3.5 py-2 ${subtleBox}`}>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Monthly (4-Week)
                  </div>
                  <div className="text-3xl font-black text-sky-600 tabular-nums leading-tight mt-0.5">
                    {monthly.volumeAndMix.totalCases}
                    <span className="text-sm font-bold text-slate-400 ml-1.5">
                      cases
                    </span>
                  </div>
                </div>
              </div>

              {mixStyle === "donut" ? (
                <div className="mt-3 grid grid-cols-12 items-center gap-3">
                  <div className="col-span-5 h-[148px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={mixTiers.filter((t) => t.count > 0)}
                          dataKey="count"
                          nameKey="name"
                          innerRadius="52%"
                          outerRadius="86%"
                          paddingAngle={2}
                          isAnimationActive={false}
                        >
                          {mixTiers
                            .filter((t) => t.count > 0)
                            .map((t) => (
                              <Cell key={t.tierId} fill={t.colorHex} />
                            ))}
                        </Pie>
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="col-span-7 space-y-1.5">
                    {mixTiers.slice(0, 5).map((tier) => (
                      <div
                        key={tier.tierId}
                        className="flex items-center justify-between text-xs"
                      >
                        <span className="flex items-center gap-2 font-bold truncate">
                          <span
                            className="w-3 h-3 rounded-sm shrink-0"
                            style={{ backgroundColor: tier.colorHex }}
                          />
                          <span className="truncate">{tier.name}</span>
                        </span>
                        <span className="font-mono font-bold tabular-nums shrink-0">
                          {tier.count} ({tier.percent.toFixed(0)}%)
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : mixStyle === "bars" ? (
                <div className="mt-3 space-y-2">
                  {mixTiers.slice(0, 5).map((tier) => (
                    <div key={tier.tierId} className="space-y-1">
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span className="truncate">{tier.name}</span>
                        <span className="font-mono tabular-nums">
                          {tier.count} ({tier.percent.toFixed(0)}%)
                        </span>
                      </div>
                      <div
                        className={`h-3 w-full rounded-full overflow-hidden ${
                          isDark ? "bg-slate-800" : "bg-slate-100"
                        }`}
                      >
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.max(
                              6,
                              (tier.count / maxTierCount) * 100
                            )}%`,
                            backgroundColor: tier.colorHex,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="mt-3">
                  <div
                    className={`h-5 w-full rounded-full overflow-hidden flex border ${
                      isDark
                        ? "bg-slate-800 border-slate-700"
                        : "bg-slate-100 border-slate-200"
                    }`}
                  >
                    {mixTiers
                      .filter((t) => t.count > 0)
                      .map((tier) => (
                        <div
                          key={tier.tierId}
                          style={{
                            width: `${tier.percent}%`,
                            backgroundColor: tier.colorHex,
                          }}
                          title={`${tier.name}: ${tier.count} (${tier.percent}%)`}
                          className="h-full transition-all"
                        />
                      ))}
                  </div>

                  <div className="mt-2.5 space-y-1.5">
                    <div className="grid grid-cols-12 text-[11px] font-bold uppercase tracking-wider text-slate-400 px-1">
                      <span className="col-span-5">Complexity Tier</span>
                      <span className="col-span-4 text-right">Last Week</span>
                      <span className="col-span-3 text-right">4-Week</span>
                    </div>
                    {lastWeek.volumeAndMix.byTier.slice(0, 5).map((tier) => {
                      const mTier = monthly.volumeAndMix.byTier.find(
                        (m) => m.tierId === tier.tierId
                      );
                      return (
                        <div
                          key={tier.tierId}
                          className={`grid grid-cols-12 items-center rounded-lg px-2.5 py-1.5 text-xs ${
                            isDark ? "bg-slate-800/60" : "bg-slate-50/80"
                          }`}
                        >
                          <div className="col-span-5 flex items-center gap-2 font-bold truncate">
                            <span
                              className="w-3 h-3 rounded-sm shrink-0"
                              style={{ backgroundColor: tier.colorHex }}
                            />
                            <span className="truncate">{tier.name}</span>
                          </div>
                          <div className="col-span-4 text-right font-bold tabular-nums">
                            {tier.count}{" "}
                            <span className="text-slate-400 font-semibold">
                              ({tier.percent.toFixed(0)}%)
                            </span>
                          </div>
                          <div className="col-span-3 text-right font-semibold text-slate-400 tabular-nums">
                            {mTier?.count ?? 0}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Compact Weekly Volume Bar Chart */}
            <div
              className={`pt-2 border-t mt-2 ${
                isDark ? "border-slate-800" : "border-slate-100"
              }`}
            >
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                Weekly Completed Volume
              </div>
              <div className="h-[80px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={volumeSeries}
                    margin={{ top: 4, right: 8, left: 0, bottom: 0 }}
                    barCategoryGap="28%"
                  >
                    <XAxis
                      dataKey="name"
                      tick={{ fontSize: 11, fill: tickXColor, fontWeight: 600 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: tickYColor, fontWeight: 600 }}
                      axisLine={false}
                      tickLine={false}
                      width={30}
                    />
                    <Bar dataKey="val" radius={[5, 5, 0, 0]} isAnimationActive={false}>
                      {volumeSeries.map((entry, idx) => (
                        <Cell
                          key={`v-${idx}`}
                          fill={
                            entry.isLast
                              ? "#0284c7"
                              : isDark
                              ? "#64748b"
                              : "#94a3b8"
                          }
                          fillOpacity={entry.isLast ? 1 : 0.65}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </article>
        );
      }

      case "cancellations": {
        const cStyle = w.chartStyle ?? "area";
        return (
          <article
            key={w.id}
            id="kpi-cancellations"
            className={`rounded-2xl border shadow-xs px-5 py-4 flex flex-col justify-between min-h-0 overflow-hidden ${cardSurface}`}
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CalendarX2 className="w-4 h-4 text-amber-600" />
                  <h2
                    className={`text-sm font-extrabold uppercase tracking-wider ${
                      isDark ? "text-slate-300" : "text-slate-600"
                    }`}
                  >
                    Cancellations &amp; No-Shows
                  </h2>
                </div>
                <StatusBadge status={primaryWin.cancellations.status} compact />
              </div>

              <div className="mt-2.5 flex items-baseline justify-between gap-2">
                <div className="text-4xl font-black tabular-nums leading-none">
                  {fmtPct(primaryWin.cancellations.ratePercent)}
                </div>
                <div className="text-xs font-bold text-slate-400 tabular-nums">
                  {primaryWin.cancellations.count} of{" "}
                  {primaryWin.cancellations.denominator}
                </div>
              </div>
              <div className="mt-1 flex items-center justify-between text-xs text-slate-400 font-medium">
                <span>Goal: ≤ {goals.cancellationRatePercent.target}%</span>
                <span className="tabular-nums">
                  {compareLabel}: {fmtPct(compareWin.cancellations.ratePercent)} (n=
                  {compareWin.cancellations.count})
                </span>
              </div>

              {cStyle !== "none" && (
                <div className="mt-3 h-[84px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    {cStyle === "bar" ? (
                      <BarChart
                        data={cancellationSeries}
                        margin={{ top: 6, right: 8, left: 0, bottom: 0 }}
                      >
                        <XAxis
                          dataKey="name"
                          tick={{ fontSize: 11, fill: tickXColor, fontWeight: 600 }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <YAxis
                          tick={{ fontSize: 11, fill: tickYColor, fontWeight: 600 }}
                          axisLine={false}
                          tickLine={false}
                          width={30}
                        />
                        {activeConfig.showGoalLines && (
                          <ReferenceLine
                            y={goals.cancellationRatePercent.target}
                            stroke={refLineColor}
                            strokeDasharray="4 4"
                            strokeOpacity={0.35}
                          />
                        )}
                        <Bar
                          dataKey="val"
                          fill="#d97706"
                          radius={[5, 5, 0, 0]}
                          isAnimationActive={false}
                        />
                      </BarChart>
                    ) : cStyle === "line" ? (
                      <LineChart
                        data={cancellationSeries}
                        margin={{ top: 6, right: 10, left: 0, bottom: 0 }}
                      >
                        <XAxis
                          dataKey="name"
                          tick={{ fontSize: 11, fill: tickXColor, fontWeight: 600 }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <YAxis
                          tick={{ fontSize: 11, fill: tickYColor, fontWeight: 600 }}
                          axisLine={false}
                          tickLine={false}
                          width={30}
                        />
                        {activeConfig.showGoalLines && (
                          <ReferenceLine
                            y={goals.cancellationRatePercent.target}
                            stroke={refLineColor}
                            strokeDasharray="4 4"
                            strokeOpacity={0.35}
                          />
                        )}
                        <Line
                          type="monotone"
                          dataKey="val"
                          stroke="#d97706"
                          strokeWidth={2.5}
                          dot={{ r: 4, fill: "#d97706" }}
                          isAnimationActive={false}
                        />
                      </LineChart>
                    ) : (
                      <AreaChart
                        data={cancellationSeries}
                        margin={{ top: 6, right: 8, left: 0, bottom: 0 }}
                      >
                        <XAxis
                          dataKey="name"
                          tick={{ fontSize: 11, fill: tickXColor, fontWeight: 600 }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <YAxis
                          tick={{ fontSize: 11, fill: tickYColor, fontWeight: 600 }}
                          axisLine={false}
                          tickLine={false}
                          width={30}
                        />
                        {activeConfig.showGoalLines && (
                          <ReferenceLine
                            y={goals.cancellationRatePercent.target}
                            stroke={refLineColor}
                            strokeDasharray="4 4"
                            strokeOpacity={0.35}
                          />
                        )}
                        <Area
                          type="monotone"
                          dataKey="val"
                          stroke="#d97706"
                          strokeWidth={2.5}
                          fill="#f59e0b"
                          fillOpacity={isDark ? 0.25 : 0.2}
                          isAnimationActive={false}
                        />
                      </AreaChart>
                    )}
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div
              className={`pt-3 border-t mt-2 ${
                isDark ? "border-slate-800" : "border-slate-100"
              }`}
            >
              <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                <span>Top 3 Root Causes (4-Week)</span>
                <span>Count / Share</span>
              </div>
              {topReasonsSource.length === 0 ? (
                <p className="text-xs text-slate-400 py-4 text-center">
                  Zero cancellations recorded in window
                </p>
              ) : (
                <div className="space-y-2.5">
                  {topReasonsSource.map((reason, idx) => (
                    <div key={reason.reasonId} className="space-y-1">
                      <div className="flex items-center justify-between text-xs gap-2">
                        <span className="font-bold truncate">
                          {idx + 1}. {reason.label}
                        </span>
                        <span className="font-mono font-bold tabular-nums shrink-0 opacity-85">
                          {reason.count} ({reason.sharePercent.toFixed(0)}%)
                        </span>
                      </div>
                      <div
                        className={`h-2.5 w-full rounded-full overflow-hidden ${
                          isDark ? "bg-slate-800" : "bg-slate-100"
                        }`}
                      >
                        <div
                          className="h-full rounded-full bg-amber-500"
                          style={{
                            width: `${Math.max(
                              10,
                              (reason.count / maxReasonCount) * 100
                            )}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </article>
        );
      }

      case "complications":
        return (
          <article
            key={w.id}
            id="kpi-complications-panel"
            className={`rounded-2xl border shadow-xs px-5 py-4 flex flex-col justify-between min-h-0 overflow-hidden ${cardSurface}`}
          >
            <div
              className={`flex items-center justify-between gap-2 pb-2.5 border-b ${
                isDark ? "border-slate-800" : "border-slate-100"
              }`}
            >
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-teal-600" />
                <div>
                  <h2
                    className={`text-sm font-extrabold uppercase tracking-wider ${
                      isDark ? "text-slate-200" : "text-slate-700"
                    }`}
                  >
                    Safety &amp; Complication Rates
                  </h2>
                  <p className="text-[11px] text-slate-400 font-medium">
                    Events / Completed Cases · Last Week (n={lastWeek.completedCases}) &amp; 4-Week (n=
                    {monthly.completedCases})
                  </p>
                </div>
              </div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                % (raw n)
              </span>
            </div>

            <div className="flex-1 flex flex-col justify-between gap-2 pt-2.5 min-h-0">
              <div className="grid grid-cols-12 text-[11px] font-bold uppercase tracking-wider text-slate-400 px-3">
                <span className="col-span-5">Safety Indicator</span>
                <span className="col-span-2 text-right">Last Wk</span>
                <span className="col-span-2 text-right">4-Week</span>
                <span className="col-span-3 text-right">Status</span>
              </div>

              {/* Pneumothorax */}
              <div
                className={`grid grid-cols-12 items-center rounded-xl border px-3 py-2 ${subtleBox}`}
              >
                <div className="col-span-5">
                  <div className="font-extrabold text-sm">Pneumothorax Rate</div>
                  <div className="text-[11px] text-slate-400">
                    Goal ≤ {goals.pneumothoraxPercent.target}%
                  </div>
                </div>
                <div className="col-span-2 text-right font-mono font-extrabold text-base tabular-nums">
                  {fmtPct(lastWeek.complications.pneumothorax.ratePercent)}
                  <div className="text-[11px] font-semibold text-slate-400">
                    n={lastWeek.complications.pneumothorax.count}
                  </div>
                </div>
                <div className="col-span-2 text-right font-mono font-bold text-sm opacity-80 tabular-nums">
                  {fmtPct(monthly.complications.pneumothorax.ratePercent)}
                  <div className="text-[11px] font-medium text-slate-400">
                    n={monthly.complications.pneumothorax.count}
                  </div>
                </div>
                <div className="col-span-3 flex justify-end">
                  <StatusBadge
                    status={primaryWin.complications.pneumothorax.status}
                    compact
                  />
                </div>
              </div>

              {/* Significant Bleeding (Nashville 3-4) */}
              <div className={`rounded-xl border px-3 py-2 space-y-1.5 ${subtleBox}`}>
                <div className="grid grid-cols-12 items-center">
                  <div className="col-span-5">
                    <div className="font-extrabold text-sm">
                      Significant Bleeding (Nashville 3–4)
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Goal ≤ {goals.bleedingPercent.target}% combined
                    </div>
                  </div>
                  <div className="col-span-2 text-right font-mono font-extrabold text-base tabular-nums">
                    {fmtPct(lastWeek.complications.bleeding.combinedRatePercent)}
                    <div className="text-[11px] font-semibold text-slate-400">
                      n={lastWeek.complications.bleeding.combinedCount}
                    </div>
                  </div>
                  <div className="col-span-2 text-right font-mono font-bold text-sm opacity-80 tabular-nums">
                    {fmtPct(monthly.complications.bleeding.combinedRatePercent)}
                    <div className="text-[11px] font-medium text-slate-400">
                      n={monthly.complications.bleeding.combinedCount}
                    </div>
                  </div>
                  <div className="col-span-3 flex justify-end">
                    <StatusBadge
                      status={primaryWin.complications.bleeding.status}
                      compact
                    />
                  </div>
                </div>
                <div
                  className={`grid grid-cols-2 gap-2 pt-1.5 border-t text-xs ${
                    isDark ? "border-slate-700" : "border-slate-200/70"
                  }`}
                >
                  <div
                    className={`flex items-center justify-between rounded-lg px-2.5 py-1 border ${
                      isDark
                        ? "bg-slate-900/70 border-slate-700"
                        : "bg-white border-slate-200/70"
                    }`}
                  >
                    <span
                      className={`font-bold ${
                        isDark ? "text-amber-300" : "text-amber-900"
                      }`}
                    >
                      Nashville Grade 3
                    </span>
                    <span className="font-mono font-bold tabular-nums">
                      {fmtPct(lastWeek.complications.bleeding.grade3RatePercent)} (n=
                      {lastWeek.complications.bleeding.grade3Count}) · 4W: n=
                      {monthly.complications.bleeding.grade3Count}
                    </span>
                  </div>
                  <div
                    className={`flex items-center justify-between rounded-lg px-2.5 py-1 border ${
                      isDark
                        ? "bg-slate-900/70 border-slate-700"
                        : "bg-white border-slate-200/70"
                    }`}
                  >
                    <span
                      className={`font-bold ${
                        isDark ? "text-rose-300" : "text-rose-900"
                      }`}
                    >
                      Nashville Grade 4
                    </span>
                    <span className="font-mono font-bold tabular-nums">
                      {fmtPct(lastWeek.complications.bleeding.grade4RatePercent)} (n=
                      {lastWeek.complications.bleeding.grade4Count}) · 4W: n=
                      {monthly.complications.bleeding.grade4Count}
                    </span>
                  </div>
                </div>
              </div>

              {/* Sedation-Related Adverse Events */}
              <div className={`rounded-xl border px-3 py-2 space-y-1.5 ${subtleBox}`}>
                <div className="grid grid-cols-12 items-center">
                  <div className="col-span-5">
                    <div className="font-extrabold text-sm">
                      Sedation-Related Adverse Events
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Goal ≤ {goals.sedationPercent.target}% combined
                    </div>
                  </div>
                  <div className="col-span-2 text-right font-mono font-extrabold text-base tabular-nums">
                    {fmtPct(lastWeek.complications.sedation.combinedRatePercent)}
                    <div className="text-[11px] font-semibold text-slate-400">
                      n={lastWeek.complications.sedation.combinedCount}
                    </div>
                  </div>
                  <div className="col-span-2 text-right font-mono font-bold text-sm opacity-80 tabular-nums">
                    {fmtPct(monthly.complications.sedation.combinedRatePercent)}
                    <div className="text-[11px] font-medium text-slate-400">
                      n={monthly.complications.sedation.combinedCount}
                    </div>
                  </div>
                  <div className="col-span-3 flex justify-end">
                    <StatusBadge
                      status={primaryWin.complications.sedation.status}
                      compact
                    />
                  </div>
                </div>
                <div
                  className={`grid grid-cols-2 gap-2 pt-1.5 border-t text-xs ${
                    isDark ? "border-slate-700" : "border-slate-200/70"
                  }`}
                >
                  <div
                    className={`flex items-center justify-between rounded-lg px-2.5 py-1 border ${
                      isDark
                        ? "bg-slate-900/70 border-slate-700"
                        : "bg-white border-slate-200/70"
                    }`}
                  >
                    <span className="font-bold opacity-85">Unplanned Intub.</span>
                    <span className="font-mono font-bold tabular-nums">
                      {fmtPct(
                        lastWeek.complications.sedation.unplannedIntubationRatePercent
                      )}{" "}
                      (n={lastWeek.complications.sedation.unplannedIntubationCount}) · 4W: n=
                      {monthly.complications.sedation.unplannedIntubationCount}
                    </span>
                  </div>
                  <div
                    className={`flex items-center justify-between rounded-lg px-2.5 py-1 border ${
                      isDark
                        ? "bg-slate-900/70 border-slate-700"
                        : "bg-white border-slate-200/70"
                    }`}
                  >
                    <span className="font-bold opacity-85">Reversal Agent</span>
                    <span className="font-mono font-bold tabular-nums">
                      {fmtPct(
                        lastWeek.complications.sedation.reversalAgentRatePercent
                      )}{" "}
                      (n={lastWeek.complications.sedation.reversalAgentCount}) · 4W: n=
                      {monthly.complications.sedation.reversalAgentCount}
                    </span>
                  </div>
                </div>
              </div>

              {/* Unplanned Escalation */}
              <div
                className={`grid grid-cols-12 items-center rounded-xl border px-3 py-2 ${subtleBox}`}
              >
                <div className="col-span-5">
                  <div className="font-extrabold text-sm">
                    Unplanned Escalation of Care
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Hospital admission · Goal ≤ {goals.escalationPercent.target}%
                  </div>
                </div>
                <div className="col-span-2 text-right font-mono font-extrabold text-base tabular-nums">
                  {fmtPct(lastWeek.complications.unplannedEscalation.ratePercent)}
                  <div className="text-[11px] font-semibold text-slate-400">
                    n={lastWeek.complications.unplannedEscalation.count}
                  </div>
                </div>
                <div className="col-span-2 text-right font-mono font-bold text-sm opacity-80 tabular-nums">
                  {fmtPct(monthly.complications.unplannedEscalation.ratePercent)}
                  <div className="text-[11px] font-medium text-slate-400">
                    n={monthly.complications.unplannedEscalation.count}
                  </div>
                </div>
                <div className="col-span-3 flex justify-end">
                  <StatusBadge
                    status={primaryWin.complications.unplannedEscalation.status}
                    compact
                  />
                </div>
              </div>
            </div>
          </article>
        );

      case "roomThroughput":
        return (
          <article
            key={w.id}
            id="kpi-room-throughput"
            className={`rounded-2xl border shadow-xs px-5 py-4 flex flex-col justify-between min-h-0 overflow-hidden ${cardSurface}`}
          >
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-200/30">
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-teal-600" />
                <h2
                  className={`text-sm font-extrabold uppercase tracking-wider ${
                    isDark ? "text-slate-300" : "text-slate-600"
                  }`}
                >
                  Room-by-Room Activity
                </h2>
              </div>
              <span className="text-[11px] font-bold uppercase text-slate-400">
                Cases &amp; Median Turnover
              </span>
            </div>

            <div className="flex-1 flex flex-col justify-center gap-2.5 pt-3">
              {roomBreakdown.map((rm) => (
                <div
                  key={rm.roomId}
                  className={`rounded-xl border px-4 py-3 flex items-center justify-between gap-3 ${subtleBox}`}
                >
                  <div>
                    <div className="text-base font-extrabold">{rm.roomName}</div>
                    <div className="text-xs text-slate-400 tabular-nums">
                      4-Week: {rm.monthlyCases} cases · Med Turn{" "}
                      {rm.monthlyTurnoverMedian !== null
                        ? `${rm.monthlyTurnoverMedian.toFixed(1)}m`
                        : "—"}
                    </div>
                  </div>
                  <div className="text-right tabular-nums">
                    <div className="text-2xl font-black leading-none">
                      {rm.lastWeekCases}
                      <span className="text-xs font-bold text-slate-400 ml-1">
                        last wk
                      </span>
                    </div>
                    <div className="text-xs font-mono font-bold text-teal-600 mt-0.5">
                      Turn:{" "}
                      {rm.lastWeekTurnoverMedian !== null
                        ? `${rm.lastWeekTurnoverMedian.toFixed(1)}m`
                        : "—"}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </article>
        );

      case "weeklyScorecard":
        return (
          <article
            key={w.id}
            id="kpi-weekly-scorecard"
            className={`rounded-2xl border shadow-xs px-5 py-4 flex flex-col justify-between min-h-0 overflow-hidden ${cardSurface}`}
          >
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-200/30">
              <div className="flex items-center gap-2">
                <Table2 className="w-4 h-4 text-sky-600" />
                <h2
                  className={`text-sm font-extrabold uppercase tracking-wider ${
                    isDark ? "text-slate-300" : "text-slate-600"
                  }`}
                >
                  4-Week Executive Scorecard
                </h2>
              </div>
              <span className="text-[11px] font-bold uppercase text-slate-400">
                Weekly Breakdown
              </span>
            </div>

            <div className="flex-1 flex flex-col justify-center pt-2 overflow-x-auto">
              <table className="w-full text-xs border-collapse tabular-nums">
                <thead>
                  <tr className="text-[11px] font-bold uppercase text-slate-400 border-b border-slate-200/40">
                    <th className="text-left py-2">Week</th>
                    <th className="text-right py-2">Cases</th>
                    <th className="text-right py-2">FCOTS</th>
                    <th className="text-right py-2">Turn Med</th>
                    <th className="text-right py-2">In Block</th>
                    <th className="text-right py-2">Util</th>
                    <th className="text-right py-2">Cancel</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/30">
                  {weeklyTrend.map((wk, idx) => (
                    <tr
                      key={wk.startDate}
                      className={
                        idx === weeklyTrend.length - 1
                          ? isDark
                            ? "bg-sky-950/60 font-extrabold"
                            : "bg-sky-50 font-extrabold"
                          : "font-semibold"
                      }
                    >
                      <td className="py-2.5">{wk.label}</td>
                      <td className="py-2.5 text-right font-mono">{wk.completedCases}</td>
                      <td className="py-2.5 text-right font-mono">{fmtPct(wk.fcotsPercent)}</td>
                      <td className="py-2.5 text-right font-mono">
                        {wk.turnoverMedian !== null ? `${wk.turnoverMedian.toFixed(1)}m` : "—"}
                      </td>
                      <td className="py-2.5 text-right font-mono">
                        {fmtPct(wk.blockAdherencePercent)}
                      </td>
                      <td className="py-2.5 text-right font-mono">
                        {fmtPct(wk.utilizationPercent)}
                      </td>
                      <td className="py-2.5 text-right font-mono">
                        {fmtPct(wk.cancellationRatePercent)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </article>
        );

      case "delayDrivers": {
        const delaySource =
          primaryWin.delayDrivers.topReasons.length > 0
            ? primaryWin.delayDrivers
            : monthly.delayDrivers;
        const maxDelayCount = Math.max(
          1,
          ...delaySource.topReasons.map((d) => d.count)
        );
        return (
          <article
            key={w.id}
            id="kpi-delay-drivers"
            className={`rounded-2xl border shadow-xs px-5 py-4 flex flex-col justify-between min-h-0 overflow-hidden ${cardSurface}`}
          >
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-200/30">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-500" />
                <h2
                  className={`text-sm font-extrabold uppercase tracking-wider ${
                    isDark ? "text-slate-300" : "text-slate-600"
                  }`}
                >
                  Top Delay Drivers
                </h2>
              </div>
              <span className="text-[11px] font-bold uppercase text-slate-400 tabular-nums">
                {delaySource.totalTagged} Tagged ({delaySource.fcotsDelayedTagged} FCOTS ·{" "}
                {delaySource.turnoverDelayedTagged} TO)
              </span>
            </div>

            {delaySource.topReasons.length === 0 ? (
              <div className="flex-1 flex items-center justify-center text-xs text-slate-400">
                No start or turnover delays tagged in this period.
              </div>
            ) : (
              <div className="flex-1 flex flex-col justify-center gap-2.5 pt-2">
                {delaySource.topReasons.slice(0, 5).map((item, idx) => (
                  <div key={item.reasonId} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold truncate">
                        {idx + 1}. {item.label}
                      </span>
                      <span className="font-mono font-bold text-slate-400 shrink-0 tabular-nums">
                        {item.count} ({item.sharePercent.toFixed(0)}%)
                      </span>
                    </div>
                    <div
                      className={`h-2 rounded-full overflow-hidden ${
                        isDark ? "bg-slate-800" : "bg-slate-100"
                      }`}
                    >
                      <div
                        className="h-full rounded-full bg-rose-500"
                        style={{
                          width: `${Math.max(8, (item.count / maxDelayCount) * 100)}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </article>
        );
      }

      case "phaseBreakdown": {
        const pb =
          primaryWin.phaseBreakdown.avgTotalRoomMinutes !== null
            ? primaryWin.phaseBreakdown
            : monthly.phaseBreakdown;
        const segments = [
          {
            key: "prep",
            label: "WI → Ready",
            sub: "1st Time-Out",
            minutes: pb.avgWheelsInToReadyMinutes,
            color: "#0ea5e9",
          },
          {
            key: "readyWait",
            label: "Ready → Scope",
            sub: "Pre-Scope Wait",
            minutes: pb.avgReadyToScopeInMinutes,
            color: "#f59e0b",
          },
          {
            key: "scope",
            label: "Scope In → Out",
            sub: "Procedure",
            minutes: pb.avgScopeDurationMinutes,
            color: "#0d9488",
          },
          {
            key: "exit",
            label: "Scope Out → WO",
            sub: "Recovery Exit",
            minutes: pb.avgScopeOutToWheelsOutMinutes,
            color: "#6366f1",
          },
        ];
        const sumSegments = segments.reduce((acc, s) => acc + (s.minutes ?? 0), 0);
        return (
          <article
            key={w.id}
            id="kpi-phase-breakdown"
            className={`rounded-2xl border shadow-xs px-5 py-4 flex flex-col justify-between min-h-0 overflow-hidden ${cardSurface}`}
          >
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-200/30">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-teal-500" />
                <h2
                  className={`text-sm font-extrabold uppercase tracking-wider ${
                    isDark ? "text-slate-300" : "text-slate-600"
                  }`}
                >
                  Case Phase Breakdown
                </h2>
              </div>
              <span className="text-[11px] font-bold uppercase text-slate-400 tabular-nums">
                {pb.avgTotalRoomMinutes !== null
                  ? `Avg ${pb.avgTotalRoomMinutes.toFixed(1)}m total`
                  : "No data"}
              </span>
            </div>

            {sumSegments <= 0 ? (
              <div className="flex-1 flex items-center justify-center text-xs text-slate-400">
                No completed phase timestamps in this period.
              </div>
            ) : (
              <div className="flex-1 flex flex-col justify-center gap-3 pt-2">
                {/* Stacked 4-phase horizontal bar */}
                <div
                  className={`h-6 w-full rounded-xl overflow-hidden flex ${
                    isDark ? "bg-slate-800" : "bg-slate-100"
                  }`}
                >
                  {segments.map((seg) => {
                    const val = seg.minutes ?? 0;
                    if (val <= 0) return null;
                    const pct = (val / sumSegments) * 100;
                    return (
                      <div
                        key={seg.key}
                        style={{ width: `${pct}%`, backgroundColor: seg.color }}
                        title={`${seg.label}: ${val.toFixed(1)}m (${pct.toFixed(0)}%)`}
                        className="h-full flex items-center justify-center text-[10px] font-extrabold text-white tabular-nums overflow-hidden"
                      >
                        {pct >= 14 ? `${val.toFixed(0)}m` : ""}
                      </div>
                    );
                  })}
                </div>

                {/* 4-phase legend & metrics */}
                <div className="grid grid-cols-2 gap-2">
                  {segments.map((seg) => {
                    const val = seg.minutes;
                    const pct =
                      val !== null && sumSegments > 0
                        ? Math.round((val / sumSegments) * 100)
                        : null;
                    return (
                      <div
                        key={seg.key}
                        className={`rounded-xl px-2.5 py-2 border ${
                          isDark
                            ? "bg-slate-800/60 border-slate-700"
                            : "bg-slate-50/80 border-slate-200/80"
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-400">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: seg.color }}
                          />
                          <span className="truncate">{seg.label}</span>
                        </div>
                        <div className="mt-0.5 flex items-baseline justify-between gap-1 tabular-nums">
                          <span className="text-base font-black">
                            {val !== null ? `${val.toFixed(1)}m` : "—"}
                          </span>
                          <span className="text-[11px] font-semibold text-slate-400">
                            {pct !== null ? `${pct}%` : ""}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </article>
        );
      }

      case "utilizationHeatmap": {
        // Use 4-week rolling pattern so recurring weekday/hour bottlenecks stand out clearly
        const hm = monthly.utilizationHeatmap;
        const cellClass = (pct: number | null) => {
          if (pct === null || pct <= 0) {
            return isDark
              ? "bg-slate-800/70 text-slate-500"
              : "bg-slate-100 text-slate-400";
          }
          if (pct >= 95) return "bg-rose-600 text-white";
          if (pct >= 85) return "bg-amber-500 text-white";
          if (pct >= 70) return "bg-emerald-500 text-white";
          if (pct >= 35) {
            return isDark
              ? "bg-teal-800 text-teal-100"
              : "bg-teal-200 text-teal-950";
          }
          return isDark
            ? "bg-sky-950 text-sky-300"
            : "bg-sky-100 text-sky-900";
        };

        return (
          <article
            key={w.id}
            id="kpi-utilization-heatmap"
            className={`rounded-2xl border shadow-xs px-5 py-4 flex flex-col justify-between min-h-0 overflow-hidden ${cardSurface}`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200/30">
              <div className="flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-teal-500" />
                <h2
                  className={`text-sm font-extrabold uppercase tracking-wider ${
                    isDark ? "text-slate-300" : "text-slate-600"
                  }`}
                >
                  Utilization Heatmap (4-Wk Pattern)
                </h2>
              </div>
              <div className="flex items-center gap-2 text-[10px] font-bold uppercase tabular-nums">
                {hm.peakSlot && (
                  <span className="px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-600 dark:text-amber-300">
                    Peak: {hm.peakSlot.dayLabel} {hm.peakSlot.hourLabel} ({hm.peakSlot.utilizationPercent.toFixed(0)}%)
                  </span>
                )}
                {hm.quietestSlot && (
                  <span className="px-2 py-0.5 rounded-md bg-sky-500/15 text-sky-600 dark:text-sky-300">
                    Low: {hm.quietestSlot.dayLabel} {hm.quietestSlot.hourLabel} ({hm.quietestSlot.utilizationPercent.toFixed(0)}%)
                  </span>
                )}
              </div>
            </div>

            {hm.rows.length === 0 || hm.hours.length === 0 ? (
              <div className="flex-1 flex items-center justify-center text-xs text-slate-400">
                No operational hours data available.
              </div>
            ) : (
              <div className="flex-1 flex flex-col justify-center gap-1.5 pt-2 min-h-0 overflow-x-auto">
                <div
                  className="grid gap-1 items-center"
                  style={{
                    gridTemplateColumns: `36px repeat(${hm.hours.length}, minmax(26px, 1fr))`,
                  }}
                >
                  <div />
                  {hm.hours.map((h) => (
                    <div
                      key={h.hour}
                      className="text-center text-[10px] font-bold text-slate-400 tabular-nums"
                    >
                      {h.label}
                    </div>
                  ))}
                  {hm.rows.map((row) => (
                    <div key={row.weekday} className="contents">
                      <div
                        className={`text-[11px] font-extrabold ${
                          isDark ? "text-slate-300" : "text-slate-600"
                        }`}
                      >
                        {row.dayLabel}
                      </div>
                      {row.cells.map((cell) => (
                        <div
                          key={`${row.weekday}-${cell.hour}`}
                          title={`${row.dayLabel} ${hm.hours.find((x) => x.hour === cell.hour)?.label ?? ""}: ${cell.utilizationPercent !== null ? `${cell.utilizationPercent.toFixed(0)}%` : "—"} (${cell.caseCount} cases, ${cell.gaCaseCount} GA)`}
                          className={`h-7 rounded-md flex items-center justify-center text-[10px] font-extrabold tabular-nums ${cellClass(
                            cell.utilizationPercent
                          )}`}
                        >
                          {cell.utilizationPercent !== null && cell.utilizationPercent > 0
                            ? `${Math.round(cell.utilizationPercent)}%`
                            : "·"}
                        </div>
                      ))}
                    </div>
                  ))}
                </div>

                {/* Compact color legend */}
                <div className="flex items-center justify-end gap-2.5 pt-1 text-[10px] font-semibold text-slate-400">
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-xs bg-sky-100 border border-sky-300 inline-block" />
                    &lt;35%
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-xs bg-teal-200 inline-block" />
                    35–69%
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500 inline-block" />
                    70–84%
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-xs bg-amber-500 inline-block" />
                    85–94%
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-xs bg-rose-600 inline-block" />
                    95%+
                  </span>
                </div>
              </div>
            )}
          </article>
        );
      }
    }
  };

  const hasTop = visibleTop.length > 0;
  const hasBottom = visibleBottom.length > 0;
  const rowsClass =
    hasTop && hasBottom ? "xl:grid-rows-[46fr_54fr]" : "xl:grid-rows-1";

  return (
    <div
      data-tv-theme={activeConfig.theme}
      data-tv-slide={activeSlide}
      className={`min-h-screen xl:h-screen xl:w-screen xl:overflow-hidden flex flex-col ${
        isDark
          ? "bg-[#0b1220] text-slate-100"
          : "bg-[#eef3f8] text-slate-900"
      }`}
    >
      {/* Wallboard Header */}
      <header className="bg-slate-900 text-white px-6 py-3 flex items-center justify-between gap-4 shrink-0 border-b border-slate-800">
        <div className="flex items-center gap-4 min-w-0">
          <Link
            href="/"
            className="w-10 h-10 rounded-xl bg-teal-500/20 border border-teal-400/30 flex items-center justify-center shrink-0"
            aria-label="Home"
          >
            <Activity className="w-5 h-5 text-teal-300" />
          </Link>
          <div className="min-w-0">
            <h1 className="text-2xl font-extrabold tracking-tight leading-none truncate">
              {data.suiteName} —{" "}
              {activeSlide === "live_board"
                ? "Today's Live Suite Status"
                : "Operational & Quality Report Card"}
            </h1>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-0.5 text-xs text-slate-300 mt-1 tabular-nums">
              <span>
                <strong className="text-teal-300">Last Week:</strong>{" "}
                {data.lastWeekWindow.label} (Mon–Sun)
              </span>
              <span className="text-slate-600">|</span>
              <span>
                <strong className="text-sky-300">Monthly Trend:</strong> Rolling 4 Weeks (
                {data.monthlyWindow.startDate} to {data.monthlyWindow.endDate})
              </span>
              {heroIsMonthly && (
                <>
                  <span className="text-slate-600">|</span>
                  <span className="text-amber-300 font-bold">
                    Hero View: Rolling 4 Weeks
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {activeConfig.playlist?.enabled && playlistSlides.length > 1 && (
            <div
              id="tv-playlist-controls"
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-950/80 border border-indigo-500/40 text-xs font-bold text-indigo-200"
            >
              <span className="tabular-nums">
                Slide {(playlistSlideIdx % playlistSlides.length) + 1}/{playlistSlides.length}:{" "}
                {activeSlide === "live_board" ? "Live Suite" : "Report Card"}
              </span>
              <button
                id="btn-playlist-pause"
                type="button"
                onClick={() => setPlaylistPaused((p) => !p)}
                className="p-1 rounded hover:bg-indigo-800/60"
                title={playlistPaused ? "Resume auto-rotation" : "Pause auto-rotation"}
              >
                {playlistPaused ? (
                  <Play className="w-3.5 h-3.5 text-emerald-300" />
                ) : (
                  <Pause className="w-3.5 h-3.5 text-indigo-300" />
                )}
              </button>
              <button
                id="btn-playlist-next"
                type="button"
                onClick={() =>
                  setPlaylistSlideIdx((prev) => (prev + 1) % playlistSlides.length)
                }
                className="p-1 rounded hover:bg-indigo-800/60"
                title="Next slide"
              >
                <SkipForward className="w-3.5 h-3.5 text-indigo-300" />
              </button>
            </div>
          )}

          <div className="text-right hidden md:block mr-1">
            <div className="text-sm font-bold text-white tabular-nums">
              {clockText}
            </div>
            <div className="text-[11px] text-emerald-300 font-semibold">
              Zero-PHI De-Identified Suite Display
            </div>
          </div>

          {!activeConfig.kioskMode && (
            <button
              id="btn-toggle-autorefresh"
              type="button"
              onClick={() => setAutoRefresh((v) => !v)}
              className={`px-3 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 transition-colors ${
                autoRefresh && activeConfig.refreshSeconds > 0
                  ? "bg-emerald-950/60 border-emerald-500/50 text-emerald-200"
                  : "bg-slate-800 border-slate-700 text-slate-400"
              }`}
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${
                  autoRefresh && activeConfig.refreshSeconds > 0
                    ? "text-emerald-400"
                    : ""
                }`}
              />
              {autoRefresh && activeConfig.refreshSeconds > 0
                ? `Auto-Refresh (${activeConfig.refreshSeconds}s)`
                : "Auto-Refresh Off"}
            </button>
          )}

          <button
            id="btn-customize-tv"
            type="button"
            onClick={openCustomizer}
            className="px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-600 border border-teal-500/40 text-xs font-bold text-white flex items-center gap-1.5"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Customize
          </button>

          {!activeConfig.kioskMode && (
            <>
              <Link
                href="/logger"
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 flex items-center gap-1.5"
              >
                <Tablet className="w-3.5 h-3.5 text-teal-300" />
                Logger
              </Link>
              <Link
                href="/settings"
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200"
                aria-label="Settings"
              >
                <Settings className="w-4 h-4" />
              </Link>
            </>
          )}
        </div>
      </header>

      {toast && (
        <div className="fixed bottom-5 right-5 z-50">
          <div
            role="status"
            className="px-5 py-3 rounded-2xl shadow-xl bg-slate-900 text-white border border-teal-500/40 font-bold text-sm flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4 text-teal-300" />
            <span>{toast}</span>
          </div>
        </div>
      )}

      {/* Dynamic Zero-Scroll 1080p Grid OR Live Suite Board Playlist Slide */}
      {activeSlide === "live_board" ? (
        <main className="flex-1 min-h-0 p-4 flex flex-col overflow-y-auto xl:overflow-hidden">
          <LiveBoardClient embedded theme={activeConfig.theme} />
        </main>
      ) : (
        <main
          className={`flex-1 min-h-0 p-4 grid grid-cols-1 ${rowsClass} gap-4 overflow-y-auto xl:overflow-hidden`}
        >
          {hasTop && (
            <section
              aria-label="Top dashboard row"
              className={`grid ${topGridColsClass(visibleTop.length)} gap-4 min-h-0`}
            >
              {visibleTop.map((w) => renderWidget(w))}
            </section>
          )}

          {hasBottom && (
            <section
              aria-label="Bottom dashboard row"
              className="flex flex-col xl:flex-row gap-4 min-h-0"
            >
              {visibleBottom.map((w) => (
                <div
                  key={w.id}
                  style={{ flex: `${sizeWeight(w.size)} 1 0%` }}
                  className="min-w-0 min-h-0 flex flex-col [&>article]:flex-1"
                >
                  {renderWidget(w)}
                </div>
              ))}
            </section>
          )}
        </main>
      )}

      {/* Admin PIN-Protected TV Dashboard Customizer */}
      <DashboardCustomizeDrawer
        open={drawerOpen}
        authorized={data.adminAuthorized || !data.pinEnabled}
        config={activeConfig}
        saving={savingConfig}
        onUnlocked={async () => {
          await loadData();
        }}
        onChangeDraft={setDraftConfig}
        onSave={handleSaveConfig}
        onCancel={() => {
          setDrawerOpen(false);
          setDraftConfig(null);
        }}
      />
    </div>
  );
}
