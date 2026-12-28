"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  CalendarX2,
  CheckCircle2,
  ClipboardList,
  Edit3,
  FileText,
  Monitor,
  Plus,
  ShieldAlert,
  Tablet,
  Trash2,
  UserCheck,
} from "lucide-react";
import {
  CancellationEventDto,
  CancellationReasonDto,
  ComplexityTierDto,
  countFlaggedComplications,
  DelayReasonDto,
  formatTimeClock,
  PhysicianDto,
  ProcedureCaseDto,
} from "@/components/logger/types";
import { PhysicianSummaryRow } from "@/lib/physician-metrics";
import { CaseEditorModal } from "./CaseEditorModal";
import { DatabaseResetCard } from "./DatabaseResetCard";
import { PinGate } from "./PinGate";

interface RoomItem {
  id: string;
  name: string;
  isActive: boolean;
}

interface AdminCasesResponse {
  authorized: boolean;
  pinEnabled: boolean;
  suiteName: string;
  defaultFirstCaseTime?: string;
  cases?: ProcedureCaseDto[];
  cancellations?: CancellationEventDto[];
  rooms?: RoomItem[];
  complexityTiers?: ComplexityTierDto[];
  cancellationReasons?: CancellationReasonDto[];
  physicians?: PhysicianDto[];
  delayReasons?: DelayReasonDto[];
  physicianSummary?: PhysicianSummaryRow[];
  counts?: {
    totalCases: number;
    totalCancellations: number;
  };
}

function getLocalTodayStr(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
    now.getDate()
  ).padStart(2, "0")}`;
}

function shiftLocalDate(daysDelta: number): string {
  const dt = new Date();
  dt.setDate(dt.getDate() + daysDelta);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(
    dt.getDate()
  ).padStart(2, "0")}`;
}

function calcScopeMinutes(c: ProcedureCaseDto): string {
  if (!c.scopeInAt || !c.scopeOutAt) return "—";
  const mins = (new Date(c.scopeOutAt).getTime() - new Date(c.scopeInAt).getTime()) / 60000;
  return `${mins.toFixed(0)}m`;
}

