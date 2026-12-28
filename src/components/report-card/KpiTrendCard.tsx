"use client";

import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  Cell,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from "recharts";
import { DashboardTheme, KpiChartStyle } from "@/lib/dashboard-config";
import { GoalStatus } from "@/lib/metrics";
import { statusAccentColor, StatusBadge } from "./StatusBadge";

export interface SparkPoint {
  shortLabel: string;
  value: number | null;
}

interface KpiTrendCardProps {
  id: string;
  title: string;
  heroValue: string;
  secondaryValue?: string;
  goalLabel: string;
  status: GoalStatus;
  delta: number | null;
  deltaUnit: string;
  higherIsBetter: boolean;
  footnote: string;
  series: SparkPoint[];
  targetLine?: number;
  yDomain?: [number, number | "auto"];
  chartStyle?: KpiChartStyle;
  theme?: DashboardTheme;
  showGoalLine?: boolean;
  showDelta?: boolean;
}

export function KpiTrendCard({
  id,
  title,
  heroValue,
  secondaryValue,
  goalLabel,
  status,
  delta,
  deltaUnit,
  higherIsBetter,
  footnote,
  series,
  targetLine,
  yDomain,
  chartStyle = "bar",
  theme = "light",
  showGoalLine = true,
  showDelta = true,
}: KpiTrendCardProps) {
  const accent = statusAccentColor(status);
  const isDark = theme === "dark";
  const isHC = theme === "high_contrast";

  const deltaIsGood =
    delta === null || delta === 0
      ? null
      : higherIsBetter
      ? delta > 0
      : delta < 0;

  const chartData = series.map((pt, idx) => ({
    name: pt.shortLabel,
    val: pt.value ?? 0,
    isLast: idx === series.length - 1,
    hasData: pt.value !== null,
  }));

  const tickXColor = isDark ? "#cbd5e1" : "#475569";
  const tickYColor = isDark ? "#94a3b8" : "#64748b";
  const refLineColor = isDark ? "#e2e8f0" : "#0f172a";

  const cardSurface = isDark
    ? "bg-[#111c2e] border-slate-700/90 text-slate-100"
    : isHC
    ? "bg-white border-2 border-slate-900 text-slate-950"
    : "bg-white border-slate-200/95 text-slate-900";

  return (
    <article
      id={id}
      className={`rounded-2xl border shadow-xs px-5 py-4 flex flex-col justify-between min-h-0 overflow-hidden ${cardSurface}`}
    >
      {/* Top Row: Title & Goal Status */}
      <div>
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2
              className={`text-sm font-extrabold uppercase tracking-wider ${
                isDark ? "text-slate-300" : isHC ? "text-slate-900" : "text-slate-600"
              }`}
            >
              {title}
            </h2>
            <p
              className={`text-xs font-semibold mt-0.5 ${
                isDark ? "text-slate-400" : "text-slate-500"
              }`}
            >
              Goal:{" "}
              <span className={isDark ? "text-slate-100" : "text-slate-800"}>
                {goalLabel}
              </span>
            </p>
          </div>
          <StatusBadge status={status} />
        </div>

        {/* Hero Metric Value + Secondary Stat */}
        <div
          className={`flex items-baseline justify-between gap-2 ${
            chartStyle === "none" ? "mt-6" : "mt-3"
          }`}
        >
          <div
            className={`font-black tracking-tight leading-none tabular-nums ${
              chartStyle === "none"
                ? "text-6xl xl:text-7xl"
                : isHC
                ? "text-5xl xl:text-[54px]"
                : "text-4xl xl:text-[46px]"
            } ${isDark ? "text-white" : "text-slate-950"}`}
          >
            {heroValue}
          </div>
          {secondaryValue && (
            <div
              className={`text-right font-bold tabular-nums ${
                isHC ? "text-base" : "text-sm"
              } ${isDark ? "text-slate-200" : "text-slate-700"}`}
            >
              {secondaryValue}
            </div>
          )}
        </div>

        {/* Footnote + 4-Week Delta */}
        <div className="mt-2.5 flex items-center justify-between gap-2 text-xs">
          <span
            className={`font-medium truncate ${
              isDark ? "text-slate-400" : "text-slate-500"
            }`}
          >
            {footnote}
          </span>
          {showDelta &&
            (delta !== null ? (
              <span
                className={`inline-flex items-center gap-0.5 font-bold tabular-nums shrink-0 ${
                  deltaIsGood === true
                    ? isDark
                      ? "text-emerald-400"
                      : "text-emerald-700"
                    : deltaIsGood === false
                    ? isDark
                      ? "text-rose-400"
                      : "text-rose-700"
                    : isDark
                    ? "text-slate-300"
                    : "text-slate-600"
                }`}
              >
                {delta > 0 ? (
                  <ArrowUpRight className="w-3.5 h-3.5" />
                ) : delta < 0 ? (
                  <ArrowDownRight className="w-3.5 h-3.5" />
                ) : (
                  <Minus className="w-3.5 h-3.5" />
                )}
                {delta > 0 ? "+" : ""}
                {delta.toFixed(1)}
                {deltaUnit} vs 4-wk avg
              </span>
            ) : (
              <span className="text-slate-400">No trend</span>
            ))}
        </div>
      </div>

      {/* 4-Week Monthly Trend Chart (Bar | Line | Area | None) */}
      {chartStyle !== "none" ? (
        <div
          className={`mt-3 pt-2.5 border-t flex-1 flex flex-col min-h-0 ${
            isDark ? "border-slate-800" : "border-slate-100"
          }`}
        >
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5 shrink-0">
            <span>4-Week Monthly Trend</span>
            <span className={isDark ? "text-slate-400" : "text-slate-500"}>
              Last Wk highlighted
            </span>
          </div>
          <div className="flex-1 min-h-[120px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              {chartStyle === "line" ? (
                <LineChart
                  data={chartData}
                  margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
                >
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 12, fill: tickXColor, fontWeight: 600 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    domain={yDomain ?? [0, "auto"]}
                    tick={{ fontSize: 11, fill: tickYColor, fontWeight: 600 }}
                    axisLine={false}
                    tickLine={false}
                    width={34}
                  />
                  {showGoalLine && targetLine !== undefined && (
                    <ReferenceLine
                      y={targetLine}
                      stroke={refLineColor}
                      strokeDasharray="4 4"
                      strokeOpacity={0.4}
                    />
                  )}
                  <Line
                    type="monotone"
                    dataKey="val"
                    stroke={accent}
                    strokeWidth={3}
                    dot={{ r: 5, fill: accent, strokeWidth: 2, stroke: isDark ? "#111c2e" : "#ffffff" }}
                    isAnimationActive={false}
                  />
                </LineChart>
              ) : chartStyle === "area" ? (
                <AreaChart
                  data={chartData}
                  margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
                >
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 12, fill: tickXColor, fontWeight: 600 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    domain={yDomain ?? [0, "auto"]}
                    tick={{ fontSize: 11, fill: tickYColor, fontWeight: 600 }}
                    axisLine={false}
                    tickLine={false}
                    width={34}
                  />
                  {showGoalLine && targetLine !== undefined && (
                    <ReferenceLine
                      y={targetLine}
                      stroke={refLineColor}
                      strokeDasharray="4 4"
                      strokeOpacity={0.4}
                    />
                  )}
                  <Area
                    type="monotone"
                    dataKey="val"
                    stroke={accent}
                    strokeWidth={3}
                    fill={accent}
                    fillOpacity={isDark ? 0.25 : 0.16}
                    isAnimationActive={false}
                  />
                </AreaChart>
              ) : (
                <BarChart
                  data={chartData}
                  margin={{ top: 10, right: 8, left: 0, bottom: 0 }}
                  barCategoryGap="24%"
                >
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 12, fill: tickXColor, fontWeight: 600 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    domain={yDomain ?? [0, "auto"]}
                    tick={{ fontSize: 11, fill: tickYColor, fontWeight: 600 }}
                    axisLine={false}
                    tickLine={false}
                    width={34}
                  />
                  {showGoalLine && targetLine !== undefined && (
                    <ReferenceLine
                      y={targetLine}
                      stroke={refLineColor}
                      strokeDasharray="4 4"
                      strokeOpacity={0.4}
                    />
                  )}
                  <Bar dataKey="val" radius={[6, 6, 0, 0]} isAnimationActive={false}>
                    {chartData.map((entry, i) => (
                      <Cell
                        key={`cell-${i}`}
                        fill={
                          !entry.hasData
                            ? isDark
                              ? "#1e293b"
                              : "#e2e8f0"
                            : entry.isLast
                            ? accent
                            : isDark
                            ? "#64748b"
                            : "#94a3b8"
                        }
                        fillOpacity={entry.isLast ? 1 : 0.65}
                      />
                    ))}
                  </Bar>
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>
      ) : (
        <div
          className={`mt-4 pt-3 border-t grid grid-cols-4 gap-2 text-center ${
            isDark ? "border-slate-800" : "border-slate-100"
          }`}
        >
          {series.map((pt, i) => (
            <div
              key={pt.shortLabel}
              className={`rounded-xl py-2 px-1 ${
                i === series.length - 1
                  ? isDark
                    ? "bg-slate-800 text-white"
                    : "bg-slate-900 text-white"
                  : isDark
                  ? "bg-slate-800/50 text-slate-300"
                  : "bg-slate-50 text-slate-700"
              }`}
            >
              <div className="text-[10px] font-bold uppercase opacity-70">
                {pt.shortLabel}
              </div>
              <div className="font-mono text-sm font-extrabold tabular-nums mt-0.5">
                {pt.value !== null ? pt.value.toFixed(1) : "—"}
              </div>
            </div>
          ))}
        </div>
      )}
    </article>
  );
}
