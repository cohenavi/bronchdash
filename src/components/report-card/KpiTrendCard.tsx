"use client";

import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import {
  Bar,
  BarChart,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from "recharts";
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
}: KpiTrendCardProps) {
  const accent = statusAccentColor(status);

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

  return (
    <article
      id={id}
      className="bg-white rounded-2xl border border-slate-200/95 shadow-xs px-5 py-4 flex flex-col justify-between min-h-0 overflow-hidden"
    >
      {/* Top Row: Title & Goal Status */}
      <div>
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-600">
              {title}
            </h2>
            <p className="text-xs font-semibold text-slate-500 mt-0.5">
              Goal: <span className="text-slate-800">{goalLabel}</span>
            </p>
          </div>
          <StatusBadge status={status} />
        </div>

        {/* Hero Metric Value + Secondary Stat */}
        <div className="mt-3 flex items-baseline justify-between gap-2">
          <div className="text-4xl xl:text-[46px] font-black tracking-tight text-slate-950 leading-none tabular-nums">
            {heroValue}
          </div>
          {secondaryValue && (
            <div className="text-right text-sm font-bold text-slate-700 tabular-nums">
              {secondaryValue}
            </div>
          )}
        </div>

        {/* Footnote + 4-Week Delta */}
        <div className="mt-2.5 flex items-center justify-between gap-2 text-xs">
          <span className="text-slate-500 font-medium truncate">{footnote}</span>
          {delta !== null ? (
            <span
              className={`inline-flex items-center gap-0.5 font-bold tabular-nums shrink-0 ${
                deltaIsGood === true
                  ? "text-emerald-700"
                  : deltaIsGood === false
                  ? "text-rose-700"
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
          )}
        </div>
      </div>

      {/* 4-Week Monthly Trend Bar Chart */}
      <div className="mt-3 pt-2.5 border-t border-slate-100 flex-1 flex flex-col min-h-0">
        <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5 shrink-0">
          <span>4-Week Monthly Trend</span>
          <span className="text-slate-500">Last Wk highlighted</span>
        </div>
        <div className="flex-1 min-h-[140px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chartData}
              margin={{ top: 10, right: 8, left: 0, bottom: 0 }}
              barCategoryGap="24%"
            >
              <XAxis
                dataKey="name"
                tick={{ fontSize: 12, fill: "#475569", fontWeight: 600 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                domain={yDomain ?? [0, "auto"]}
                tick={{ fontSize: 11, fill: "#64748b", fontWeight: 600 }}
                axisLine={false}
                tickLine={false}
                width={34}
              />
              {targetLine !== undefined && (
                <ReferenceLine
                  y={targetLine}
                  stroke="#0f172a"
                  strokeDasharray="4 4"
                  strokeOpacity={0.35}
                />
              )}
              <Bar dataKey="val" radius={[6, 6, 0, 0]} isAnimationActive={false}>
                {chartData.map((entry, i) => (
                  <Cell
                    key={`cell-${i}`}
                    fill={
                      !entry.hasData
                        ? "#e2e8f0"
                        : entry.isLast
                        ? accent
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