export function CaseManagerClient() {
  const [data, setData] = useState<AdminCasesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<
    "cases" | "physicians" | "cancellations" | "reset"
  >("cases");

  // Filters
  const [fromDate, setFromDate] = useState<string>(() => shiftLocalDate(-30));
  const [toDate, setToDate] = useState<string>(() => getLocalTodayStr());
  const [roomFilter, setRoomFilter] = useState("ALL");
  const [tierFilter, setTierFilter] = useState("ALL");
  const [physicianFilter, setPhysicianFilter] = useState("ALL");
  const [complicationsOnly, setComplicationsOnly] = useState(false);

  // Modals / Inline actions
  const [editorState, setEditorState] = useState<{
    open: boolean;
    mode: "create" | "edit";
    target: ProcedureCaseDto | null;
  }>({ open: false, mode: "create", target: null });
  const [confirmDeleteCaseId, setConfirmDeleteCaseId] = useState<string | null>(null);
  const [confirmDeleteCancelId, setConfirmDeleteCancelId] = useState<string | null>(null);

  // Retroactive cancellation quick-add
  const [newCancelDate, setNewCancelDate] = useState<string>(() => getLocalTodayStr());
  const [newCancelReasonId, setNewCancelReasonId] = useState("");
  const [newCancelTierId, setNewCancelTierId] = useState("");
  const [busy, setBusy] = useState(false);

  const [toast, setToast] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  const notify = useCallback((text: string, kind: "ok" | "error" = "ok") => {
    setToast({ text, kind });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const loadData = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (fromDate) params.set("from", fromDate);
      if (toDate) params.set("to", toDate);
      if (roomFilter !== "ALL") params.set("roomId", roomFilter);
      if (tierFilter !== "ALL") params.set("tierId", tierFilter);
      if (physicianFilter !== "ALL") params.set("physicianId", physicianFilter);
      if (complicationsOnly) params.set("complicationsOnly", "true");

      const res = await fetch(`/api/admin/cases?${params.toString()}`, {
        cache: "no-store",
      });
      if (!res.ok) throw new Error("Failed to load case records");
      const json: AdminCasesResponse = await res.json();
      setData(json);
      if (json.cancellationReasons && json.cancellationReasons.length > 0) {
        setNewCancelReasonId((prev) => prev || json.cancellationReasons![0].id);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate, roomFilter, tierFilter, physicianFilter, complicationsOnly]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleDeleteCase = async (id: string) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/cases/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Could not delete case");
      setConfirmDeleteCaseId(null);
      notify("Case deleted and room turnovers recalculated");
      await loadData();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Delete failed", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleAddCancellation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCancelReasonId || busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/cancellations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          operationalDate: newCancelDate,
          reasonId: newCancelReasonId,
          complexityTierId: newCancelTierId || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not add cancellation");
      notify(`Added cancellation on ${newCancelDate}`);
      await loadData();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to add cancellation", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteCancellation = async (id: string) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/cancellations/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Could not delete cancellation");
      setConfirmDeleteCancelId(null);
      notify("Cancellation event deleted");
      await loadData();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Delete failed", "error");
    } finally {
      setBusy(false);
    }
  };

  if (loading || !data) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f3f6fa] text-slate-600 font-semibold">
        Loading Case Records...
      </div>
    );
  }

  if (!data.authorized) {
    return <PinGate suiteName={data.suiteName} onUnlocked={loadData} />;
  }

  const cases = data.cases ?? [];
  const cancellations = data.cancellations ?? [];
  const rooms = data.rooms ?? [];
  const tiers = data.complexityTiers ?? [];
  const reasons = data.cancellationReasons ?? [];
  const physicians = data.physicians ?? [];
  const delayReasons = data.delayReasons ?? [];
  const physicianSummary = data.physicianSummary ?? [];
  const totalCases = data.counts?.totalCases ?? 0;
  const totalCancellations = data.counts?.totalCancellations ?? 0;

  return (
    <div className="min-h-screen bg-[#f3f6fa] text-slate-900 pb-16">
      {/* Top Header */}
      <header className="bg-slate-900 text-white px-6 py-4 sticky top-0 z-30 shadow-sm">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              id="link-back-to-settings"
              href="/settings"
              className="px-3.5 h-10 rounded-xl bg-slate-800 hover:bg-slate-700 flex items-center gap-2 text-sm font-bold text-slate-100 border border-slate-700"
            >
              <ArrowLeft className="w-4 h-4 text-teal-300" />
              Admin Settings
            </Link>
            <div>
              <div className="flex items-center gap-2">
                <ClipboardList className="w-4 h-4 text-teal-400" />
                <h1 className="text-xl font-extrabold tracking-tight">
                  Case Logs, Physician Monitoring &amp; Database Management
                </h1>
              </div>
              <p className="text-xs text-slate-400">
                {data.suiteName} · Admin-only view (Physician metrics are excluded from the TV Dashboard)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              id="link-executive-pdf-report"
              href="/settings/report"
              className="px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-600 border border-teal-500/40 text-sm font-bold text-white flex items-center gap-1.5"
            >
              <FileText className="w-4 h-4" />
              Executive PDF Report
            </Link>
            <Link
              href="/logger"
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sm font-semibold text-slate-200 flex items-center gap-1.5"
            >
              <Tablet className="w-4 h-4 text-teal-300" />
              Logger
            </Link>
            <Link
              href="/report-card"
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sm font-semibold text-slate-200 flex items-center gap-1.5"
            >
              <Monitor className="w-4 h-4 text-sky-300" />
              Report Card
            </Link>
          </div>
        </div>
      </header>

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50">
          <div
            role="status"
            className={`px-5 py-3.5 rounded-2xl shadow-xl font-bold text-sm flex items-center gap-2.5 border ${
              toast.kind === "error"
                ? "bg-rose-700 text-white border-rose-800"
                : "bg-slate-900 text-white border-teal-500/40"
            }`}
          >
            <CheckCircle2 className="w-5 h-5 text-teal-300" />
            <span>{toast.text}</span>
          </div>
        </div>
      )}

      <main className="max-w-7xl mx-auto px-6 py-7 space-y-6">
        {/* Top Action & Summary Strip */}
        <section className="flex flex-wrap items-center justify-between gap-4 bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs">
          <div className="flex flex-wrap items-center gap-6">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Total Cases in Database
              </p>
              <p
                id="total-cases-count"
                className="text-3xl font-black text-slate-900 tabular-nums"
              >
                {totalCases}
              </p>
            </div>
            <div className="h-10 w-px bg-slate-200" />
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Total Cancellations
              </p>
              <p
                id="total-cancellations-count"
                className="text-3xl font-black text-amber-700 tabular-nums"
              >
                {totalCancellations}
              </p>
            </div>
            <div className="h-10 w-px bg-slate-200" />
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Active Physicians
              </p>
              <p className="text-3xl font-black text-sky-700 tabular-nums">
                {physicians.filter((p) => p.isActive).length}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              id="btn-add-forgotten-case"
              type="button"
              onClick={() =>
                setEditorState({ open: true, mode: "create", target: null })
              }
              className="h-11 px-5 rounded-xl bg-teal-700 hover:bg-teal-600 text-white font-bold text-sm flex items-center gap-2 shadow-xs"
            >
              <Plus className="w-4 h-4" />
              Add Forgotten Case
            </button>
          </div>
        </section>

        {/* Tabs */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
          <button
            id="tab-cases"
            type="button"
            onClick={() => setActiveTab("cases")}
            className={`h-10 px-4 rounded-xl text-sm font-bold flex items-center gap-2 transition-colors ${
              activeTab === "cases"
                ? "bg-slate-900 text-white"
                : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
            }`}
          >
            <ClipboardList className="w-4 h-4" />
            Procedure Cases ({cases.length})
          </button>
          <button
            id="tab-physician-monitoring"
            type="button"
            onClick={() => setActiveTab("physicians")}
            className={`h-10 px-4 rounded-xl text-sm font-bold flex items-center gap-2 transition-colors ${
              activeTab === "physicians"
                ? "bg-sky-700 text-white"
                : "bg-white border border-sky-200 text-sky-900 hover:bg-sky-50"
            }`}
          >
            <UserCheck className="w-4 h-4" />
            Physician Room Monitoring ({physicianSummary.length})
          </button>
          <button
            id="tab-cancellations"
            type="button"
            onClick={() => setActiveTab("cancellations")}
            className={`h-10 px-4 rounded-xl text-sm font-bold flex items-center gap-2 transition-colors ${
              activeTab === "cancellations"
                ? "bg-slate-900 text-white"
                : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
            }`}
          >
            <CalendarX2 className="w-4 h-4" />
            Same-Day Cancellations ({cancellations.length})
          </button>
          <button
            id="tab-database-reset"
            type="button"
            onClick={() => setActiveTab("reset")}
            className={`h-10 px-4 rounded-xl text-sm font-bold flex items-center gap-2 transition-colors ${
              activeTab === "reset"
                ? "bg-rose-700 text-white"
                : "bg-white border border-rose-200 text-rose-800 hover:bg-rose-50"
            }`}
          >
            <Trash2 className="w-4 h-4" />
            Delete Database / Start Fresh
          </button>
        </div>

        {/* Filter Bar (for Cases, Physician Monitoring & Cancellations) */}
        {activeTab !== "reset" && (
          <section className="bg-white rounded-2xl border border-slate-200/90 p-4 flex flex-wrap items-end gap-3 shadow-xs">
            <div className="flex flex-wrap gap-1.5 mr-2">
              {[
                { label: "Today", from: getLocalTodayStr(), to: getLocalTodayStr() },
                { label: "7 Days", from: shiftLocalDate(-7), to: getLocalTodayStr() },
                { label: "30 Days", from: shiftLocalDate(-30), to: getLocalTodayStr() },
                { label: "All Time", from: "", to: "" },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setFromDate(preset.from);
                    setToDate(preset.to);
                  }}
                  className={`h-10 px-3 rounded-xl text-xs font-bold border ${
                    fromDate === preset.from && toDate === preset.to
                      ? "bg-slate-900 border-slate-900 text-white"
                      : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                From
              </label>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="h-10 rounded-xl border border-slate-300 px-2.5 text-xs font-mono font-bold"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                To
              </label>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="h-10 rounded-xl border border-slate-300 px-2.5 text-xs font-mono font-bold"
              />
            </div>

            {(activeTab === "cases" || activeTab === "physicians") && (
              <>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                    Room
                  </label>
                  <select
                    value={roomFilter}
                    onChange={(e) => setRoomFilter(e.target.value)}
                    className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold"
                  >
                    <option value="ALL">All Rooms</option>
                    {rooms.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                    Physician
                  </label>
                  <select
                    id="filter-physician"
                    value={physicianFilter}
                    onChange={(e) => setPhysicianFilter(e.target.value)}
                    className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold"
                  >
                    <option value="ALL">All Physicians</option>
                    <option value="UNASSIGNED">Unassigned</option>
                    {physicians.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}

            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                Complexity
              </label>
              <select
                value={tierFilter}
                onChange={(e) => setTierFilter(e.target.value)}
                className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold"
              >
                <option value="ALL">All Tiers</option>
                {tiers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>

            {activeTab === "cases" && (
              <label className="inline-flex items-center gap-2 h-10 px-3 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={complicationsOnly}
                  onChange={(e) => setComplicationsOnly(e.target.checked)}
                  className="w-4 h-4 accent-rose-700"
                />
                Flagged Complications Only
              </label>
            )}
          </section>
        )}

        {/* TAB 1: Procedure Cases Table */}
        {activeTab === "cases" && (
          <section className="bg-white rounded-3xl border border-slate-200/90 shadow-xs overflow-hidden">
            {cases.length === 0 ? (
              <div className="p-12 text-center space-y-3">
                <p className="text-slate-600 font-bold">
                  No procedure cases match the current filters.
                </p>
                <button
                  type="button"
                  onClick={() =>
                    setEditorState({ open: true, mode: "create", target: null })
                  }
                  className="h-10 px-4 rounded-xl bg-teal-700 hover:bg-teal-600 text-white font-bold text-sm inline-flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  Add a Retroactive Case
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold uppercase tracking-wider text-slate-500">
                      <th className="text-left py-3 px-4">Case</th>
                      <th className="text-left py-3 px-3">Date &amp; Room</th>
                      <th className="text-left py-3 px-3">Physician</th>
                      <th className="text-left py-3 px-3">Complexity</th>
                      <th className="text-left py-3 px-3">
                        WI / SI / SO / WO
                      </th>
                      <th className="text-left py-3 px-3">Scope / Turn</th>
                      <th className="text-left py-3 px-3">Safety Flags</th>
                      <th className="text-right py-3 px-4">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {cases.map((c) => {
                      const compCount = countFlaggedComplications({
                        complicationPneumothorax: c.complicationPneumothorax,
                        bleedingNashvilleGrade: c.bleedingNashvilleGrade,
                        sedationUnplannedIntubation:
                          c.sedationUnplannedIntubation,
                        sedationReversalAgentUsed: c.sedationReversalAgentUsed,
                        unplannedEscalationAdmission:
                          c.unplannedEscalationAdmission,
                      });
                      const isDeleting = confirmDeleteCaseId === c.id;

                      return (
                        <tr key={c.id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-4">
                            <div className="font-mono font-extrabold text-slate-900">
                              {c.caseCode}
                            </div>
                            <div className="flex items-center gap-1.5 mt-0.5">
                              {c.isFirstCaseOfDay && (
                                <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-sky-100 text-sky-900">
                                  1st Case
                                </span>
                              )}
                              <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                                {c.status}
                              </span>
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            <div className="font-mono font-bold text-slate-800 tabular-nums">
                              {c.operationalDate}
                            </div>
                            <div className="text-xs font-semibold text-slate-500">
                              {c.room.name}
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            {c.physician ? (
                              <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-sky-50 border border-sky-200 text-sky-950 font-bold text-xs">
                                {c.physician.name}
                              </span>
                            ) : (
                              <span className="text-xs text-slate-400">
                                Unassigned
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3">
                            <div className="inline-flex items-center gap-1.5 font-bold text-slate-900">
                              <span
                                className="w-2.5 h-2.5 rounded-full shrink-0"
                                style={{
                                  backgroundColor: c.complexityTier.colorHex,
                                }}
                              />
                              {c.complexityTier.name}
                            </div>
                            <div className="text-xs text-slate-500 tabular-nums">
                              Block: {c.scheduledBlockMinutes}m
                            </div>
                          </td>
                          <td className="py-3 px-3 font-mono text-xs font-semibold text-slate-700 tabular-nums whitespace-nowrap">
                            {formatTimeClock(c.wheelsInAt)} ·{" "}
                            {formatTimeClock(c.scopeInAt)} ·{" "}
                            {formatTimeClock(c.scopeOutAt)} ·{" "}
                            {formatTimeClock(c.wheelsOutAt)}
                          </td>
                          <td className="py-3 px-3 font-mono text-xs tabular-nums">
                            <div className="font-bold text-slate-900">
                              {calcScopeMinutes(c)}
                            </div>
                            <div className="text-slate-500">
                              {c.turnoverMinutes !== null
                                ? `Turn ${c.turnoverMinutes.toFixed(0)}m`
                                : "—"}
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            {compCount === 0 ? (
                              <span className="text-xs font-semibold text-emerald-700">
                                None
                              </span>
                            ) : (
                              <div className="flex flex-wrap gap-1">
                                {c.complicationPneumothorax && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-100 text-rose-900 text-[11px] font-bold">
                                    <ShieldAlert className="w-3 h-3" />
                                    PTX
                                  </span>
                                )}
                                {c.bleedingNashvilleGrade && (
                                  <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-950 text-[11px] font-bold">
                                    Bleed G{c.bleedingNashvilleGrade}
                                  </span>
                                )}
                                {c.sedationUnplannedIntubation && (
                                  <span className="px-2 py-0.5 rounded-md bg-rose-100 text-rose-900 text-[11px] font-bold">
                                    Intub
                                  </span>
                                )}
                                {c.sedationReversalAgentUsed && (
                                  <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-950 text-[11px] font-bold">
                                    Reversal
                                  </span>
                                )}
                                {c.unplannedEscalationAdmission && (
                                  <span className="px-2 py-0.5 rounded-md bg-rose-100 text-rose-900 text-[11px] font-bold">
                                    Admit
                                  </span>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            {isDeleting ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleDeleteCase(c.id)}
                                  className="h-8 px-2.5 rounded-lg bg-rose-700 text-white text-xs font-bold"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteCaseId(null)}
                                  className="h-8 px-2.5 rounded-lg bg-slate-200 text-slate-700 text-xs font-bold"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  id={`btn-edit-case-${c.id}`}
                                  type="button"
                                  onClick={() =>
                                    setEditorState({
                                      open: true,
                                      mode: "edit",
                                      target: c,
                                    })
                                  }
                                  className="h-9 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                  Edit
                                </button>
                                <button
                                  id={`btn-delete-case-${c.id}`}
                                  type="button"
                                  onClick={() => setConfirmDeleteCaseId(c.id)}
                                  className="h-9 w-9 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 inline-flex items-center justify-center"
                                  aria-label={`Delete case ${c.caseCode}`}
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* TAB 2: Admin-Only Physician Room Monitoring */}
        {activeTab === "physicians" && (
          <section className="bg-white rounded-3xl border border-slate-200/90 shadow-xs overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  Physician Room Activity &amp; Operational Monitoring
                </h2>
                <p className="text-xs text-slate-500">
                  Admin-only breakdown across the active date/room filter · Not displayed on the public TV Report Card
                </p>
              </div>
              <span className="text-xs font-bold px-3 py-1 rounded-lg bg-sky-100 text-sky-900">
                Alphabetical Order
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="bg-slate-50/70 border-b border-slate-200 text-xs font-bold uppercase tracking-wider text-slate-500">
                    <th className="text-left py-3 px-5">Physician</th>
                    <th className="text-right py-3 px-3">Cases</th>
                    <th className="text-left py-3 px-4">Rooms Worked</th>
                    <th className="text-right py-3 px-3">FCOTS</th>
                    <th className="text-right py-3 px-3">Ready → MD</th>
                    <th className="text-right py-3 px-3">MD → Scope</th>
                    <th className="text-right py-3 px-3">Avg Block Var</th>
                    <th className="text-right py-3 px-3">Within Block</th>
                    <th className="text-right py-3 px-5">Safety Events</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {physicianSummary.map((row) => (
                    <tr
                      key={row.physicianId ?? "unassigned"}
                      className="hover:bg-slate-50/70"
                    >
                      <td className="py-3.5 px-5 font-extrabold text-slate-900">
                        {row.physicianName}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono font-extrabold text-slate-900 tabular-nums">
                        {row.completedCases}
                      </td>
                      <td className="py-3.5 px-4">
                        {row.roomsWorked.length === 0 ? (
                          <span className="text-xs text-slate-400">—</span>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {row.roomsWorked.map((rm) => (
                              <span
                                key={rm.roomName}
                                className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-700 tabular-nums"
                              >
                                {rm.roomName}: {rm.count}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono font-bold tabular-nums">
                        {row.fcotsRatePercent !== null
                          ? `${row.fcotsRatePercent.toFixed(1)}% (${row.fcotsOnTime}/${row.fcotsTotal})`
                          : "—"}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono font-bold tabular-nums">
                        {row.avgPatientReadyToPhysicianMinutes !== null
                          ? `${row.avgPatientReadyToPhysicianMinutes > 0 ? "+" : ""}${row.avgPatientReadyToPhysicianMinutes.toFixed(1)}m`
                          : "—"}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono font-bold tabular-nums">
                        {row.avgPhysicianToScopeMinutes !== null
                          ? `${row.avgPhysicianToScopeMinutes.toFixed(1)}m`
                          : "—"}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono font-bold tabular-nums">
                        {row.avgVarianceMinutes !== null
                          ? `${row.avgVarianceMinutes > 0 ? "+" : ""}${row.avgVarianceMinutes.toFixed(1)}m`
                          : "—"}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono font-bold tabular-nums">
                        {row.withinBlockPercent !== null
                          ? `${row.withinBlockPercent.toFixed(1)}%`
                          : "—"}
                      </td>
                      <td className="py-3.5 px-5 text-right font-mono font-bold tabular-nums">
                        <span
                          className={
                            row.complicationsCount > 0
                              ? "text-rose-700"
                              : "text-emerald-700"
                          }
                        >
                          {row.complicationsCount}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* TAB 3: Same-Day Cancellations */}
        {activeTab === "cancellations" && (
          <section className="space-y-4">
            <form
              onSubmit={handleAddCancellation}
              className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs flex flex-wrap items-end gap-3"
            >
              <div>
                <label
                  htmlFor="cancel-add-date"
                  className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1"
                >
                  Operational Date
                </label>
                <input
                  id="cancel-add-date"
                  type="date"
                  required
                  value={newCancelDate}
                  onChange={(e) => setNewCancelDate(e.target.value)}
                  className="h-11 rounded-xl border border-slate-300 px-3 text-sm font-mono font-bold"
                />
              </div>
              <div className="flex-1 min-w-[200px]">
                <label
                  htmlFor="cancel-add-reason"
                  className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1"
                >
                  Root Cause
                </label>
                <select
                  id="cancel-add-reason"
                  value={newCancelReasonId}
                  onChange={(e) => setNewCancelReasonId(e.target.value)}
                  className="w-full h-11 rounded-xl border border-slate-300 bg-white px-3 text-sm font-bold"
                >
                  {reasons.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="cancel-add-tier"
                  className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1"
                >
                  Complexity (Optional)
                </label>
                <select
                  id="cancel-add-tier"
                  value={newCancelTierId}
                  onChange={(e) => setNewCancelTierId(e.target.value)}
                  className="h-11 rounded-xl border border-slate-300 bg-white px-3 text-sm font-bold"
                >
                  <option value="">Unspecified</option>
                  {tiers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
              <button
                id="btn-add-retro-cancellation"
                type="submit"
                disabled={busy || !newCancelReasonId}
                className="h-11 px-5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-bold text-sm flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                Add Forgotten Cancellation
              </button>
            </form>

            <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs overflow-hidden">
              {cancellations.length === 0 ? (
                <div className="p-10 text-center text-slate-500 font-semibold text-sm">
                  No cancellations found in this date range.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold uppercase tracking-wider text-slate-500">
                        <th className="text-left py-3 px-4">Operational Date</th>
                        <th className="text-left py-3 px-3">Root Cause</th>
                        <th className="text-left py-3 px-3">Complexity Tier</th>
                        <th className="text-left py-3 px-3">Logged At</th>
                        <th className="text-right py-3 px-4">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {cancellations.map((ev) => {
                        const isDel = confirmDeleteCancelId === ev.id;
                        return (
                          <tr key={ev.id} className="hover:bg-slate-50/70">
                            <td className="py-3 px-4 font-mono font-bold text-slate-800">
                              {ev.operationalDate}
                            </td>
                            <td className="py-3 px-3 font-bold text-slate-900">
                              {ev.reason.label}
                            </td>
                            <td className="py-3 px-3 text-slate-600 font-semibold">
                              {ev.complexityTier?.name ?? "Unspecified"}
                            </td>
                            <td className="py-3 px-3 font-mono text-xs text-slate-500">
                              {formatTimeClock(ev.loggedAt)}
                            </td>
                            <td className="py-3 px-4 text-right">
                              {isDel ? (
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleDeleteCancellation(ev.id)}
                                    className="h-8 px-2.5 rounded-lg bg-rose-700 text-white text-xs font-bold"
                                  >
                                    Confirm
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteCancelId(null)}
                                    className="h-8 px-2.5 rounded-lg bg-slate-200 text-slate-700 text-xs font-bold"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteCancelId(ev.id)}
                                  className="h-9 px-3 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold inline-flex items-center gap-1.5"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  Delete
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>
        )}

        {/* TAB 4: Delete Database / Start Fresh */}
        {activeTab === "reset" && (
          <DatabaseResetCard
            onResetComplete={async (res) => {
              notify(
                res.mode === "FACTORY_RESET"
                  ? `Database factory reset complete (${res.deletedCases} cases and ${res.deletedCancellations} cancellations erased)`
                  : `Cleared ${res.deletedCases} cases and ${res.deletedCancellations} cancellations`
              );
              await loadData();
            }}
            onError={(msg) => notify(msg, "error")}
          />
        )}
      </main>

      {/* Create / Edit Case Modal */}
      {editorState.open && (
        <CaseEditorModal
          mode={editorState.mode}
          initialCase={editorState.target}
          rooms={rooms}
          tiers={tiers}
          physicians={physicians}
          delayReasons={delayReasons}
          defaultDate={getLocalTodayStr()}
          onClose={() =>
            setEditorState({ open: false, mode: "create", target: null })
          }
          onSaved={async (saved, mode) => {
            setEditorState({ open: false, mode: "create", target: null });
            notify(
              mode === "create"
                ? `Added retroactive case ${saved.caseCode}`
                : `Updated case ${saved.caseCode}`
            );
            await loadData();
          }}
        />
      )}
    </div>
  );
}
