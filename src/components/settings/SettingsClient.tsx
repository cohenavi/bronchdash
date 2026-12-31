"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  ClipboardList,
  Database,
  Download,
  FileText,
  Home,
  Lock,
  Monitor,
  Plus,
  RefreshCw,
  Save,
  Settings,
  ShieldCheck,
  Tablet,
} from "lucide-react";
import { AnesthesiaType, MetricGoals, normalizeAnesthesiaType } from "@/lib/defaults";
import { ConfigBackupCard } from "./ConfigBackupCard";
import { DatabaseBackupCard } from "./DatabaseBackupCard";
import { DatabaseResetCard } from "./DatabaseResetCard";
import { PinGate } from "./PinGate";

interface RoomItem {
  id: string;
  name: string;
  isActive: boolean;
  sortOrder: number;
}

interface TierItem {
  id: string;
  name: string;
  defaultBlockMinutes: number;
  defaultAnesthesiaType: AnesthesiaType;
  colorHex: string;
  isActive: boolean;
  sortOrder: number;
}

interface ReasonItem {
  id: string;
  label: string;
  isActive: boolean;
  sortOrder: number;
}

interface PhysicianItem {
  id: string;
  name: string;
  isActive: boolean;
  sortOrder: number;
}

interface DelayReasonItem {
  id: string;
  label: string;
  category: "BOTH" | "FCOTS" | "TURNOVER" | string;
  isActive: boolean;
  sortOrder: number;
}

interface SettingsPayload {
  authorized: boolean;
  pinEnabled: boolean;
  settings: {
    suiteName: string;
    operationalStartTime: string;
    operationalEndTime: string;
    operationalDays: number[];
    defaultFirstCaseTime: string;
    fcotsMilestone: "WHEELS_IN" | "SCOPE_IN";
    fcotsGraceMinutes: number;
    maxTurnoverMinutes: number;
    pinEnabled: boolean;
    metricGoals: MetricGoals;
  };
  rooms: RoomItem[];
  complexityTiers: TierItem[];
  cancellationReasons: ReasonItem[];
  physicians: PhysicianItem[];
  delayReasons: DelayReasonItem[];
}

const WEEKDAYS = [
  { id: 1, label: "Mon" },
  { id: 2, label: "Tue" },
  { id: 3, label: "Wed" },
  { id: 4, label: "Thu" },
  { id: 5, label: "Fri" },
  { id: 6, label: "Sat" },
  { id: 7, label: "Sun" },
];

const TIER_COLORS = [
  "#0284c7",
  "#0d9488",
  "#d97706",
  "#475569",
  "#059669",
  "#dc2626",
  "#2563eb",
  "#b45309",
];

const GOAL_ROWS: Array<{
  key: keyof MetricGoals;
  label: string;
  unit: string;
  direction: "higher" | "lower";
  step: number;
}> = [
  { key: "fcotsPercent", label: "First Case On-Time Starts (FCOTS)", unit: "%", direction: "higher", step: 1 },
  { key: "turnoverMinutes", label: "Room Turnover Median", unit: "min", direction: "lower", step: 1 },
  { key: "blockAdherencePercent", label: "Procedure Within Scheduled Block", unit: "%", direction: "higher", step: 1 },
  { key: "utilizationPercent", label: "Suite Utilization Rate", unit: "%", direction: "higher", step: 1 },
  { key: "cancellationRatePercent", label: "Same-Day Cancellation / No-Show", unit: "%", direction: "lower", step: 0.5 },
  { key: "pneumothoraxPercent", label: "Pneumothorax Rate", unit: "%", direction: "lower", step: 0.5 },
  { key: "bleedingPercent", label: "Significant Bleeding (Nashville 3–4)", unit: "%", direction: "lower", step: 0.5 },
  { key: "sedationPercent", label: "Sedation-Related Adverse Events", unit: "%", direction: "lower", step: 0.5 },
  { key: "escalationPercent", label: "Unplanned Escalation of Care", unit: "%", direction: "lower", step: 0.5 },
];

