"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  ArrowLeft,
  Calendar,
  FileText,
  GitCompareArrows,
  Printer,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { MetricGoals } from "@/lib/defaults";
import { WindowMetrics } from "@/lib/metrics";
import { PhysicianSummaryRow } from "@/lib/physician-metrics";
import { PinGate } from "./PinGate";

interface ExecutiveReportResponse {
  generatedAt: string;
  suiteName: string;
  preset: string;
  startDate: string;
  endDate: string;
  rangeLabel: string;
  priorStartDate: string;
  priorEndDate: string;
  priorRangeLabel: string;
  goals: MetricGoals;
  metrics: WindowMetrics;
  priorMetrics: WindowMetrics;
  roomBreakdown: Array<{
    roomId: string;
    roomName: string;
    completedCases: number;
    medianTurnoverMinutes: number | null;
    addOnCount: number;
  }>;
  physicianSummary: PhysicianSummaryRow[];
}

function fmtPct(v: number | null): string {
  return v === null ? "—" : `${v.toFixed(1)}%`;
}

function fmtMin(v: number | null): string {
  return v === null ? "—" : `${v.toFixed(1)}m`;
}

function fmtSigned(v: number | null): string {
  if (v === null) return "—";
  return `${v > 0 ? "+" : ""}${v.toFixed(1)}m`;
}

function DeltaBadge({
  current,
  prior,
  unit,
  direction,
  decimals = 1,
}: {
  current: number | null;
  prior: number | null;
  unit: "%" | "m" | "";
  direction: "higher_is_better" | "lower_is_better" | "neutral";
  decimals?: number;
}) {
  if (current === null || prior === null) {
    return (
      <div className="mt-1 text-[10px] font-semibold text-slate-400 tabular-nums">
        vs prior: —
      </div>
    );
  }
  const diff = Number((current - prior).toFixed(decimals));
  const isFlat = diff === 0;
  const isGood =
    direction === "higher_is_better"
      ? diff > 0
      : direction === "lower_is_better"
      ? diff < 0
      : false;
  const isBad =
    direction === "higher_is_better"
      ? diff < 0
      : direction === "lower_is_better"
      ? diff > 0
      : false;

  const toneClass = isFlat
    ? "bg-slate-100 text-slate-600 border-slate-200"
    : isGood
    ? "bg-emerald-50 text-emerald-800 border-emerald-200"
    : isBad
    ? "bg-rose-50 text-rose-800 border-rose-200"
    : "bg-sky-50 text-sky-800 border-sky-200";

  const arrow = diff > 0 ? "▲" : diff < 0 ? "▼" : "•";
  const sign = diff > 0 ? "+" : "";
  const suffix = unit === "%" ? " pts" : unit;

  return (
    <div
      className={`mt-1.5 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[10px] font-bold tabular-nums ${toneClass}`}
    >
      <span>
        {arrow} {sign}
        {diff.toFixed(decimals)}
        {suffix}
      </span>
      <span className="opacity-70 font-normal">
        (prior {prior.toFixed(decimals)}
        {unit})
      </span>
    </div>
  );
}

