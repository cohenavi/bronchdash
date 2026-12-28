"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  ArrowLeft,
  Calendar,
  FileText,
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
  goals: MetricGoals;
  metrics: WindowMetrics;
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

export function ExecutiveReportClient() {
  const [authorized, setAuthorized] = useState<boolean | null>(null);
  const [suiteName, setSuiteName] = useState("Bronchoscopy Suite");
  const [preset, setPreset] = useState<
    "last_week" | "four_week" | "quarter" | "ytd" | "custom"
  >("four_week");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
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

          <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
            <input
              id="chk-report-include-physicians"
              type="checkbox"
              checked={includePhysicians}
              onChange={(e) => setIncludePhysicians(e.target.checked)}
              className="w-4 h-4 accent-slate-900"
            />
            <UserCheck className="w-4 h-4 text-sky-700" />
            Include Admin-Only Physician Summary
          </label>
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
                </div>
              </div>
            </section>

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
                  3. Case Context Breakdown (OP/IP/ICU · Add-On · Anesthesia)
                </h3>
                <div className="grid grid-cols-3 gap-2 mb-3">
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
                  <div className="rounded-xl border border-slate-200 p-2.5 text-center">
                    <div className="text-[10px] font-bold uppercase text-slate-500">
                      ICU
                    </div>
                    <div className="text-lg font-extrabold tabular-nums">
                      {data.metrics.caseContext.icuCount}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {data.metrics.caseContext.icuPercent}%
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
                    <span className="font-semibold text-slate-600">MAC</span>
                    <span className="font-bold">
                      {data.metrics.caseContext.macCount} (
                      {data.metrics.caseContext.macPercent}%)
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="font-semibold text-slate-600">General Anesthesia (GA)</span>
                    <span className="font-bold">
                      {data.metrics.caseContext.gaCount} (
                      {data.metrics.caseContext.gaPercent}%)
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
                    7. Attending Physician Room Monitoring (Admin-Only · Excluded from TV)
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
