"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  BarChart3,
  CalendarX2,
  RefreshCw,
  Settings,
  ShieldCheck,
  Tablet,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from "recharts";
import { ReportCardPayload } from "@/lib/metrics";
import { KpiTrendCard } from "./KpiTrendCard";
import { StatusBadge } from "./StatusBadge";

function fmtPct(v: number | null): string {
  return v === null ? "—" : `${v.toFixed(1)}%`;
}

function fmtSignedMin(v: number | null): string {
  if (v === null) return "—";
  const prefix = v > 0 ? "+" : "";
  return `${prefix}${v.toFixed(1)}m`;
}

export function ReportCardClient() {
  const [data, setData] = useState<ReportCardPayload | null>(null);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [clockText, setClockText] = useState("");
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      const res = await fetch("/api/report-card", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load Report Card metrics");
      const json: ReportCardPayload = await res.json();
      setData(json);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Refresh error");
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!autoRefresh) return;
    const id = setInterval(loadData, 15000);
    return () => clearInterval(id);
  }, [autoRefresh, loadData]);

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

  if (!data) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-[#eef3f8] text-slate-700 font-semibold">
        {error ? `Error: ${error}` : "Loading Suite Report Card..."}
      </div>
    );
  }

  const { lastWeek, monthly, weeklyTrend, goals, deltasVsMonthlyAvg } = data;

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

  return (
    <div className="min-h-screen xl:h-screen xl:w-screen xl:overflow-hidden flex flex-col bg-[#eef3f8] text-slate-900">
      {/* Compact 1080p Wallboard Header (~68px) */}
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
              {data.suiteName} — Operational &amp; Quality Report Card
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
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="text-right hidden md:block">
            <div className="text-sm font-bold text-white tabular-nums">
              {clockText}
            </div>
            <div className="text-[11px] text-emerald-300 font-semibold">
              Zero-PHI De-Identified Suite Display
            </div>
          </div>

          <button
            id="btn-toggle-autorefresh"
            type="button"
            onClick={() => setAutoRefresh((v) => !v)}
            className={`px-3 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 transition-colors ${
              autoRefresh
                ? "bg-emerald-950/60 border-emerald-500/50 text-emerald-200"
                : "bg-slate-800 border-slate-700 text-slate-400"
            }`}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${autoRefresh ? "text-emerald-400" : ""}`} />
            {autoRefresh ? "Auto-Refresh On" : "Auto-Refresh Off"}
          </button>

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
        </div>
      </header>

      {/* Main 1080p No-Scroll Two-Row Grid */}
      <main className="flex-1 min-h-0 p-4 grid grid-cols-1 xl:grid-rows-[46fr_54fr] gap-4 overflow-y-auto xl:overflow-hidden">
        {/* ROW 1: 4 Primary Operational KPIs */}
        <section
          aria-label="Operational KPIs"
          className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 min-h-0"
        >
          <KpiTrendCard
            id="kpi-fcots"
            title="First Case On-Time Starts"
            heroValue={fmtPct(lastWeek.fcots.ratePercent)}
            secondaryValue={`${lastWeek.fcots.onTimeCount}/${lastWeek.fcots.totalFirstCases} on time`}
            goalLabel={`≥ ${goals.fcotsPercent.target}%`}
            status={lastWeek.fcots.status}
            delta={deltasVsMonthlyAvg.fcotsPercent}
            deltaUnit=" pts"
            higherIsBetter
            footnote={`4-Wk Rate: ${fmtPct(monthly.fcots.ratePercent)}`}
            series={weeklyTrend.map((w) => ({
              shortLabel: w.shortLabel,
              value: w.fcotsPercent,
            }))}
            targetLine={goals.fcotsPercent.target}
            yDomain={[0, 100]}
          />

          <KpiTrendCard
            id="kpi-turnover"
            title="Room Turnover Time"
            heroValue={
              lastWeek.turnover.medianMinutes !== null
                ? `${lastWeek.turnover.medianMinutes.toFixed(1)}m`
                : "—"
            }
            secondaryValue={
              lastWeek.turnover.meanMinutes !== null
                ? `Mean ${lastWeek.turnover.meanMinutes.toFixed(1)}m`
                : "—"
            }
            goalLabel={`≤ ${goals.turnoverMinutes.target}m median`}
            status={lastWeek.turnover.status}
            delta={deltasVsMonthlyAvg.turnoverMedian}
            deltaUnit="m"
            higherIsBetter={false}
            footnote={`n=${lastWeek.turnover.validCount} turnovers · 4-Wk Med ${
              monthly.turnover.medianMinutes !== null
                ? `${monthly.turnover.medianMinutes.toFixed(1)}m`
                : "—"
            }`}
            series={weeklyTrend.map((w) => ({
              shortLabel: w.shortLabel,
              value: w.turnoverMedian,
            }))}
            targetLine={goals.turnoverMinutes.target}
          />

          <KpiTrendCard
            id="kpi-procedure-duration"
            title="Procedure Duration vs. Block"
            heroValue={fmtSignedMin(lastWeek.procedureDuration.avgVarianceMinutes)}
            secondaryValue={`${fmtPct(lastWeek.procedureDuration.withinBlockPercent)} in block`}
            goalLabel={`≥ ${goals.blockAdherencePercent.target}% within block`}
            status={lastWeek.procedureDuration.status}
            delta={deltasVsMonthlyAvg.blockAdherencePercent}
            deltaUnit=" pts"
            higherIsBetter
            footnote={`Avg scope ${
              lastWeek.procedureDuration.avgActualMinutes !== null
                ? `${lastWeek.procedureDuration.avgActualMinutes.toFixed(1)}m`
                : "—"
            } · ${lastWeek.procedureDuration.withinBlockCount}/${lastWeek.procedureDuration.measuredCount} in block`}
            series={weeklyTrend.map((w) => ({
              shortLabel: w.shortLabel,
              value: w.blockAdherencePercent,
            }))}
            targetLine={goals.blockAdherencePercent.target}
            yDomain={[0, 100]}
          />

          <KpiTrendCard
            id="kpi-utilization"
            title="Suite Utilization Rate"
            heroValue={fmtPct(lastWeek.utilization.ratePercent)}
            secondaryValue={`${Math.round(
              (lastWeek.utilization.occupiedMinutes +
                lastWeek.utilization.validTurnoverMinutes) /
                60
            )}h / ${Math.round(lastWeek.utilization.availableMinutes / 60)}h`}
            goalLabel={`≥ ${goals.utilizationPercent.target}%`}
            status={lastWeek.utilization.status}
            delta={deltasVsMonthlyAvg.utilizationPercent}
            deltaUnit=" pts"
            higherIsBetter
            footnote={`4-Wk Util: ${fmtPct(monthly.utilization.ratePercent)} · ${
              lastWeek.utilization.operationalDaysCount
            } op days`}
            series={weeklyTrend.map((w) => ({
              shortLabel: w.shortLabel,
              value: w.utilizationPercent,
            }))}
            targetLine={goals.utilizationPercent.target}
            yDomain={[0, 100]}
          />
        </section>

        {/* ROW 2: Volume & Procedure Mix + Cancellations + Grouped Clinical Safety Panel */}
        <section
          aria-label="Case Mix, Cancellations, and Safety Rates"
          className="grid grid-cols-1 xl:grid-cols-12 gap-4 min-h-0"
        >
          {/* Card 5: Case Volume & Procedure Mix (col-span-4) */}
          <article
            id="kpi-volume-mix"
            className="xl:col-span-4 bg-white rounded-2xl border border-slate-200/95 shadow-xs px-5 py-4 flex flex-col justify-between min-h-0 overflow-hidden"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-sky-700" />
                  <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-600">
                    Case Volume &amp; Procedure Mix
                  </h2>
                </div>
                <span className="text-xs font-bold text-slate-500">
                  Segmented by Complexity
                </span>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Last Week Volume
                  </div>
                  <div className="text-3xl font-black text-slate-950 tabular-nums leading-tight mt-0.5">
                    {lastWeek.volumeAndMix.totalCases}
                    <span className="text-sm font-bold text-slate-500 ml-1.5">cases</span>
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Monthly (4-Week)
                  </div>
                  <div className="text-3xl font-black text-sky-800 tabular-nums leading-tight mt-0.5">
                    {monthly.volumeAndMix.totalCases}
                    <span className="text-sm font-bold text-slate-500 ml-1.5">cases</span>
                  </div>
                </div>
              </div>

              {/* Horizontal Stacked Mix Bar */}
              <div className="mt-3.5">
                <div className="h-5 w-full rounded-full overflow-hidden flex bg-slate-100 border border-slate-200">
                  {lastWeek.volumeAndMix.byTier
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

                {/* Tier Breakdown Table */}
                <div className="mt-3 space-y-1.5">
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
                        className="grid grid-cols-12 items-center rounded-lg bg-slate-50/80 px-2.5 py-1.5 text-xs"
                      >
                        <div className="col-span-5 flex items-center gap-2 font-bold text-slate-800 truncate">
                          <span
                            className="w-3 h-3 rounded-sm shrink-0"
                            style={{ backgroundColor: tier.colorHex }}
                          />
                          <span className="truncate">{tier.name}</span>
                        </div>
                        <div className="col-span-4 text-right font-bold text-slate-900 tabular-nums">
                          {tier.count}{" "}
                          <span className="text-slate-500 font-semibold">
                            ({tier.percent.toFixed(0)}%)
                          </span>
                        </div>
                        <div className="col-span-3 text-right font-semibold text-slate-600 tabular-nums">
                          {mTier?.count ?? 0}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Compact Weekly Volume Bar Chart */}
            <div className="pt-2 border-t border-slate-100 mt-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                Weekly Completed Volume
              </div>
              <div className="h-[84px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={volumeSeries}
                    margin={{ top: 4, right: 8, left: 0, bottom: 0 }}
                    barCategoryGap="28%"
                  >
                    <XAxis
                      dataKey="name"
                      tick={{ fontSize: 11, fill: "#475569", fontWeight: 600 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: "#64748b", fontWeight: 600 }}
                      axisLine={false}
                      tickLine={false}
                      width={30}
                    />
                    <Bar dataKey="val" radius={[5, 5, 0, 0]} isAnimationActive={false}>
                      {volumeSeries.map((entry, idx) => (
                        <Cell
                          key={`v-${idx}`}
                          fill={entry.isLast ? "#0369a1" : "#94a3b8"}
                          fillOpacity={entry.isLast ? 1 : 0.65}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </article>

          {/* Card 6: Same-Day Cancellations & No-Shows (col-span-3) */}
          <article
            id="kpi-cancellations"
            className="xl:col-span-3 bg-white rounded-2xl border border-slate-200/95 shadow-xs px-5 py-4 flex flex-col justify-between min-h-0 overflow-hidden"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CalendarX2 className="w-4 h-4 text-amber-700" />
                  <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-600">
                    Cancellations &amp; No-Shows
                  </h2>
                </div>
                <StatusBadge status={lastWeek.cancellations.status} compact />
              </div>

              <div className="mt-2.5 flex items-baseline justify-between gap-2">
                <div className="text-4xl font-black text-slate-950 tabular-nums leading-none">
                  {fmtPct(lastWeek.cancellations.ratePercent)}
                </div>
                <div className="text-xs font-bold text-slate-600 tabular-nums">
                  {lastWeek.cancellations.count} of {lastWeek.cancellations.denominator}
                </div>
              </div>
              <div className="mt-1 flex items-center justify-between text-xs text-slate-500 font-medium">
                <span>Goal: ≤ {goals.cancellationRatePercent.target}%</span>
                <span className="tabular-nums">
                  4-Wk: {fmtPct(monthly.cancellations.ratePercent)} (n={monthly.cancellations.count})
                </span>
              </div>

              {/* 4-Week Cancellation Trend Sparkline */}
              <div className="mt-3 h-[84px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={cancellationSeries}
                    margin={{ top: 6, right: 8, left: 0, bottom: 0 }}
                  >
                    <XAxis
                      dataKey="name"
                      tick={{ fontSize: 11, fill: "#475569", fontWeight: 600 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: "#64748b", fontWeight: 600 }}
                      axisLine={false}
                      tickLine={false}
                      width={30}
                    />
                    <ReferenceLine
                      y={goals.cancellationRatePercent.target}
                      stroke="#0f172a"
                      strokeDasharray="4 4"
                      strokeOpacity={0.35}
                    />
                    <Area
                      type="monotone"
                      dataKey="val"
                      stroke="#d97706"
                      strokeWidth={2.5}
                      fill="#fef3c7"
                      fillOpacity={0.8}
                      isAnimationActive={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Top 3 Root Causes (Ranked Horizontal Mini-Bars) */}
            <div className="pt-3 border-t border-slate-100 mt-2">
              <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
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
                        <span className="font-bold text-slate-800 truncate">
                          {idx + 1}. {reason.label}
                        </span>
                        <span className="font-mono font-bold text-slate-700 tabular-nums shrink-0">
                          {reason.count} ({reason.sharePercent.toFixed(0)}%)
                        </span>
                      </div>
                      <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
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

          {/* Card 7: Grouped Safety & Complication Rates Panel (col-span-5) */}
          <article
            id="kpi-complications-panel"
            className="xl:col-span-5 bg-white rounded-2xl border border-slate-200/95 shadow-xs px-5 py-4 flex flex-col justify-between min-h-0 overflow-hidden"
          >
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-teal-700" />
                <div>
                  <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-700">
                    Safety &amp; Complication Rates
                  </h2>
                  <p className="text-[11px] text-slate-500 font-medium">
                    Events / Completed Cases · Last Week (n={lastWeek.completedCases}) &amp; 4-Week (n=
                    {monthly.completedCases})
                  </p>
                </div>
              </div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                % (raw n)
              </span>
            </div>

            <div className="flex-1 flex flex-col justify-between gap-2.5 pt-2.5 min-h-0">
              {/* Column Headers */}
              <div className="grid grid-cols-12 text-[11px] font-bold uppercase tracking-wider text-slate-400 px-3">
                <span className="col-span-5">Safety Indicator</span>
                <span className="col-span-2 text-right">Last Wk</span>
                <span className="col-span-2 text-right">4-Week</span>
                <span className="col-span-3 text-right">Status</span>
              </div>

              {/* 1. Pneumothorax */}
              <div className="grid grid-cols-12 items-center rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-2.5">
                <div className="col-span-5">
                  <div className="font-extrabold text-sm text-slate-900">
                    Pneumothorax Rate
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Goal ≤ {goals.pneumothoraxPercent.target}%
                  </div>
                </div>
                <div className="col-span-2 text-right font-mono font-extrabold text-base text-slate-950 tabular-nums">
                  {fmtPct(lastWeek.complications.pneumothorax.ratePercent)}
                  <div className="text-[11px] font-semibold text-slate-500">
                    n={lastWeek.complications.pneumothorax.count}
                  </div>
                </div>
                <div className="col-span-2 text-right font-mono font-bold text-sm text-slate-700 tabular-nums">
                  {fmtPct(monthly.complications.pneumothorax.ratePercent)}
                  <div className="text-[11px] font-medium text-slate-500">
                    n={monthly.complications.pneumothorax.count}
                  </div>
                </div>
                <div className="col-span-3 flex justify-end">
                  <StatusBadge status={lastWeek.complications.pneumothorax.status} compact />
                </div>
              </div>

              {/* 2. Significant Bleeding (Nashville Scale: Grade 3 + Grade 4 + Combined) */}
              <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-2.5 space-y-1.5">
                <div className="grid grid-cols-12 items-center">
                  <div className="col-span-5">
                    <div className="font-extrabold text-sm text-slate-900">
                      Significant Bleeding (Nashville 3–4)
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Goal ≤ {goals.bleedingPercent.target}% combined
                    </div>
                  </div>
                  <div className="col-span-2 text-right font-mono font-extrabold text-base text-slate-950 tabular-nums">
                    {fmtPct(lastWeek.complications.bleeding.combinedRatePercent)}
                    <div className="text-[11px] font-semibold text-slate-500">
                      n={lastWeek.complications.bleeding.combinedCount}
                    </div>
                  </div>
                  <div className="col-span-2 text-right font-mono font-bold text-sm text-slate-700 tabular-nums">
                    {fmtPct(monthly.complications.bleeding.combinedRatePercent)}
                    <div className="text-[11px] font-medium text-slate-500">
                      n={monthly.complications.bleeding.combinedCount}
                    </div>
                  </div>
                  <div className="col-span-3 flex justify-end">
                    <StatusBadge status={lastWeek.complications.bleeding.status} compact />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 pt-1.5 border-t border-slate-200/70 text-xs">
                  <div className="flex items-center justify-between bg-white rounded-lg px-2.5 py-1 border border-slate-200/70">
                    <span className="font-bold text-amber-900">Nashville Grade 3</span>
                    <span className="font-mono font-bold text-slate-800 tabular-nums">
                      {fmtPct(lastWeek.complications.bleeding.grade3RatePercent)} (n=
                      {lastWeek.complications.bleeding.grade3Count}) · 4W: n=
                      {monthly.complications.bleeding.grade3Count}
                    </span>
                  </div>
                  <div className="flex items-center justify-between bg-white rounded-lg px-2.5 py-1 border border-slate-200/70">
                    <span className="font-bold text-rose-900">Nashville Grade 4</span>
                    <span className="font-mono font-bold text-slate-800 tabular-nums">
                      {fmtPct(lastWeek.complications.bleeding.grade4RatePercent)} (n=
                      {lastWeek.complications.bleeding.grade4Count}) · 4W: n=
                      {monthly.complications.bleeding.grade4Count}
                    </span>
                  </div>
                </div>
              </div>

              {/* 3. Sedation-Related Adverse Events (Combined + Unplanned Intubation vs Reversal Agent) */}
              <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-2.5 space-y-1.5">
                <div className="grid grid-cols-12 items-center">
                  <div className="col-span-5">
                    <div className="font-extrabold text-sm text-slate-900">
                      Sedation-Related Adverse Events
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Goal ≤ {goals.sedationPercent.target}% combined
                    </div>
                  </div>
                  <div className="col-span-2 text-right font-mono font-extrabold text-base text-slate-950 tabular-nums">
                    {fmtPct(lastWeek.complications.sedation.combinedRatePercent)}
                    <div className="text-[11px] font-semibold text-slate-500">
                      n={lastWeek.complications.sedation.combinedCount}
                    </div>
                  </div>
                  <div className="col-span-2 text-right font-mono font-bold text-sm text-slate-700 tabular-nums">
                    {fmtPct(monthly.complications.sedation.combinedRatePercent)}
                    <div className="text-[11px] font-medium text-slate-500">
                      n={monthly.complications.sedation.combinedCount}
                    </div>
                  </div>
                  <div className="col-span-3 flex justify-end">
                    <StatusBadge status={lastWeek.complications.sedation.status} compact />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 pt-1.5 border-t border-slate-200/70 text-xs">
                  <div className="flex items-center justify-between bg-white rounded-lg px-2.5 py-1 border border-slate-200/70">
                    <span className="font-bold text-slate-700">Unplanned Intub.</span>
                    <span className="font-mono font-bold text-slate-800 tabular-nums">
                      {fmtPct(lastWeek.complications.sedation.unplannedIntubationRatePercent)} (n=
                      {lastWeek.complications.sedation.unplannedIntubationCount}) · 4W: n=
                      {monthly.complications.sedation.unplannedIntubationCount}
                    </span>
                  </div>
                  <div className="flex items-center justify-between bg-white rounded-lg px-2.5 py-1 border border-slate-200/70">
                    <span className="font-bold text-slate-700">Reversal Agent</span>
                    <span className="font-mono font-bold text-slate-800 tabular-nums">
                      {fmtPct(lastWeek.complications.sedation.reversalAgentRatePercent)} (n=
                      {lastWeek.complications.sedation.reversalAgentCount}) · 4W: n=
                      {monthly.complications.sedation.reversalAgentCount}
                    </span>
                  </div>
                </div>
              </div>

              {/* 4. Unplanned Escalation of Care */}
              <div className="grid grid-cols-12 items-center rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-2.5">
                <div className="col-span-5">
                  <div className="font-extrabold text-sm text-slate-900">
                    Unplanned Escalation of Care
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Hospital admission · Goal ≤ {goals.escalationPercent.target}%
                  </div>
                </div>
                <div className="col-span-2 text-right font-mono font-extrabold text-base text-slate-950 tabular-nums">
                  {fmtPct(lastWeek.complications.unplannedEscalation.ratePercent)}
                  <div className="text-[11px] font-semibold text-slate-500">
                    n={lastWeek.complications.unplannedEscalation.count}
                  </div>
                </div>
                <div className="col-span-2 text-right font-mono font-bold text-sm text-slate-700 tabular-nums">
                  {fmtPct(monthly.complications.unplannedEscalation.ratePercent)}
                  <div className="text-[11px] font-medium text-slate-500">
                    n={monthly.complications.unplannedEscalation.count}
                  </div>
                </div>
                <div className="col-span-3 flex justify-end">
                  <StatusBadge
                    status={lastWeek.complications.unplannedEscalation.status}
                    compact
                  />
                </div>
              </div>
            </div>
          </article>
        </section>
      </main>
    </div>
  );
}