export function ExecutiveReportClient() {
  const [authorized, setAuthorized] = useState<boolean | null>(null);
  const [suiteName, setSuiteName] = useState("Bronchoscopy Suite");
  const [preset, setPreset] = useState<
    "last_week" | "four_week" | "quarter" | "ytd" | "custom"
  >("four_week");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [comparePrior, setComparePrior] = useState(false);
  const [includePhysicians, setIncludePhysicians] = useState(false);
  const [data, setData] = useState<ExecutiveReportResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadReport = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ preset });
      if (preset === "custom" && customFrom && customTo) {
        params.set("from", customFrom);
        params.set("to", customTo);
      }
      const res = await fetch(`/api/admin/report?${params.toString()}`, {
        cache: "no-store",
      });
      if (res.status === 401) {
        setAuthorized(false);
        setLoading(false);
        return;
      }
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || "Could not load executive report");
      }
      const json: ExecutiveReportResponse = await res.json();
      setAuthorized(true);
      setSuiteName(json.suiteName);
      setData(json);
      if (!customFrom) setCustomFrom(json.startDate);
      if (!customTo) setCustomTo(json.endDate);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load report");
    } finally {
      setLoading(false);
    }
  }, [preset, customFrom, customTo]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  if (authorized === false) {
    return (
      <PinGate
        suiteName={suiteName}
        onUnlocked={async () => {
          setAuthorized(true);
          await loadReport();
        }}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#f3f6fa] text-slate-900 print:bg-white">
      {/* Screen-only Controls Header */}
      <header className="bg-slate-900 text-white px-6 py-3.5 print:hidden">
        <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              id="link-report-back-settings"
              href="/settings"
              className="h-10 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold inline-flex items-center gap-1.5"
            >
              <ArrowLeft className="w-4 h-4" />
              Settings
            </Link>
            <div className="flex items-center gap-2">
              <FileText className="w-5 h-5 text-teal-400" />
              <h1 className="text-lg font-extrabold tracking-tight">
                Executive Quality &amp; Ops Report (Print / PDF)
              </h1>
            </div>
          </div>

          <button
            id="btn-print-executive-report"
            type="button"
            onClick={() => window.print()}
            className="h-10 px-4 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-bold text-sm inline-flex items-center gap-2 shadow-sm"
          >
            <Printer className="w-4 h-4" />
            Print / Save as PDF
          </button>
        </div>
      </header>

      {/* Screen-only Filter Toolbar */}
      <div className="max-w-5xl mx-auto px-6 pt-5 print:hidden">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-4 shadow-xs">
          <div className="flex flex-wrap items-center gap-2">
            <Calendar className="w-4 h-4 text-slate-500" />
            {(
              [
                { id: "last_week", label: "Last Week" },
                { id: "four_week", label: "Rolling 4 Weeks" },
                { id: "quarter", label: "Last 90 Days" },
                { id: "ytd", label: "Year to Date" },
                { id: "custom", label: "Custom" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                id={`btn-report-preset-${opt.id}`}
                type="button"
                onClick={() => setPreset(opt.id)}
                className={`h-9 px-3.5 rounded-xl border text-xs font-bold transition-colors ${
                  preset === opt.id
                    ? "bg-slate-900 border-slate-900 text-white"
                    : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
                }`}
              >
                {opt.label}
              </button>
            ))}

            {preset === "custom" && (
              <div className="flex items-center gap-1.5 ml-1">
                <input
                  type="date"
                  value={customFrom}
                  onChange={(e) => setCustomFrom(e.target.value)}
                  className="h-9 rounded-lg border border-slate-300 px-2 text-xs font-mono font-bold"
                />
                <span className="text-xs text-slate-400">to</span>
                <input
                  type="date"
                  value={customTo}
                  onChange={(e) => setCustomTo(e.target.value)}
                  className="h-9 rounded-lg border border-slate-300 px-2 text-xs font-mono font-bold"
                />
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
              <input
                id="chk-report-compare-prior"
                type="checkbox"
                checked={comparePrior}
                onChange={(e) => setComparePrior(e.target.checked)}
                className="w-4 h-4 accent-slate-900"
              />
              <GitCompareArrows className="w-4 h-4 text-teal-700" />
              Compare Prior Period
            </label>

            <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
              <input
                id="chk-report-include-physicians"
                type="checkbox"
                checked={includePhysicians}
                onChange={(e) => setIncludePhysicians(e.target.checked)}
                className="w-4 h-4 accent-slate-900"
              />
              <UserCheck className="w-4 h-4 text-sky-700" />
              Include Physician Summary
            </label>
          </div>
        </div>
      </div>

      {/* Printable Report Sheet */}
      <main className="max-w-5xl mx-auto p-6 print:p-0 print:max-w-none">
        {loading || !data ? (
          <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center text-sm font-semibold text-slate-500">
            {error ? `Error: ${error}` : "Compiling Executive Report..."}
          </div>
        ) : (
          <article
            id="executive-report-sheet"
            className="bg-white rounded-3xl border border-slate-200 p-8 shadow-sm space-y-6 print:border-0 print:shadow-none print:rounded-none print:p-6"
          >
            {/* Report Title Header */}
            <div className="flex items-start justify-between gap-4 pb-5 border-b-2 border-slate-900">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-slate-900 text-teal-400 flex items-center justify-center print:border print:border-slate-900">
                  <Activity className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-widest text-teal-700">
                    BronchDash Executive Operations &amp; Quality Summary
                  </p>
                  <h2 className="text-2xl font-extrabold text-slate-900">
                    {data.suiteName}
                  </h2>
                  <p className="text-xs font-semibold text-slate-600 mt-0.5">
                    Reporting Period: {data.rangeLabel}
                    {comparePrior ? (
                      <span
                        id="report-prior-period-label"
                        className="ml-2 inline-flex items-center px-2 py-0.5 rounded-md bg-teal-50 border border-teal-200 text-teal-900 font-bold"
                      >
                        vs. Prior Period ({data.priorRangeLabel})
                      </span>
                    ) : null}
                  </p>
                </div>
              </div>

              <div className="text-right text-xs text-slate-500 space-y-1">
                <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 font-bold">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Zero-PHI De-Identified
                </div>
                <div className="font-mono tabular-nums">
                  Generated {new Date(data.generatedAt).toLocaleString()}
                </div>
              </div>
            </div>

            {/* Core KPIs Grid */}
            <section>
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 mb-3">
                1. Core Operational KPIs vs. Targets
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                <div className="rounded-2xl border border-slate-200 p-3.5 bg-slate-50/50">
                  <div className="text-[10px] font-bold uppercase text-slate-500">
                    Completed Cases
                  </div>
                  <div className="text-2xl font-black tabular-nums mt-1">
                    {data.metrics.completedCases}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {data.metrics.utilization.operationalDaysCount} op days
                  </div>
                  {comparePrior && (
                    <DeltaBadge
                      current={data.metrics.completedCases}
                      prior={data.priorMetrics.completedCases}
                      unit=""
                      direction="neutral"
                      decimals={0}
                    />
                  )}
                </div>
                <div className="rounded-2xl border border-slate-200 p-3.5 bg-slate-50/50">
                  <div className="text-[10px] font-bold uppercase text-slate-500">
                    FCOTS Rate
                  </div>
                  <div className="text-2xl font-black tabular-nums mt-1">
                    {fmtPct(data.metrics.fcots.ratePercent)}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Goal ≥ {data.goals.fcotsPercent.target}% ({data.metrics.fcots.onTimeCount}/
                    {data.metrics.fcots.totalFirstCases})
                  </div>
                  {comparePrior && (
                    <DeltaBadge
                      current={data.metrics.fcots.ratePercent}
                      prior={data.priorMetrics.fcots.ratePercent}
                      unit="%"
                      direction="higher_is_better"
                    />
                  )}
                </div>
                <div className="rounded-2xl border border-slate-200 p-3.5 bg-slate-50/50">
                  <div className="text-[10px] font-bold uppercase text-slate-500">
                    WI → Ready Prep
                  </div>
                  <div className="text-2xl font-black tabular-nums mt-1">
                    {fmtMin(data.metrics.preScopePrep.avgWheelsInToReadyMinutes)}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    1st time-out (n={data.metrics.preScopePrep.measuredCount})
                  </div>
                  {comparePrior && (
                    <DeltaBadge
                      current={data.metrics.preScopePrep.avgWheelsInToReadyMinutes}
                      prior={data.priorMetrics.preScopePrep.avgWheelsInToReadyMinutes}
                      unit="m"
                      direction="lower_is_better"
                    />
                  )}
                </div>
                <div className="rounded-2xl border border-slate-200 p-3.5 bg-slate-50/50">
                  <div className="text-[10px] font-bold uppercase text-slate-500">
                    Median Turnover
                  </div>
                  <div className="text-2xl font-black tabular-nums mt-1">
                    {fmtMin(data.metrics.turnover.medianMinutes)}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Goal ≤ {data.goals.turnoverMinutes.target}m (n=
                    {data.metrics.turnover.validCount})
                  </div>
                  {comparePrior && (
                    <DeltaBadge
                      current={data.metrics.turnover.medianMinutes}
                      prior={data.priorMetrics.turnover.medianMinutes}
                      unit="m"
                      direction="lower_is_better"
                    />
                  )}
                </div>
                <div className="rounded-2xl border border-slate-200 p-3.5 bg-slate-50/50">
                  <div className="text-[10px] font-bold uppercase text-slate-500">
                    Within Block
                  </div>
                  <div className="text-2xl font-black tabular-nums mt-1">
                    {fmtPct(data.metrics.procedureDuration.withinBlockPercent)}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Avg var {fmtSigned(data.metrics.procedureDuration.avgVarianceMinutes)}
                  </div>
                  {comparePrior && (
                    <DeltaBadge
                      current={data.metrics.procedureDuration.withinBlockPercent}
                      prior={data.priorMetrics.procedureDuration.withinBlockPercent}
                      unit="%"
                      direction="higher_is_better"
                    />
                  )}
                </div>
                <div className="rounded-2xl border border-slate-200 p-3.5 bg-slate-50/50">
                  <div className="text-[10px] font-bold uppercase text-slate-500">
                    Suite Utilization
                  </div>
                  <div className="text-2xl font-black tabular-nums mt-1">
                    {fmtPct(data.metrics.utilization.ratePercent)}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Goal ≥ {data.goals.utilizationPercent.target}%
                  </div>
                  {comparePrior && (
                    <DeltaBadge
                      current={data.metrics.utilization.ratePercent}
                      prior={data.priorMetrics.utilization.ratePercent}
                      unit="%"
                      direction="higher_is_better"
                    />
                  )}
                </div>
              </div>
            </section>

            {/* Case Phase Breakdown Stacked Bar */}
            {(() => {
              const pb = data.metrics.phaseBreakdown;
              const priorPb = data.priorMetrics.phaseBreakdown;
              const phases = [
                {
                  key: "prep",
                  label: "Wheels In → Ready",
                  sub: "Rooming & 1st Time-Out",
                  val: pb.avgWheelsInToReadyMinutes,
                  prior: priorPb.avgWheelsInToReadyMinutes,
                  color: "#0ea5e9",
                  direction: "lower_is_better" as const,
                },
                {
                  key: "readyWait",
                  label: "Ready → Scope In",
                  sub: "Pre-Scope Wait",
                  val: pb.avgReadyToScopeInMinutes,
                  prior: priorPb.avgReadyToScopeInMinutes,
                  color: "#f59e0b",
                  direction: "lower_is_better" as const,
                },
                {
                  key: "scope",
                  label: "Scope In → Scope Out",
                  sub: "Active Procedure",
                  val: pb.avgScopeDurationMinutes,
                  prior: priorPb.avgScopeDurationMinutes,
                  color: "#0d9488",
                  direction: "neutral" as const,
                },
                {
                  key: "exit",
                  label: "Scope Out → Wheels Out",
                  sub: "Recovery & Exit",
                  val: pb.avgScopeOutToWheelsOutMinutes,
                  prior: priorPb.avgScopeOutToWheelsOutMinutes,
                  color: "#6366f1",
                  direction: "lower_is_better" as const,
                },
              ];
              const total = phases.reduce((acc, p) => acc + (p.val ?? 0), 0);
              return (
                <section id="executive-report-phase-breakdown">
                  <div className="flex items-center justify-between gap-2 mb-2.5">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                      Case Phase Breakdown (Average In-Room Time Allocation)
                    </h3>
                    <span className="text-xs font-bold text-slate-600 tabular-nums">
                      Avg Total In-Room: {fmtMin(pb.avgTotalRoomMinutes)} (n={pb.measuredCount} full-phase)
                    </span>
                  </div>
                  {total > 0 ? (
                    <div className="space-y-3">
                      <div className="h-6 w-full rounded-xl bg-slate-100 overflow-hidden flex border border-slate-200/80">
                        {phases.map((p) => {
                          const v = p.val ?? 0;
                          if (v <= 0) return null;
                          const pct = (v / total) * 100;
                          return (
                            <div
                              key={p.key}
                              style={{ width: `${pct}%`, backgroundColor: p.color }}
                              title={`${p.label}: ${v.toFixed(1)}m (${pct.toFixed(0)}%)`}
                              className="h-full flex items-center justify-center text-[10px] font-extrabold text-white tabular-nums"
                            >
                              {pct >= 11 ? `${v.toFixed(1)}m` : ""}
                            </div>
                          );
                        })}
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs tabular-nums">
                        {phases.map((p) => {
                          const pct =
                            p.val !== null && total > 0
                              ? Math.round((p.val / total) * 100)
                              : null;
                          return (
                            <div
                              key={p.key}
                              className="rounded-xl border border-slate-200 p-3 bg-slate-50/40"
                            >
                              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase text-slate-500">
                                <span
                                  className="w-2.5 h-2.5 rounded-full shrink-0"
                                  style={{ backgroundColor: p.color }}
                                />
                                <span className="truncate">{p.label}</span>
                              </div>
                              <div className="mt-1 flex items-baseline justify-between">
                                <span className="text-lg font-black text-slate-900">
                                  {fmtMin(p.val)}
                                </span>
                                <span className="text-[11px] font-semibold text-slate-500">
                                  {pct !== null ? `${pct}%` : "—"}
                                </span>
                              </div>
                              <div className="text-[10px] text-slate-500 mt-0.5">
                                {p.sub}
                              </div>
                              {comparePrior && (
                                <DeltaBadge
                                  current={p.val}
                                  prior={p.prior}
                                  unit="m"
                                  direction={p.direction}
                                />
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500 italic">
                      No complete case phase timestamps recorded in this period.
                    </p>
                  )}
                </section>
              );
            })()}

            {/* Day-of-Week × Hour-of-Day Utilization Heatmap */}
            {(() => {
              const hm = data.metrics.utilizationHeatmap;
              const cellStyle = (pct: number | null) => {
                if (pct === null || pct <= 0) {
                  return "bg-slate-100 text-slate-400";
                }
                if (pct >= 95) return "bg-rose-600 text-white";
                if (pct >= 85) return "bg-amber-500 text-white";
                if (pct >= 70) return "bg-emerald-500 text-white";
                if (pct >= 35) return "bg-teal-200 text-teal-950";
                return "bg-sky-100 text-sky-900";
              };
              return (
                <section id="executive-report-utilization-heatmap">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                      Day-of-Week × Hour-of-Day Utilization Heatmap (Room Load &amp; GA Staffing)
                    </h3>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold tabular-nums">
                      {hm.peakSlot && (
                        <span className="px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-900">
                          Peak: {hm.peakSlot.dayLabel} {hm.peakSlot.hourLabel} (
                          {hm.peakSlot.utilizationPercent.toFixed(0)}%)
                        </span>
                      )}
                      {hm.quietestSlot && (
                        <span className="px-2 py-0.5 rounded-md bg-sky-50 border border-sky-200 text-sky-900">
                          Quietest: {hm.quietestSlot.dayLabel} {hm.quietestSlot.hourLabel} (
                          {hm.quietestSlot.utilizationPercent.toFixed(0)}%)
                        </span>
                      )}
                    </div>
                  </div>

                  {hm.rows.length > 0 && hm.hours.length > 0 ? (
                    <div className="rounded-2xl border border-slate-200 p-3.5 bg-slate-50/40 space-y-2 overflow-x-auto">
                      <div
                        className="grid gap-1.5 items-center"
                        style={{
                          gridTemplateColumns: `46px repeat(${hm.hours.length}, minmax(44px, 1fr))`,
                        }}
                      >
                        <div />
                        {hm.hours.map((h) => (
                          <div
                            key={h.hour}
                            className="text-center text-[10px] font-bold uppercase text-slate-500 tabular-nums"
                          >
                            {h.label}
                          </div>
                        ))}
                        {hm.rows.map((row) => (
                          <div key={row.weekday} className="contents">
                            <div className="text-xs font-extrabold text-slate-700">
                              {row.dayLabel}
                            </div>
                            {row.cells.map((cell) => {
                              const hourLabel =
                                hm.hours.find((x) => x.hour === cell.hour)?.label ?? "";
                              return (
                                <div
                                  key={`${row.weekday}-${cell.hour}`}
                                  title={`${row.dayLabel} ${hourLabel}: ${
                                    cell.utilizationPercent !== null
                                      ? `${cell.utilizationPercent.toFixed(1)}%`
                                      : "—"
                                  } (${cell.caseCount} cases, ${cell.gaCaseCount} GA)`}
                                  className={`rounded-lg py-1.5 px-1 text-center leading-tight tabular-nums ${cellStyle(
                                    cell.utilizationPercent
                                  )}`}
                                >
                                  <div className="text-[11px] font-black">
                                    {cell.utilizationPercent !== null &&
                                    cell.utilizationPercent > 0
                                      ? `${Math.round(cell.utilizationPercent)}%`
                                      : "—"}
                                  </div>
                                  {cell.gaCaseCount > 0 && (
                                    <div className="text-[9px] font-bold opacity-85">
                                      {cell.gaCaseCount} GA
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        ))}
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[10px] font-semibold text-slate-500">
                        <span>
                          % of active room-minutes occupied per hour (sub-label shows GA case overlap count)
                        </span>
                        <div className="flex items-center gap-2.5">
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
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500 italic">
                      No operational hours data available in this period.
                    </p>
                  )}
                </section>
              );
            })()}

            {/* Procedure Mix & Case Context Side-by-Side */}
            <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 mb-2.5">
                  2. Procedure Mix &amp; Room Activity
                </h3>
                <table className="w-full text-xs border-collapse border border-slate-200 rounded-xl overflow-hidden tabular-nums">
                  <thead className="bg-slate-50 text-slate-500 font-bold uppercase text-[10px]">
                    <tr>
                      <th className="text-left px-3 py-2">Complexity Tier</th>
                      <th className="text-right px-3 py-2">Cases</th>
                      <th className="text-right px-3 py-2">Share</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {data.metrics.volumeAndMix.byTier.map((t) => (
                      <tr key={t.tierId}>
                        <td className="px-3 py-2 font-bold">{t.name}</td>
                        <td className="px-3 py-2 text-right font-mono">{t.count}</td>
                        <td className="px-3 py-2 text-right font-mono">
                          {t.percent.toFixed(1)}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <div className="mt-3 grid grid-cols-3 gap-2">
                  {data.roomBreakdown.map((r) => (
                    <div
                      key={r.roomId}
                      className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
                    >
                      <div className="font-extrabold text-slate-900">{r.roomName}</div>
                      <div className="text-slate-600 tabular-nums mt-0.5">
                        {r.completedCases} cases · TO {fmtMin(r.medianTurnoverMinutes)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 mb-2.5">
                  3. Case Context Breakdown (OP/IP · Add-On · Sedation)
                </h3>
                <div className="grid grid-cols-2 gap-2 mb-3">
                  <div className="rounded-xl border border-slate-200 p-2.5 text-center">
                    <div className="text-[10px] font-bold uppercase text-slate-500">
                      Outpatient
                    </div>
                    <div className="text-lg font-extrabold tabular-nums">
                      {data.metrics.caseContext.outpatientCount}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {data.metrics.caseContext.outpatientPercent}%
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 p-2.5 text-center">
                    <div className="text-[10px] font-bold uppercase text-slate-500">
                      Inpatient
                    </div>
                    <div className="text-lg font-extrabold tabular-nums">
                      {data.metrics.caseContext.inpatientCount}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {data.metrics.caseContext.inpatientPercent}%
                    </div>
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 p-3 text-xs space-y-1.5 tabular-nums">
                  <div className="flex justify-between">
                    <span className="font-semibold text-slate-600">Add-On Cases</span>
                    <span className="font-bold">
                      {data.metrics.caseContext.addOnCount} (
                      {data.metrics.caseContext.addOnPercent}%)
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="font-semibold text-slate-600">Moderate Sedation</span>
                    <span className="font-bold">
                      {data.metrics.caseContext.modSedCount} (
                      {data.metrics.caseContext.modSedPercent}%)
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="font-semibold text-slate-600">General Anesthesia (GA)</span>
                    <span className="font-bold">
                      {data.metrics.caseContext.gaCount} (
                      {data.metrics.caseContext.gaPercent}%)
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="font-semibold text-slate-600">Local</span>
                    <span className="font-bold">
                      {data.metrics.caseContext.localCount} (
                      {data.metrics.caseContext.localPercent}%)
                    </span>
                  </div>
                </div>
              </div>
            </section>

            {/* Delay Drivers & Cancellations */}
            <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 mb-2.5">
                  4. Top Delay Drivers ({data.metrics.delayDrivers.totalTagged} Tagged)
                </h3>
                {data.metrics.delayDrivers.allReasons.length === 0 ? (
                  <p className="text-xs text-slate-500 italic">
                    No delay reasons tagged in this period.
                  </p>
                ) : (
                  <table className="w-full text-xs border-collapse border border-slate-200 tabular-nums">
                    <thead className="bg-slate-50 text-slate-500 font-bold uppercase text-[10px]">
                      <tr>
                        <th className="text-left px-3 py-2">Delay Cause</th>
                        <th className="text-right px-3 py-2">FCOTS</th>
                        <th className="text-right px-3 py-2">TO</th>
                        <th className="text-right px-3 py-2">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {data.metrics.delayDrivers.allReasons.slice(0, 6).map((d) => (
                        <tr key={d.reasonId}>
                          <td className="px-3 py-1.5 font-bold">{d.label}</td>
                          <td className="px-3 py-1.5 text-right font-mono">{d.fcotsCount}</td>
                          <td className="px-3 py-1.5 text-right font-mono">{d.turnoverCount}</td>
                          <td className="px-3 py-1.5 text-right font-mono font-bold">
                            {d.count} ({d.sharePercent.toFixed(0)}%)
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              <div>
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 mb-2.5">
                  5. Cancellations ({data.metrics.cancellations.count} ·{" "}
                  {fmtPct(data.metrics.cancellations.ratePercent)})
                </h3>
                {data.metrics.cancellations.allReasons.length === 0 ? (
                  <p className="text-xs text-slate-500 italic">
                    No cancellations logged in this period.
                  </p>
                ) : (
                  <table className="w-full text-xs border-collapse border border-slate-200 tabular-nums">
                    <thead className="bg-slate-50 text-slate-500 font-bold uppercase text-[10px]">
                      <tr>
                        <th className="text-left px-3 py-2">Root Cause</th>
                        <th className="text-right px-3 py-2">Count</th>
                        <th className="text-right px-3 py-2">Share</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {data.metrics.cancellations.allReasons.slice(0, 6).map((r) => (
                        <tr key={r.reasonId}>
                          <td className="px-3 py-1.5 font-bold">{r.label}</td>
                          <td className="px-3 py-1.5 text-right font-mono">{r.count}</td>
                          <td className="px-3 py-1.5 text-right font-mono">
                            {r.sharePercent.toFixed(0)}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </section>

            {/* Clinical Safety & Complications */}
            <section>
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 mb-2.5">
                6. Clinical Safety &amp; Complication Rates (n={data.metrics.completedCases})
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs tabular-nums">
                <div className="rounded-xl border border-slate-200 p-3">
                  <div className="font-bold text-slate-500 uppercase text-[10px]">
                    Pneumothorax
                  </div>
                  <div className="text-xl font-black mt-1">
                    {fmtPct(data.metrics.complications.pneumothorax.ratePercent)}
                  </div>
                  <div className="text-slate-500">
                    n={data.metrics.complications.pneumothorax.count} · Goal ≤{" "}
                    {data.goals.pneumothoraxPercent.target}%
                  </div>
                  {comparePrior && (
                    <DeltaBadge
                      current={data.metrics.complications.pneumothorax.ratePercent}
                      prior={data.priorMetrics.complications.pneumothorax.ratePercent}
                      unit="%"
                      direction="lower_is_better"
                    />
                  )}
                </div>
                <div className="rounded-xl border border-slate-200 p-3">
                  <div className="font-bold text-slate-500 uppercase text-[10px]">
                    Bleeding (Nashville 3–4)
                  </div>
                  <div className="text-xl font-black mt-1">
                    {fmtPct(data.metrics.complications.bleeding.combinedRatePercent)}
                  </div>
                  <div className="text-slate-500">
                    G3: {data.metrics.complications.bleeding.grade3Count} · G4:{" "}
                    {data.metrics.complications.bleeding.grade4Count}
                  </div>
                  {comparePrior && (
                    <DeltaBadge
                      current={data.metrics.complications.bleeding.combinedRatePercent}
                      prior={data.priorMetrics.complications.bleeding.combinedRatePercent}
                      unit="%"
                      direction="lower_is_better"
                    />
                  )}
                </div>
                <div className="rounded-xl border border-slate-200 p-3">
                  <div className="font-bold text-slate-500 uppercase text-[10px]">
                    Sedation Events
                  </div>
                  <div className="text-xl font-black mt-1">
                    {fmtPct(data.metrics.complications.sedation.combinedRatePercent)}
                  </div>
                  <div className="text-slate-500">
                    Intub: {data.metrics.complications.sedation.unplannedIntubationCount} ·
                    Rev: {data.metrics.complications.sedation.reversalAgentCount}
                  </div>
                  {comparePrior && (
                    <DeltaBadge
                      current={data.metrics.complications.sedation.combinedRatePercent}
                      prior={data.priorMetrics.complications.sedation.combinedRatePercent}
                      unit="%"
                      direction="lower_is_better"
                    />
                  )}
                </div>
                <div className="rounded-xl border border-slate-200 p-3">
                  <div className="font-bold text-slate-500 uppercase text-[10px]">
                    Unplanned Escalation
                  </div>
                  <div className="text-xl font-black mt-1">
                    {fmtPct(data.metrics.complications.unplannedEscalation.ratePercent)}
                  </div>
                  <div className="text-slate-500">
                    n={data.metrics.complications.unplannedEscalation.count} · Goal ≤{" "}
                    {data.goals.escalationPercent.target}%
                  </div>
                  {comparePrior && (
                    <DeltaBadge
                      current={data.metrics.complications.unplannedEscalation.ratePercent}
                      prior={data.priorMetrics.complications.unplannedEscalation.ratePercent}
                      unit="%"
                      direction="lower_is_better"
                    />
                  )}
                </div>
              </div>
            </section>

            {/* Optional Admin-Only Physician Summary */}
            {includePhysicians && (
              <section
                id="executive-report-physician-section"
                className="pt-4 border-t border-slate-200 break-before-auto"
              >
                <div className="flex items-center justify-between mb-2.5">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                    7. Attending Physician Room Monitoring
                  </h3>
                </div>
                <table className="w-full text-xs border-collapse border border-slate-200 tabular-nums">
                  <thead className="bg-slate-50 text-slate-500 font-bold uppercase text-[10px]">
                    <tr>
                      <th className="text-left px-3 py-2">Physician</th>
                      <th className="text-right px-3 py-2">Cases</th>
                      <th className="text-left px-3 py-2">Rooms Worked</th>
                      <th className="text-right px-3 py-2">FCOTS</th>
                      <th className="text-right px-3 py-2">Ready → MD</th>
                      <th className="text-right px-3 py-2">MD → Scope</th>
                      <th className="text-right px-3 py-2">Avg Var</th>
                      <th className="text-right px-3 py-2">In Block</th>
                      <th className="text-right px-3 py-2">Complications</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {data.physicianSummary.map((row) => (
                      <tr key={row.physicianId ?? "unassigned"}>
                        <td className="px-3 py-2 font-bold">{row.physicianName}</td>
                        <td className="px-3 py-2 text-right font-mono">{row.totalCases}</td>
                        <td className="px-3 py-2 text-slate-600">
                          {row.roomsWorked.length > 0
                            ? row.roomsWorked
                                .map((rm) => `${rm.roomName} (${rm.count})`)
                                .join(", ")
                            : "—"}
                        </td>
                        <td className="px-3 py-2 text-right font-mono">
                          {fmtPct(row.fcotsRatePercent)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono">
                          {fmtSigned(row.avgPatientReadyToPhysicianMinutes)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono">
                          {fmtMin(row.avgPhysicianToScopeMinutes)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono">
                          {fmtSigned(row.avgVarianceMinutes)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono">
                          {fmtPct(row.withinBlockPercent)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono">
                          {row.complicationsCount}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            )}
          </article>
        )}
      </main>
    </div>
  );
}