export function SettingsClient() {
  const [payload, setPayload] = useState<SettingsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  // Suite config draft state
  const [suiteName, setSuiteName] = useState("");
  const [opStart, setOpStart] = useState("07:30");
  const [opEnd, setOpEnd] = useState("16:30");
  const [opDays, setOpDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [firstCaseTime, setFirstCaseTime] = useState("08:30");
  const [fcotsMilestone, setFcotsMilestone] = useState<"WHEELS_IN" | "SCOPE_IN">("WHEELS_IN");
  const [fcotsGrace, setFcotsGrace] = useState(0);
  const [maxTurnover, setMaxTurnover] = useState(120);
  const [pinEnabledDraft, setPinEnabledDraft] = useState(true);
  const [newPinValue, setNewPinValue] = useState("");
  const [goals, setGoals] = useState<MetricGoals | null>(null);

  // New entity form states
  const [newRoomName, setNewRoomName] = useState("");
  const [newPhysicianName, setNewPhysicianName] = useState("");
  const [newTierName, setNewTierName] = useState("");
  const [newTierMinutes, setNewTierMinutes] = useState(45);
  const [newTierAnesthesia, setNewTierAnesthesia] = useState<AnesthesiaType>("MOD_SED");
  const [newTierColor, setNewTierColor] = useState("#059669");
  const [newReasonLabel, setNewReasonLabel] = useState("");
  const [newDelayLabel, setNewDelayLabel] = useState("");
  const [newDelayCategory, setNewDelayCategory] = useState<"BOTH" | "FCOTS" | "TURNOVER">("BOTH");

  // CSV export date range (optional — blank means all dates / default rolling 8 weeks)
  const [exportFrom, setExportFrom] = useState("");
  const [exportTo, setExportTo] = useState("");

  // Seed confirmation
  const [confirmSeed, setConfirmSeed] = useState(false);

  const notify = useCallback((text: string, kind: "ok" | "error" = "ok") => {
    setToast({ text, kind });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const loadSettings = useCallback(async () => {
    try {
      const res = await fetch("/api/settings", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to fetch settings");
      const json: SettingsPayload = await res.json();
      setPayload(json);
      setSuiteName(json.settings.suiteName);
      setOpStart(json.settings.operationalStartTime);
      setOpEnd(json.settings.operationalEndTime);
      setOpDays(json.settings.operationalDays);
      setFirstCaseTime(json.settings.defaultFirstCaseTime);
      setFcotsMilestone(json.settings.fcotsMilestone);
      setFcotsGrace(json.settings.fcotsGraceMinutes);
      setMaxTurnover(json.settings.maxTurnoverMinutes);
      setPinEnabledDraft(json.settings.pinEnabled);
      setGoals(json.settings.metricGoals);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const handleLock = async () => {
    await fetch("/api/settings/verify-pin", { method: "DELETE" });
    await loadSettings();
  };

  const handleSaveSuiteConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const body: Record<string, unknown> = {
        suiteName: suiteName.trim(),
        operationalStartTime: opStart,
        operationalEndTime: opEnd,
        operationalDays: opDays,
        defaultFirstCaseTime: firstCaseTime,
        fcotsMilestone,
        fcotsGraceMinutes: Number(fcotsGrace),
        maxTurnoverMinutes: Number(maxTurnover),
      };
      if (!pinEnabledDraft) {
        body.adminPin = null;
      } else if (newPinValue.trim().length > 0) {
        body.adminPin = newPinValue.trim();
      } else if (!payload?.pinEnabled && pinEnabledDraft) {
        body.adminPin = "1234";
      }

      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not save configuration");
      setNewPinValue("");
      notify("Suite & operational settings saved");
      await loadSettings();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Save failed", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveGoals = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!goals) return;
    setSaving(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ metricGoals: goals }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not save metric goals");
      notify("Metric goals & alert thresholds updated");
      await loadSettings();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Save failed", "error");
    } finally {
      setSaving(false);
    }
  };

  // Delay Reasons CRUD
  const handleAddDelayReason = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDelayLabel.trim()) return;
    setSaving(true);
    try {
      const res = await fetch("/api/delay-reasons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: newDelayLabel.trim(),
          category: newDelayCategory,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not add delay reason");
      setNewDelayLabel("");
      notify(`Added delay reason "${json.label}"`);
      await loadSettings();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Add failed", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateDelayReason = async (
    id: string,
    patch: Partial<DelayReasonItem>
  ) => {
    setSaving(true);
    try {
      const res = await fetch(`/api/delay-reasons/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (!res.ok) throw new Error("Could not update delay reason");
      notify("Delay reason updated");
      await loadSettings();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Update failed", "error");
    } finally {
      setSaving(false);
    }
  };

  // Rooms CRUD
  const handleAddRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoomName.trim()) return;
    setSaving(true);
    try {
      const res = await fetch("/api/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newRoomName.trim() }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to add room");
      setNewRoomName("");
      notify(`Added room "${json.name}"`);
      await loadSettings();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Error adding room", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateRoom = async (id: string, patch: Partial<RoomItem>) => {
    setSaving(true);
    try {
      const res = await fetch(`/api/rooms/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (!res.ok) throw new Error("Failed to update room");
      notify("Room updated");
      await loadSettings();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Update failed", "error");
    } finally {
      setSaving(false);
    }
  };

  // Physicians CRUD (alphabetical)
  const handleAddPhysician = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPhysicianName.trim()) return;
    setSaving(true);
    try {
      const res = await fetch("/api/physicians", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newPhysicianName.trim() }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to add physician");
      setNewPhysicianName("");
      notify(`Added physician "${json.name}"`);
      await loadSettings();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Error adding physician", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleUpdatePhysician = async (
    id: string,
    patch: Partial<PhysicianItem>
  ) => {
    setSaving(true);
    try {
      const res = await fetch(`/api/physicians/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (!res.ok) throw new Error("Failed to update physician");
      notify("Physician updated");
      await loadSettings();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Update failed", "error");
    } finally {
      setSaving(false);
    }
  };

  // Complexity Tiers CRUD
  const handleAddTier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTierName.trim()) return;
    setSaving(true);
    try {
      const res = await fetch("/api/complexity-tiers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newTierName.trim(),
          defaultBlockMinutes: Number(newTierMinutes),
          defaultAnesthesiaType: newTierAnesthesia,
          colorHex: newTierColor,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to add complexity tier");
      setNewTierName("");
      setNewTierMinutes(45);
      setNewTierAnesthesia("MOD_SED");
      notify(`Added complexity tier "${json.name}"`);
      await loadSettings();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Error adding tier", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateTier = async (id: string, patch: Partial<TierItem>) => {
    setSaving(true);
    try {
      const res = await fetch(`/api/complexity-tiers/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (!res.ok) throw new Error("Failed to update complexity tier");
      notify("Complexity tier updated");
      await loadSettings();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Update failed", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleSwapOrder = async (
    endpoint: "/api/rooms" | "/api/complexity-tiers" | "/api/cancellation-reasons",
    list: Array<{ id: string; sortOrder: number }>,
    idx: number,
    delta: -1 | 1
  ) => {
    const targetIdx = idx + delta;
    if (targetIdx < 0 || targetIdx >= list.length) return;
    const a = list[idx];
    const b = list[targetIdx];
    setSaving(true);
    try {
      await Promise.all([
        fetch(`${endpoint}/${a.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sortOrder: targetIdx }),
        }),
        fetch(`${endpoint}/${b.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sortOrder: idx }),
        }),
      ]);
      await loadSettings();
    } finally {
      setSaving(false);
    }
  };

  // Cancellation Reasons CRUD
  const handleAddReason = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newReasonLabel.trim()) return;
    setSaving(true);
    try {
      const res = await fetch("/api/cancellation-reasons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label: newReasonLabel.trim() }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to add reason");
      setNewReasonLabel("");
      notify(`Added cancellation reason "${json.label}"`);
      await loadSettings();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Error adding reason", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateReason = async (id: string, patch: Partial<ReasonItem>) => {
    setSaving(true);
    try {
      const res = await fetch(`/api/cancellation-reasons/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (!res.ok) throw new Error("Failed to update reason");
      notify("Cancellation reason updated");
      await loadSettings();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Update failed", "error");
    } finally {
      setSaving(false);
    }
  };

  // Demo Seed Reset
  const handleResetDemoSeed = async () => {
    setSaving(true);
    try {
      const res = await fetch("/api/admin/seed", { method: "POST" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Seed reset failed");
      setConfirmSeed(false);
      notify(
        `Reloaded 5-week demo dataset (${json.summary.cases} cases, ${json.summary.cancellations} cancellations)`
      );
      await loadSettings();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Reset failed", "error");
    } finally {
      setSaving(false);
    }
  };

  if (loading || !payload) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f3f6fa] text-slate-600 font-semibold">
        Loading Suite Settings...
      </div>
    );
  }

  if (!payload.authorized) {
    return (
      <PinGate
        suiteName={payload.settings.suiteName}
        onUnlocked={loadSettings}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#f3f6fa] text-slate-900 pb-16">
      {/* Header */}
      <header className="bg-slate-900 text-white px-6 py-4 sticky top-0 z-30 shadow-sm">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="w-10 h-10 rounded-xl bg-slate-800 hover:bg-slate-700 flex items-center justify-center text-slate-200"
              aria-label="Home"
            >
              <Home className="w-5 h-5" />
            </Link>
            <div>
              <div className="flex items-center gap-2">
                <Settings className="w-4 h-4 text-teal-400" />
                <h1 className="text-xl font-extrabold tracking-tight">
                  Suite Customization &amp; Admin Settings
                </h1>
              </div>
              <p className="text-xs text-slate-400">
                {payload.settings.suiteName} · Changes immediately propagate to Logger &amp; TV Report Card
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              id="link-header-case-manager"
              href="/settings/cases"
              className="px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-sm font-bold flex items-center gap-1.5 shadow-xs"
            >
              <ClipboardList className="w-4 h-4" />
              Case Logs &amp; Reset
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
            {payload.pinEnabled && (
              <button
                id="btn-lock-settings"
                type="button"
                onClick={handleLock}
                className="px-3.5 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-sm font-bold flex items-center gap-1.5"
              >
                <Lock className="w-4 h-4" />
                Lock
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Toast Notification */}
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

      <main className="max-w-6xl mx-auto px-6 py-8 space-y-8">
        {/* Case Log Corrections & Retroactive Entry Banner */}
        <section className="bg-white rounded-3xl border border-teal-200/90 p-5 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-teal-50 border border-teal-200 text-teal-700 flex items-center justify-center shrink-0">
              <ClipboardList className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                Case Log Corrections &amp; Forgotten Entries
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Modify timestamps, rooms, complexity tiers, or safety flags for past cases, add cases staff forgot to enter live, or manage cancellations.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Link
              id="link-open-executive-report"
              href="/settings/report"
              className="h-11 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm inline-flex items-center justify-center gap-2 shadow-xs"
            >
              <FileText className="w-4 h-4 text-teal-300" />
              <span>Executive PDF Report</span>
            </Link>
            <Link
              id="link-open-case-manager"
              href="/settings/cases"
              className="h-11 px-5 rounded-xl bg-teal-700 hover:bg-teal-600 text-white font-bold text-sm inline-flex items-center justify-center gap-2 shadow-xs"
            >
              <span>Open Case Log Manager</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </section>

        {/* 1. Suite & Operational Configuration */}
        <section className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs">
          <h2 className="text-lg font-extrabold text-slate-900 mb-1">
            Suite &amp; Operational Configuration
          </h2>
          <p className="text-xs text-slate-500 mb-5">
            Controls utilization denominators, FCOTS grading, turnover caps, and local PIN access.
          </p>

          <form onSubmit={handleSaveSuiteConfig} className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2">
                <label
                  htmlFor="input-suite-name"
                  className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5"
                >
                  Suite Display Name
                </label>
                <input
                  id="input-suite-name"
                  type="text"
                  maxLength={80}
                  value={suiteName}
                  onChange={(e) => setSuiteName(e.target.value)}
                  className="w-full h-11 rounded-xl border border-slate-300 px-3.5 text-sm font-semibold text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="input-default-fcots-time"
                  className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5"
                >
                  Default First-Case Start (HH:mm)
                </label>
                <input
                  id="input-default-fcots-time"
                  type="time"
                  value={firstCaseTime}
                  onChange={(e) => setFirstCaseTime(e.target.value)}
                  className="w-full h-11 rounded-xl border border-slate-300 px-3.5 text-sm font-mono font-bold text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-4">
              <div>
                <label
                  htmlFor="input-op-start"
                  className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5"
                >
                  Operational Open
                </label>
                <input
                  id="input-op-start"
                  type="time"
                  value={opStart}
                  onChange={(e) => setOpStart(e.target.value)}
                  className="w-full h-11 rounded-xl border border-slate-300 px-3 text-sm font-mono font-bold"
                />
              </div>
              <div>
                <label
                  htmlFor="input-op-end"
                  className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5"
                >
                  Operational Close
                </label>
                <input
                  id="input-op-end"
                  type="time"
                  value={opEnd}
                  onChange={(e) => setOpEnd(e.target.value)}
                  className="w-full h-11 rounded-xl border border-slate-300 px-3 text-sm font-mono font-bold"
                />
              </div>
              <div>
                <label
                  htmlFor="select-fcots-milestone"
                  className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5"
                >
                  FCOTS Milestone
                </label>
                <select
                  id="select-fcots-milestone"
                  value={fcotsMilestone}
                  onChange={(e) =>
                    setFcotsMilestone(e.target.value as "WHEELS_IN" | "SCOPE_IN")
                  }
                  className="w-full h-11 rounded-xl border border-slate-300 px-3 text-sm font-semibold bg-white"
                >
                  <option value="WHEELS_IN">Wheels In</option>
                  <option value="SCOPE_IN">Scope In</option>
                </select>
              </div>
              <div>
                <div className="relative group inline-block mb-1.5">
                  <label
                    htmlFor="input-fcots-grace"
                    aria-describedby="tooltip-fcots-grace"
                    className="block text-xs font-bold uppercase tracking-wider text-slate-600 cursor-help underline decoration-dotted decoration-slate-400 underline-offset-4 hover:text-slate-900 transition-colors"
                  >
                    FCOTS Grace (min)
                  </label>
                  <div
                    id="tooltip-fcots-grace"
                    role="tooltip"
                    className="pointer-events-none opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-opacity duration-150 absolute bottom-full left-0 mb-2 w-72 rounded-xl bg-slate-900 text-slate-100 text-xs font-normal normal-case tracking-normal leading-relaxed p-3 shadow-lg z-40 border border-slate-700"
                  >
                    Buffer minutes added after the scheduled First Case start time (or per-case override) before the case is marked <span className="font-semibold text-white">Late</span>. Set to <span className="font-semibold text-white">0</span> for strict on-time scoring.
                  </div>
                </div>
                <input
                  id="input-fcots-grace"
                  type="number"
                  min={0}
                  max={60}
                  value={fcotsGrace}
                  onChange={(e) => setFcotsGrace(Number(e.target.value))}
                  className="w-full h-11 rounded-xl border border-slate-300 px-3 text-sm font-mono font-bold"
                />
              </div>
              <div>
                <div className="relative group inline-block mb-1.5">
                  <label
                    htmlFor="input-max-turnover"
                    aria-describedby="tooltip-max-turnover"
                    className="block text-xs font-bold uppercase tracking-wider text-slate-600 cursor-help underline decoration-dotted decoration-slate-400 underline-offset-4 hover:text-slate-900 transition-colors"
                  >
                    Max Valid Turnover (min)
                  </label>
                  <div
                    id="tooltip-max-turnover"
                    role="tooltip"
                    className="pointer-events-none opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-opacity duration-150 absolute bottom-full right-0 mb-2 w-72 rounded-xl bg-slate-900 text-slate-100 text-xs font-normal normal-case tracking-normal leading-relaxed p-3 shadow-lg z-40 border border-slate-700"
                  >
                    Upper cutoff for same-room, same-day gaps (<span className="font-semibold text-white">Wheels Out → next Wheels In</span>). Longer gaps are treated as idle downtime instead of active turnover—excluded from turnover metrics, utilization, live turnover clocks, and delay prompts. Cross-day gaps are always excluded.
                  </div>
                </div>
                <input
                  id="input-max-turnover"
                  type="number"
                  min={15}
                  max={480}
                  value={maxTurnover}
                  onChange={(e) => setMaxTurnover(Number(e.target.value))}
                  className="w-full h-11 rounded-xl border border-slate-300 px-3 text-sm font-mono font-bold"
                />
              </div>
            </div>

            {/* Operational Days + Local PIN */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2 border-t border-slate-100">
              <div>
                <span className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-2">
                  Operational Days
                </span>
                <div className="flex flex-wrap gap-2">
                  {WEEKDAYS.map((d) => {
                    const active = opDays.includes(d.id);
                    return (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => {
                          if (active && opDays.length === 1) return;
                          setOpDays(
                            active
                              ? opDays.filter((x) => x !== d.id)
                              : [...opDays, d.id].sort((a, b) => a - b)
                          );
                        }}
                        className={`h-10 px-3.5 rounded-xl border font-bold text-xs transition-colors ${
                          active
                            ? "bg-slate-900 border-slate-900 text-white"
                            : "bg-white border-slate-300 text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        {d.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-end gap-4">
                <label className="inline-flex items-center gap-2.5 cursor-pointer select-none h-10">
                  <input
                    type="checkbox"
                    checked={pinEnabledDraft}
                    onChange={(e) => setPinEnabledDraft(e.target.checked)}
                    className="w-5 h-5 rounded accent-slate-900"
                  />
                  <span className="text-sm font-bold text-slate-800">
                    Require Local Admin PIN
                  </span>
                </label>

                {pinEnabledDraft && (
                  <div className="flex-1 min-w-[170px]">
                    <label
                      htmlFor="input-new-pin"
                      className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1"
                    >
                      Change PIN (4–8 digits)
                    </label>
                    <input
                      id="input-new-pin"
                      type="password"
                      inputMode="numeric"
                      placeholder="Leave blank to keep"
                      value={newPinValue}
                      onChange={(e) =>
                        setNewPinValue(e.target.value.replace(/\D/g, "").slice(0, 8))
                      }
                      className="w-full h-10 rounded-xl border border-slate-300 px-3 text-sm font-mono"
                    />
                  </div>
                )}
              </div>
            </div>

            <div className="flex justify-end">
              <button
                id="btn-save-suite-config"
                type="submit"
                disabled={saving}
                className="h-11 px-5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-bold text-sm flex items-center gap-2"
              >
                <Save className="w-4 h-4 text-teal-300" />
                Save Suite Configuration
              </button>
            </div>
          </form>
        </section>

        {/* 2. Metric Goals & Alert Thresholds */}
        {goals && (
          <section className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs">
            <h2 className="text-lg font-extrabold text-slate-900 mb-1">
              Metric Goals &amp; Alert Thresholds
            </h2>
            <p className="text-xs text-slate-500 mb-5">
              Define Green (Meeting Goal) and Amber (Warning) thresholds for every Report Card KPI. Values beyond Warning render Red (Needs Attention).
            </p>

            <form onSubmit={handleSaveGoals} className="space-y-4">
              <div className="overflow-x-auto">
                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-bold uppercase tracking-wider text-slate-500">
                      <th className="text-left py-2.5 pr-4">Metric</th>
                      <th className="text-left py-2.5 px-3">Direction</th>
                      <th className="text-left py-2.5 px-3 text-emerald-700">
                        Green Target
                      </th>
                      <th className="text-left py-2.5 px-3 text-amber-700">
                        Amber Warning
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {GOAL_ROWS.map((row) => (
                      <tr key={row.key} className="hover:bg-slate-50/70">
                        <td className="py-2.5 pr-4 font-bold text-slate-900">
                          {row.label}
                        </td>
                        <td className="py-2.5 px-3 text-xs font-semibold text-slate-500">
                          {row.direction === "higher" ? "≥ Target" : "≤ Target"}
                        </td>
                        <td className="py-2 px-3">
                          <div className="flex items-center gap-1.5">
                            <input
                              id={`goal-target-${row.key}`}
                              type="number"
                              step={row.step}
                              min={0}
                              max={500}
                              value={goals[row.key].target}
                              onChange={(e) =>
                                setGoals({
                                  ...goals,
                                  [row.key]: {
                                    ...goals[row.key],
                                    target: Number(e.target.value),
                                  },
                                })
                              }
                              className="w-24 h-10 rounded-lg border border-emerald-300 bg-emerald-50/40 px-2.5 font-mono font-bold text-slate-900"
                            />
                            <span className="text-xs font-semibold text-slate-500">
                              {row.unit}
                            </span>
                          </div>
                        </td>
                        <td className="py-2 px-3">
                          <div className="flex items-center gap-1.5">
                            <input
                              id={`goal-warning-${row.key}`}
                              type="number"
                              step={row.step}
                              min={0}
                              max={500}
                              value={goals[row.key].warning}
                              onChange={(e) =>
                                setGoals({
                                  ...goals,
                                  [row.key]: {
                                    ...goals[row.key],
                                    warning: Number(e.target.value),
                                  },
                                })
                              }
                              className="w-24 h-10 rounded-lg border border-amber-300 bg-amber-50/40 px-2.5 font-mono font-bold text-slate-900"
                            />
                            <span className="text-xs font-semibold text-slate-500">
                              {row.unit}
                            </span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  id="btn-save-metric-goals"
                  type="submit"
                  disabled={saving}
                  className="h-11 px-5 rounded-xl bg-teal-700 hover:bg-teal-600 disabled:opacity-50 text-white font-bold text-sm flex items-center gap-2"
                >
                  <Save className="w-4 h-4" />
                  Save Metric Goals
                </button>
              </div>
            </form>
          </section>
        )}

        {/* 3. Procedure Rooms Manager */}
        <section className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs space-y-4">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900">
              Procedure Rooms
            </h2>
            <p className="text-xs text-slate-500">
              Add, rename, reorder, or activate/deactivate procedure rooms shown on the Live Logger.
            </p>
          </div>

          <div className="space-y-2">
            {payload.rooms.map((room, idx) => (
              <div
                key={room.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 px-4 py-2.5 bg-slate-50/60"
              >
                <div className="flex items-center gap-3 flex-1 min-w-[200px]">
                  <div className="flex gap-1">
                    <button
                      type="button"
                      disabled={idx === 0 || saving}
                      onClick={() =>
                        handleSwapOrder("/api/rooms", payload.rooms, idx, -1)
                      }
                      className="w-8 h-8 rounded-lg border border-slate-200 bg-white flex items-center justify-center disabled:opacity-30"
                      aria-label={`Move ${room.name} up`}
                    >
                      <ArrowUp className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === payload.rooms.length - 1 || saving}
                      onClick={() =>
                        handleSwapOrder("/api/rooms", payload.rooms, idx, 1)
                      }
                      className="w-8 h-8 rounded-lg border border-slate-200 bg-white flex items-center justify-center disabled:opacity-30"
                      aria-label={`Move ${room.name} down`}
                    >
                      <ArrowDown className="w-4 h-4" />
                    </button>
                  </div>
                  <input
                    type="text"
                    defaultValue={room.name}
                    onBlur={(e) => {
                      const val = e.target.value.trim();
                      if (val && val !== room.name) {
                        handleUpdateRoom(room.id, { name: val });
                      }
                    }}
                    className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-sm font-bold text-slate-900 w-56"
                  />
                </div>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() =>
                    handleUpdateRoom(room.id, { isActive: !room.isActive })
                  }
                  className={`h-9 px-3.5 rounded-lg text-xs font-bold border ${
                    room.isActive
                      ? "bg-emerald-50 border-emerald-300 text-emerald-900"
                      : "bg-slate-200 border-slate-300 text-slate-600"
                  }`}
                >
                  {room.isActive ? "Active" : "Inactive"}
                </button>
              </div>
            ))}
          </div>

          <form onSubmit={handleAddRoom} className="flex flex-wrap gap-2.5 pt-2">
            <input
              id="input-new-room-name"
              type="text"
              placeholder="New room name (e.g. Bronch 4)"
              value={newRoomName}
              onChange={(e) => setNewRoomName(e.target.value)}
              className="flex-1 min-w-[220px] h-11 rounded-xl border border-slate-300 px-3.5 text-sm font-semibold"
            />
            <button
              id="btn-add-room"
              type="submit"
              disabled={saving || !newRoomName.trim()}
              className="h-11 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-bold text-sm flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              Add Room
            </button>
          </form>
        </section>

        {/* 3b. Attending Physicians (CRUD — Alphabetical, Excluded from TV Dashboard) */}
        <section
          id="settings-physicians-section"
          className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">
                Attending Physicians (Room Monitoring)
              </h2>
              <p className="text-xs text-slate-500">
                Alphabetical roster shown on the Live Logger and Admin Physician Monitoring tab — not displayed on the TV Report Card.
              </p>
            </div>
            <Link
              href="/settings/cases"
              className="text-xs font-bold text-sky-700 hover:text-sky-900 underline"
            >
              View Physician Monitoring →
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {payload.physicians.map((phy) => (
              <div
                key={phy.id}
                className="flex items-center justify-between gap-2.5 rounded-xl border border-slate-200 px-3.5 py-2 bg-slate-50/60"
              >
                <input
                  type="text"
                  defaultValue={phy.name}
                  onBlur={(e) => {
                    const val = e.target.value.trim();
                    if (val && val !== phy.name) {
                      handleUpdatePhysician(phy.id, { name: val });
                    }
                  }}
                  className="h-9 flex-1 min-w-[140px] rounded-lg border border-slate-300 bg-white px-3 text-sm font-bold text-slate-900"
                />
                <button
                  type="button"
                  disabled={saving}
                  onClick={() =>
                    handleUpdatePhysician(phy.id, { isActive: !phy.isActive })
                  }
                  className={`h-9 px-3 rounded-lg text-xs font-bold border shrink-0 ${
                    phy.isActive
                      ? "bg-emerald-50 border-emerald-300 text-emerald-900"
                      : "bg-slate-200 border-slate-300 text-slate-600"
                  }`}
                >
                  {phy.isActive ? "Active" : "Archived"}
                </button>
              </div>
            ))}
          </div>

          <form
            onSubmit={handleAddPhysician}
            className="flex flex-wrap gap-2.5 pt-2"
          >
            <input
              id="input-new-physician-name"
              type="text"
              placeholder="Add physician last name (auto-sorted alphabetically)"
              value={newPhysicianName}
              onChange={(e) => setNewPhysicianName(e.target.value)}
              className="flex-1 min-w-[240px] h-11 rounded-xl border border-slate-300 px-3.5 text-sm font-semibold"
            />
            <button
              id="btn-add-physician"
              type="submit"
              disabled={saving || !newPhysicianName.trim()}
              className="h-11 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-bold text-sm flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              Add Physician
            </button>
          </form>
        </section>

        {/* 4. Procedure Complexity Tiers (CRUD) */}
        <section className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs space-y-4">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900">
              Procedure Complexity Tiers
            </h2>
            <p className="text-xs text-slate-500">
              Configure 1-tap complexity tiers, default scheduled block times, default sedation type (Mod Sed, GA, or Local), and badge colors.
            </p>
          </div>

          <div className="space-y-2">
            {payload.complexityTiers.map((tier, idx) => (
              <div
                key={tier.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 px-4 py-2.5 bg-slate-50/60"
              >
                <div className="flex flex-wrap items-center gap-3 flex-1">
                  <div className="flex gap-1">
                    <button
                      type="button"
                      disabled={idx === 0 || saving}
                      onClick={() =>
                        handleSwapOrder(
                          "/api/complexity-tiers",
                          payload.complexityTiers,
                          idx,
                          -1
                        )
                      }
                      className="w-8 h-8 rounded-lg border border-slate-200 bg-white flex items-center justify-center disabled:opacity-30"
                      aria-label={`Move ${tier.name} up`}
                    >
                      <ArrowUp className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === payload.complexityTiers.length - 1 || saving}
                      onClick={() =>
                        handleSwapOrder(
                          "/api/complexity-tiers",
                          payload.complexityTiers,
                          idx,
                          1
                        )
                      }
                      className="w-8 h-8 rounded-lg border border-slate-200 bg-white flex items-center justify-center disabled:opacity-30"
                      aria-label={`Move ${tier.name} down`}
                    >
                      <ArrowDown className="w-4 h-4" />
                    </button>
                  </div>

                  <input
                    type="color"
                    defaultValue={tier.colorHex}
                    onBlur={(e) => {
                      if (e.target.value !== tier.colorHex) {
                        handleUpdateTier(tier.id, { colorHex: e.target.value });
                      }
                    }}
                    className="w-9 h-9 rounded-lg border border-slate-300 cursor-pointer bg-white p-0.5"
                    aria-label={`${tier.name} badge color`}
                  />

                  <input
                    type="text"
                    defaultValue={tier.name}
                    onBlur={(e) => {
                      const val = e.target.value.trim();
                      if (val && val !== tier.name) {
                        handleUpdateTier(tier.id, { name: val });
                      }
                    }}
                    className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-sm font-bold text-slate-900 w-44"
                  />

                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={5}
                      max={360}
                      defaultValue={tier.defaultBlockMinutes}
                      onBlur={(e) => {
                        const mins = Number(e.target.value);
                        if (mins >= 5 && mins !== tier.defaultBlockMinutes) {
                          handleUpdateTier(tier.id, { defaultBlockMinutes: mins });
                        }
                      }}
                      className="h-9 w-20 rounded-lg border border-slate-300 bg-white px-2.5 text-sm font-mono font-bold text-slate-900"
                    />
                    <span className="text-xs font-semibold text-slate-500">min</span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <label
                      htmlFor={`tier-anesthesia-${tier.id}`}
                      className="text-xs font-semibold text-slate-500"
                    >
                      Default:
                    </label>
                    <select
                      id={`tier-anesthesia-${tier.id}`}
                      value={normalizeAnesthesiaType(tier.defaultAnesthesiaType)}
                      disabled={saving}
                      onChange={(e) =>
                        handleUpdateTier(tier.id, {
                          defaultAnesthesiaType: e.target.value as AnesthesiaType,
                        })
                      }
                      aria-label={`${tier.name} default sedation type`}
                      className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-bold text-slate-900"
                    >
                      <option value="MOD_SED">Mod Sed</option>
                      <option value="GA">GA</option>
                      <option value="LOCAL">Local</option>
                    </select>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={saving}
                  onClick={() =>
                    handleUpdateTier(tier.id, { isActive: !tier.isActive })
                  }
                  className={`h-9 px-3.5 rounded-lg text-xs font-bold border ${
                    tier.isActive
                      ? "bg-emerald-50 border-emerald-300 text-emerald-900"
                      : "bg-slate-200 border-slate-300 text-slate-600"
                  }`}
                >
                  {tier.isActive ? "Active" : "Archived"}
                </button>
              </div>
            ))}
          </div>

          <form
            onSubmit={handleAddTier}
            className="flex flex-wrap items-center gap-2.5 pt-2"
          >
            <input
              id="input-new-tier-name"
              type="text"
              placeholder="New tier (e.g. Rigid Bronch)"
              value={newTierName}
              onChange={(e) => setNewTierName(e.target.value)}
              className="flex-1 min-w-[200px] h-11 rounded-xl border border-slate-300 px-3.5 text-sm font-semibold"
            />
            <div className="flex items-center gap-1.5">
              <input
                id="input-new-tier-minutes"
                type="number"
                min={5}
                max={360}
                value={newTierMinutes}
                onChange={(e) => setNewTierMinutes(Number(e.target.value))}
                className="w-24 h-11 rounded-xl border border-slate-300 px-3 text-sm font-mono font-bold"
              />
              <span className="text-xs font-semibold text-slate-500">min</span>
            </div>
            <select
              id="select-new-tier-anesthesia"
              value={newTierAnesthesia}
              onChange={(e) =>
                setNewTierAnesthesia(e.target.value as AnesthesiaType)
              }
              aria-label="New tier default sedation type"
              className="h-11 rounded-xl border border-slate-300 bg-white px-3 text-sm font-bold text-slate-900"
            >
              <option value="MOD_SED">Mod Sed</option>
              <option value="GA">GA</option>
              <option value="LOCAL">Local</option>
            </select>
            <div className="flex items-center gap-1.5">
              {TIER_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setNewTierColor(hex)}
                  style={{ backgroundColor: hex }}
                  className={`w-7 h-7 rounded-full border-2 ${
                    newTierColor === hex
                      ? "border-slate-950 scale-110"
                      : "border-white shadow-xs"
                  }`}
                  aria-label={`Select color ${hex}`}
                />
              ))}
            </div>
            <button
              id="btn-add-tier"
              type="submit"
              disabled={saving || !newTierName.trim()}
              className="h-11 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-bold text-sm flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              Add Tier
            </button>
          </form>
        </section>

        {/* 5. Same-Day Cancellation / No-Show Reasons (CRUD) */}
        <section className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs space-y-4">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900">
              Same-Day Cancellation / No-Show Reasons
            </h2>
            <p className="text-xs text-slate-500">
              Customize the 1-tap root cause buttons displayed in the Live Logger cancellation modal.
            </p>
          </div>

          <div className="space-y-2">
            {payload.cancellationReasons.map((reason, idx) => (
              <div
                key={reason.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 px-4 py-2.5 bg-slate-50/60"
              >
                <div className="flex items-center gap-3 flex-1 min-w-[220px]">
                  <div className="flex gap-1">
                    <button
                      type="button"
                      disabled={idx === 0 || saving}
                      onClick={() =>
                        handleSwapOrder(
                          "/api/cancellation-reasons",
                          payload.cancellationReasons,
                          idx,
                          -1
                        )
                      }
                      className="w-8 h-8 rounded-lg border border-slate-200 bg-white flex items-center justify-center disabled:opacity-30"
                      aria-label={`Move ${reason.label} up`}
                    >
                      <ArrowUp className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={
                        idx === payload.cancellationReasons.length - 1 || saving
                      }
                      onClick={() =>
                        handleSwapOrder(
                          "/api/cancellation-reasons",
                          payload.cancellationReasons,
                          idx,
                          1
                        )
                      }
                      className="w-8 h-8 rounded-lg border border-slate-200 bg-white flex items-center justify-center disabled:opacity-30"
                      aria-label={`Move ${reason.label} down`}
                    >
                      <ArrowDown className="w-4 h-4" />
                    </button>
                  </div>
                  <input
                    type="text"
                    defaultValue={reason.label}
                    onBlur={(e) => {
                      const val = e.target.value.trim();
                      if (val && val !== reason.label) {
                        handleUpdateReason(reason.id, { label: val });
                      }
                    }}
                    className="h-9 flex-1 max-w-md rounded-lg border border-slate-300 bg-white px-3 text-sm font-bold text-slate-900"
                  />
                </div>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() =>
                    handleUpdateReason(reason.id, { isActive: !reason.isActive })
                  }
                  className={`h-9 px-3.5 rounded-lg text-xs font-bold border ${
                    reason.isActive
                      ? "bg-emerald-50 border-emerald-300 text-emerald-900"
                      : "bg-slate-200 border-slate-300 text-slate-600"
                  }`}
                >
                  {reason.isActive ? "Active" : "Archived"}
                </button>
              </div>
            ))}
          </div>

          <form onSubmit={handleAddReason} className="flex flex-wrap gap-2.5 pt-2">
            <input
              id="input-new-reason-label"
              type="text"
              placeholder="New root cause (e.g. Transportation Delay)"
              value={newReasonLabel}
              onChange={(e) => setNewReasonLabel(e.target.value)}
              className="flex-1 min-w-[240px] h-11 rounded-xl border border-slate-300 px-3.5 text-sm font-semibold"
            />
            <button
              id="btn-add-reason"
              type="submit"
              disabled={saving || !newReasonLabel.trim()}
              className="h-11 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-bold text-sm flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              Add Reason
            </button>
          </form>
        </section>

        {/* 5b. Start & Turnover Delay Reasons CRUD */}
        <section
          id="settings-delay-reasons-section"
          className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs space-y-4"
        >
          <div>
            <h2 className="text-lg font-extrabold text-slate-900">
              Start &amp; Turnover Delay Reasons
            </h2>
            <p className="text-xs text-slate-500">
              1-tap delay tags surfaced on the Live Logger when FCOTS is late or room turnover exceeds goal, powering the Top Delay Drivers widget and Executive Report.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {payload.delayReasons.map((dr) => (
              <div
                key={dr.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 px-3.5 py-2 bg-slate-50/60"
              >
                <input
                  type="text"
                  defaultValue={dr.label}
                  onBlur={(e) => {
                    const val = e.target.value.trim();
                    if (val && val !== dr.label) {
                      handleUpdateDelayReason(dr.id, { label: val });
                    }
                  }}
                  className="h-9 flex-1 min-w-[140px] rounded-lg border border-slate-300 bg-white px-3 text-sm font-bold text-slate-900"
                />
                <select
                  value={dr.category}
                  onChange={(e) =>
                    handleUpdateDelayReason(dr.id, { category: e.target.value })
                  }
                  className="h-9 rounded-lg border border-slate-300 bg-white px-2 text-xs font-bold text-slate-700"
                >
                  <option value="BOTH">Both</option>
                  <option value="FCOTS">FCOTS</option>
                  <option value="TURNOVER">Turnover</option>
                </select>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() =>
                    handleUpdateDelayReason(dr.id, { isActive: !dr.isActive })
                  }
                  className={`h-9 px-3 rounded-lg text-xs font-bold border ${
                    dr.isActive
                      ? "bg-emerald-50 border-emerald-300 text-emerald-900"
                      : "bg-slate-200 border-slate-300 text-slate-600"
                  }`}
                >
                  {dr.isActive ? "Active" : "Inactive"}
                </button>
              </div>
            ))}
          </div>

          <form onSubmit={handleAddDelayReason} className="flex flex-wrap gap-2.5 pt-2">
            <input
              id="input-new-delay-label"
              type="text"
              placeholder="New delay reason (e.g. Pacemaker Check)"
              value={newDelayLabel}
              onChange={(e) => setNewDelayLabel(e.target.value)}
              className="flex-1 min-w-[220px] h-11 rounded-xl border border-slate-300 px-3.5 text-sm font-semibold"
            />
            <select
              value={newDelayCategory}
              onChange={(e) =>
                setNewDelayCategory(e.target.value as "BOTH" | "FCOTS" | "TURNOVER")
              }
              className="h-11 rounded-xl border border-slate-300 bg-white px-3 text-sm font-bold text-slate-800"
            >
              <option value="BOTH">FCOTS &amp; Turnover</option>
              <option value="FCOTS">FCOTS Only</option>
              <option value="TURNOVER">Turnover Only</option>
            </select>
            <button
              id="btn-add-delay-reason"
              type="submit"
              disabled={saving || !newDelayLabel.trim()}
              className="h-11 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-bold text-sm flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              Add Delay Reason
            </button>
          </form>
        </section>

        {/* 6. De-Identified CSV Exports & Demo Seed Utility */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs space-y-4">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-5 h-5 text-emerald-700" />
              <h2 className="text-lg font-extrabold text-slate-900">
                De-Identified CSV Exports
              </h2>
            </div>
            <p className="text-xs text-slate-500">
              Download strictly zero-PHI tables for pulmonary quality committee review. Leave dates blank to export all records (or rolling 8 weeks for Weekly KPI Summary).
            </p>
            {(() => {
              const todayLocal = (() => {
                const d = new Date();
                return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
              })();
              const shiftDays = (days: number) => {
                const d = new Date();
                d.setDate(d.getDate() + days);
                return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
              };
              const invalidRange = Boolean(exportFrom && exportTo && exportFrom > exportTo);
              const buildExportUrl = (type: "cases" | "cancellations" | "weekly") => {
                const params = new URLSearchParams({ type });
                if (exportFrom) params.set("from", exportFrom);
                if (exportTo) params.set("to", exportTo);
                return `/api/export/csv?${params.toString()}`;
              };
              const rangeActive = Boolean(exportFrom || exportTo);
              const rangeLabel = rangeActive
                ? `${exportFrom || "Start"} → ${exportTo || "Today"}`
                : null;

              return (
                <>
                  <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                        Date Range (Optional)
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          id="btn-export-preset-all"
                          type="button"
                          onClick={() => {
                            setExportFrom("");
                            setExportTo("");
                          }}
                          className={`px-2 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                            !rangeActive
                              ? "bg-slate-900 border-slate-900 text-white"
                              : "bg-white border-slate-200 text-slate-600 hover:bg-slate-100"
                          }`}
                        >
                          All
                        </button>
                        <button
                          id="btn-export-preset-7d"
                          type="button"
                          onClick={() => {
                            setExportFrom(shiftDays(-6));
                            setExportTo(todayLocal);
                          }}
                          className="px-2 py-1 rounded-lg text-[11px] font-bold border bg-white border-slate-200 text-slate-600 hover:bg-slate-100"
                        >
                          Last 7d
                        </button>
                        <button
                          id="btn-export-preset-30d"
                          type="button"
                          onClick={() => {
                            setExportFrom(shiftDays(-29));
                            setExportTo(todayLocal);
                          }}
                          className="px-2 py-1 rounded-lg text-[11px] font-bold border bg-white border-slate-200 text-slate-600 hover:bg-slate-100"
                        >
                          Last 30d
                        </button>
                        <button
                          id="btn-export-preset-ytd"
                          type="button"
                          onClick={() => {
                            setExportFrom(`${todayLocal.slice(0, 4)}-01-01`);
                            setExportTo(todayLocal);
                          }}
                          className="px-2 py-1 rounded-lg text-[11px] font-bold border bg-white border-slate-200 text-slate-600 hover:bg-slate-100"
                        >
                          YTD
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label
                          htmlFor="input-export-from"
                          className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1"
                        >
                          From
                        </label>
                        <input
                          id="input-export-from"
                          type="date"
                          value={exportFrom}
                          onChange={(e) => setExportFrom(e.target.value)}
                          className="w-full h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-mono font-bold text-slate-900"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="input-export-to"
                          className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1"
                        >
                          To
                        </label>
                        <input
                          id="input-export-to"
                          type="date"
                          value={exportTo}
                          onChange={(e) => setExportTo(e.target.value)}
                          className="w-full h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-mono font-bold text-slate-900"
                        />
                      </div>
                    </div>
                    {invalidRange && (
                      <p className="text-xs font-bold text-rose-600">
                        Start date must be on or before end date.
                      </p>
                    )}
                  </div>

                  <div className="flex flex-col gap-2.5">
                    <a
                      id="export-csv-cases"
                      href={invalidRange ? undefined : buildExportUrl("cases")}
                      aria-disabled={invalidRange}
                      onClick={(e) => {
                        if (invalidRange) e.preventDefault();
                      }}
                      className={`h-11 px-4 rounded-xl border border-slate-300 font-bold text-sm text-slate-800 flex items-center justify-between ${
                        invalidRange ? "opacity-45 cursor-not-allowed" : "hover:bg-slate-50"
                      }`}
                    >
                      <span>
                        Case Logs CSV{rangeLabel ? ` (${rangeLabel})` : " (All Dates)"}
                      </span>
                      <Download className="w-4 h-4 text-slate-600 shrink-0" />
                    </a>
                    <a
                      id="export-csv-cancellations"
                      href={invalidRange ? undefined : buildExportUrl("cancellations")}
                      aria-disabled={invalidRange}
                      onClick={(e) => {
                        if (invalidRange) e.preventDefault();
                      }}
                      className={`h-11 px-4 rounded-xl border border-slate-300 font-bold text-sm text-slate-800 flex items-center justify-between ${
                        invalidRange ? "opacity-45 cursor-not-allowed" : "hover:bg-slate-50"
                      }`}
                    >
                      <span>
                        Same-Day Cancellations CSV{rangeLabel ? ` (${rangeLabel})` : ""}
                      </span>
                      <Download className="w-4 h-4 text-slate-600 shrink-0" />
                    </a>
                    <a
                      id="export-csv-weekly"
                      href={invalidRange ? undefined : buildExportUrl("weekly")}
                      aria-disabled={invalidRange}
                      onClick={(e) => {
                        if (invalidRange) e.preventDefault();
                      }}
                      className={`h-11 px-4 rounded-xl border border-slate-300 font-bold text-sm text-slate-800 flex items-center justify-between ${
                        invalidRange ? "opacity-45 cursor-not-allowed" : "hover:bg-slate-50"
                      }`}
                    >
                      <span>
                        Weekly KPI Summary CSV ({rangeLabel ?? "Rolling 8 Weeks"})
                      </span>
                      <Download className="w-4 h-4 text-slate-600 shrink-0" />
                    </a>
                  </div>
                </>
              );
            })()}
          </div>

          <div className="bg-white rounded-3xl border border-amber-200 p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Database className="w-5 h-5 text-amber-700" />
                <h2 className="text-lg font-extrabold text-slate-900">
                  Demo / Test Data Utility
                </h2>
              </div>
              <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-md bg-amber-100 text-amber-900">
                Demo Only
              </span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Resets the local SQLite database and loads a realistic 5-week
              de-identified sample dataset covering all 7 KPI categories,
              complications, and cancellations.
            </p>
            {!confirmSeed ? (
              <button
                id="btn-demo-seed-init"
                type="button"
                disabled={saving}
                onClick={() => setConfirmSeed(true)}
                className="h-11 px-4 rounded-xl bg-amber-50 hover:bg-amber-100 border-2 border-amber-400 text-amber-950 font-bold text-sm flex items-center gap-2"
              >
                <RefreshCw className="w-4 h-4" />
                Reset &amp; Load 5-Week Demo Data
              </button>
            ) : (
              <div className="rounded-xl bg-amber-50 border border-amber-300 p-4 space-y-3">
                <p className="text-xs font-bold text-amber-950">
                  This will replace all current local case logs and custom settings with fresh 5-week demo data. Continue?
                </p>
                <div className="flex items-center gap-2.5">
                  <button
                    id="btn-demo-seed-confirm"
                    type="button"
                    disabled={saving}
                    onClick={handleResetDemoSeed}
                    className="h-10 px-4 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs"
                  >
                    Yes, Reset &amp; Seed
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmSeed(false)}
                    className="h-10 px-4 rounded-lg bg-white border border-slate-300 text-slate-700 font-bold text-xs"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* 6b. Suite Configuration Save/Load & One-Click SQLite Backup/Restore */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <ConfigBackupCard
            onLoaded={async (summary) => {
              notify(
                `Suite configuration loaded (${summary.rooms} rooms, ${summary.physicians} physicians, ${summary.complexityTiers} tiers)`
              );
              await loadSettings();
            }}
            onError={(msg) => notify(msg, "error")}
          />
          <DatabaseBackupCard
            onRestored={async (info) => {
              notify(
                `Database restored successfully (${info.cases} cases, ${info.rooms} rooms, ${info.physicians} physicians)`
              );
              await loadSettings();
            }}
            onError={(msg) => notify(msg, "error")}
          />
        </section>

        {/* 7. Delete Database & Start Fresh */}
        <section>
          <DatabaseResetCard
            onResetComplete={async (res) => {
              notify(
                res.mode === "FACTORY_RESET"
                  ? `Database factory reset complete (${res.deletedCases} cases and ${res.deletedCancellations} cancellations erased)`
                  : `Cleared ${res.deletedCases} cases and ${res.deletedCancellations} cancellations`
              );
              await loadSettings();
            }}
            onError={(msg) => notify(msg, "error")}
          />
        </section>
      </main>
    </div>
  );
}
