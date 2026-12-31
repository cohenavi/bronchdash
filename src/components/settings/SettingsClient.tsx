"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Database,
  Download,
  FileSpreadsheet,
  FileText,
  Home,
  KeyRound,
  Lock,
  Monitor,
  Plus,
  RefreshCw,
  Save,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Stethoscope,
  Tablet,
  Tags,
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

type SettingsTab = "operations" | "clinical" | "reasons" | "reports" | "system";

const VALID_TABS: SettingsTab[] = [
  "operations",
  "clinical",
  "reasons",
  "reports",
  "system",
];

export function SettingsClient() {
  const [activeTab, setActiveTab] = useState<SettingsTab>("operations");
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

  // New entity form states & collapsible add drawers
  const [showAddRoom, setShowAddRoom] = useState(false);
  const [showAddPhysician, setShowAddPhysician] = useState(false);
  const [showAddTier, setShowAddTier] = useState(false);
  const [showAddReason, setShowAddReason] = useState(false);
  const [showAddDelay, setShowAddDelay] = useState(false);
  const [showDangerZone, setShowDangerZone] = useState(false);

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

  // Sync active tab with ?tab=... query parameter
  useEffect(() => {
    if (typeof window === "undefined") return;
    const param = new URLSearchParams(window.location.search).get("tab") as SettingsTab | null;
    if (param && VALID_TABS.includes(param)) {
      setActiveTab(param);
    }
  }, []);

  const handleSelectTab = (tab: SettingsTab) => {
    setActiveTab(tab);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("tab", tab);
      window.history.replaceState({}, "", url.toString());
    }
  };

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

      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not save configuration");
      notify("Suite & operational settings saved");
      await loadSettings();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Save failed", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSecurity = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const body: Record<string, unknown> = {};
      if (!pinEnabledDraft) {
        body.adminPin = null;
      } else if (newPinValue.trim().length > 0) {
        body.adminPin = newPinValue.trim();
      } else if (!payload?.pinEnabled && pinEnabledDraft) {
        body.adminPin = "1234";
      } else {
        notify("No security changes to save");
        setSaving(false);
        return;
      }

      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not update PIN settings");
      setNewPinValue("");
      notify("Admin security & PIN settings updated");
      await loadSettings();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Security update failed", "error");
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

  const activeRoomCount = payload.rooms.filter((r) => r.isActive).length;
  const activePhysicianCount = payload.physicians.filter((p) => p.isActive).length;
  const activeTierCount = payload.complexityTiers.filter((t) => t.isActive).length;
  const activeReasonCount =
    payload.cancellationReasons.filter((r) => r.isActive).length +
    payload.delayReasons.filter((d) => d.isActive).length;

  const navItems: Array<{
    id: SettingsTab;
    label: string;
    subtitle: string;
    badge?: string;
    icon: typeof Sliders;
  }> = [
    {
      id: "operations",
      label: "Operations & Goals",
      subtitle: "Hours, FCOTS & KPI targets",
      icon: Sliders,
    },
    {
      id: "clinical",
      label: "Clinical Setup",
      subtitle: "Rooms, physicians & tiers",
      badge: `${activeRoomCount}/${activePhysicianCount}/${activeTierCount}`,
      icon: Stethoscope,
    },
    {
      id: "reasons",
      label: "Reasons & Tags",
      subtitle: "Cancellations & delays",
      badge: String(activeReasonCount),
      icon: Tags,
    },
    {
      id: "reports",
      label: "Reports & Exports",
      subtitle: "PDF report, logs & CSVs",
      icon: FileSpreadsheet,
    },
    {
      id: "system",
      label: "System & Security",
      subtitle: "PIN, backups & reset",
      icon: KeyRound,
    },
  ];

  return (
    <div className="min-h-screen bg-[#f3f6fa] text-slate-900 pb-16">
      {/* Compact Sticky Header */}
      <header className="bg-slate-900 text-white px-4 lg:px-6 py-3.5 sticky top-0 z-30 shadow-sm">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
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
                <h1 className="text-lg font-extrabold tracking-tight">
                  Admin Settings
                </h1>
              </div>
              <p className="text-xs text-slate-400">
                {payload.settings.suiteName}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              id="link-header-case-manager"
              href="/settings/cases"
              className="px-3 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs"
            >
              <ClipboardList className="w-4 h-4" />
              Case Logs
            </Link>
            <Link
              href="/settings/report"
              className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 flex items-center gap-1.5"
            >
              <FileText className="w-4 h-4 text-teal-300" />
              PDF Report
            </Link>
            <Link
              href="/logger"
              className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 flex items-center gap-1.5"
            >
              <Tablet className="w-4 h-4 text-teal-300" />
              Logger
            </Link>
            <Link
              href="/report-card"
              className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 flex items-center gap-1.5"
            >
              <Monitor className="w-4 h-4 text-sky-300" />
              Report Card
            </Link>
            {payload.pinEnabled && (
              <button
                id="btn-lock-settings"
                type="button"
                onClick={handleLock}
                className="px-3 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-xs font-bold flex items-center gap-1.5"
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

      {/* Mobile / Tablet Horizontal Tab Bar */}
      <div className="lg:hidden bg-white border-b border-slate-200 px-4 py-2.5 overflow-x-auto">
        <div className="flex items-center gap-2 min-w-max">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectTab(item.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors border ${
                  active
                    ? "bg-slate-900 border-slate-900 text-white shadow-xs"
                    : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${active ? "text-teal-300" : "text-slate-500"}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Two-Column Layout: Sticky Left Sidebar + Focused Tab Content */}
      <main className="max-w-7xl mx-auto px-4 lg:px-6 py-6 lg:py-8">
        <div className="grid grid-cols-1 lg:grid-cols-[256px_minmax(0,1fr)] gap-6 items-start">
          {/* Desktop Sticky Sidebar */}
          <aside className="hidden lg:block sticky top-20 space-y-4">
            <nav
              aria-label="Settings sections"
              className="bg-white rounded-3xl border border-slate-200/90 p-2.5 shadow-xs space-y-1"
            >
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    id={`settings-tab-${item.id}`}
                    type="button"
                    onClick={() => handleSelectTab(item.id)}
                    className={`w-full text-left px-3 py-2.5 rounded-2xl transition-colors flex items-center gap-3 ${
                      active
                        ? "bg-slate-900 text-white shadow-xs"
                        : "text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                        active
                          ? "bg-white/10 text-teal-300"
                          : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold truncate">
                          {item.label}
                        </span>
                        {item.badge && (
                          <span
                            className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-md ${
                              active
                                ? "bg-white/15 text-teal-200"
                                : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {item.badge}
                          </span>
                        )}
                      </div>
                      <p
                        className={`text-[11px] truncate ${
                          active ? "text-slate-300" : "text-slate-500"
                        }`}
                      >
                        {item.subtitle}
                      </p>
                    </div>
                  </button>
                );
              })}
            </nav>

            {/* Sidebar Quick Links */}
            <div className="bg-white rounded-3xl border border-slate-200/90 p-3 shadow-xs space-y-1.5">
              <p className="px-2 pt-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Admin Tools
              </p>
              <Link
                href="/settings/cases"
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl hover:bg-teal-50 text-xs font-bold text-slate-800 transition-colors"
              >
                <span className="inline-flex items-center gap-2">
                  <ClipboardList className="w-4 h-4 text-teal-700" />
                  Case Log Manager
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
              </Link>
              <Link
                href="/settings/report"
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl hover:bg-slate-100 text-xs font-bold text-slate-800 transition-colors"
              >
                <span className="inline-flex items-center gap-2">
                  <FileText className="w-4 h-4 text-slate-600" />
                  Executive PDF Report
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
              </Link>
            </div>
          </aside>

          {/* Right Pane: Active Tab Content */}
          <div className="space-y-6 min-w-0">
            {/* TAB 1: OPERATIONS & GOALS */}
            {activeTab === "operations" && (
              <>
                <section className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs">
                  <h2 className="text-lg font-extrabold text-slate-900 mb-1">
                    Suite &amp; Operational Configuration
                  </h2>
                  <p className="text-xs text-slate-500 mb-5">
                    Controls utilization denominators, FCOTS grading, and turnover caps. Changes apply immediately to the Logger and Report Card.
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

                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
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

                    <div className="flex flex-wrap items-end justify-between gap-4 pt-3 border-t border-slate-100">
                      <div>
                        <span className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-2">
                          Operational Days
                        </span>
                        <div className="flex flex-wrap gap-1.5">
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

                {/* Metric Goals & Alert Thresholds */}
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
              </>
            )}

            {/* TAB 2: CLINICAL SETUP (Rooms, Physicians, Complexity Tiers) */}
            {activeTab === "clinical" && (
              <>
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
                  {/* Procedure Rooms */}
                  <section className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <h2 className="text-base font-extrabold text-slate-900">
                            Procedure Rooms
                          </h2>
                          <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                            {activeRoomCount} active
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Rename, reorder, or toggle rooms shown on the Live Logger.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowAddRoom((v) => !v)}
                        className="h-9 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs inline-flex items-center gap-1 shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add
                      </button>
                    </div>

                    {showAddRoom && (
                      <form
                        onSubmit={async (e) => {
                          await handleAddRoom(e);
                          setShowAddRoom(false);
                        }}
                        className="flex flex-wrap gap-2 rounded-2xl bg-slate-50 border border-slate-200 p-3"
                      >
                        <input
                          id="input-new-room-name"
                          type="text"
                          autoFocus
                          placeholder="New room name (e.g. Bronch 4)"
                          value={newRoomName}
                          onChange={(e) => setNewRoomName(e.target.value)}
                          className="flex-1 min-w-[160px] h-9 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold"
                        />
                        <button
                          id="btn-add-room"
                          type="submit"
                          disabled={saving || !newRoomName.trim()}
                          className="h-9 px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-bold text-xs"
                        >
                          Add Room
                        </button>
                      </form>
                    )}

                    <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden">
                      {payload.rooms.map((room, idx) => (
                        <div
                          key={room.id}
                          className="flex items-center justify-between gap-2.5 px-3 py-2 bg-white hover:bg-slate-50/70"
                        >
                          <div className="flex items-center gap-2 flex-1 min-w-0">
                            <div className="flex gap-0.5 shrink-0">
                              <button
                                type="button"
                                disabled={idx === 0 || saving}
                                onClick={() =>
                                  handleSwapOrder("/api/rooms", payload.rooms, idx, -1)
                                }
                                className="w-7 h-7 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 flex items-center justify-center disabled:opacity-30"
                                aria-label={`Move ${room.name} up`}
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === payload.rooms.length - 1 || saving}
                                onClick={() =>
                                  handleSwapOrder("/api/rooms", payload.rooms, idx, 1)
                                }
                                className="w-7 h-7 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 flex items-center justify-center disabled:opacity-30"
                                aria-label={`Move ${room.name} down`}
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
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
                              className="h-8 flex-1 min-w-0 rounded-lg border border-transparent hover:border-slate-300 focus:border-slate-900 focus:bg-white bg-transparent px-2 text-sm font-bold text-slate-900 focus:outline-none"
                            />
                          </div>
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() =>
                              handleUpdateRoom(room.id, { isActive: !room.isActive })
                            }
                            className={`h-8 px-2.5 rounded-lg text-xs font-bold border shrink-0 ${
                              room.isActive
                                ? "bg-emerald-50 border-emerald-300 text-emerald-900"
                                : "bg-slate-100 border-slate-300 text-slate-500"
                            }`}
                          >
                            {room.isActive ? "Active" : "Inactive"}
                          </button>
                        </div>
                      ))}
                    </div>
                  </section>

                  {/* Attending Physicians */}
                  <section
                    id="settings-physicians-section"
                    className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs space-y-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <h2 className="text-base font-extrabold text-slate-900">
                            Attending Physicians
                          </h2>
                          <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                            {activePhysicianCount} active
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Alphabetical roster for Logger &amp; Admin Monitoring (hidden from TV).
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowAddPhysician((v) => !v)}
                        className="h-9 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs inline-flex items-center gap-1 shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add
                      </button>
                    </div>

                    {showAddPhysician && (
                      <form
                        onSubmit={async (e) => {
                          await handleAddPhysician(e);
                          setShowAddPhysician(false);
                        }}
                        className="flex flex-wrap gap-2 rounded-2xl bg-slate-50 border border-slate-200 p-3"
                      >
                        <input
                          id="input-new-physician-name"
                          type="text"
                          autoFocus
                          placeholder="Physician last name (auto-sorted)"
                          value={newPhysicianName}
                          onChange={(e) => setNewPhysicianName(e.target.value)}
                          className="flex-1 min-w-[160px] h-9 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold"
                        />
                        <button
                          id="btn-add-physician"
                          type="submit"
                          disabled={saving || !newPhysicianName.trim()}
                          className="h-9 px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-bold text-xs"
                        >
                          Add Physician
                        </button>
                      </form>
                    )}

                    <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden max-h-80 overflow-y-auto">
                      {payload.physicians.map((phy) => (
                        <div
                          key={phy.id}
                          className="flex items-center justify-between gap-2 px-3 py-2 bg-white hover:bg-slate-50/70"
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
                            className="h-8 flex-1 min-w-0 rounded-lg border border-transparent hover:border-slate-300 focus:border-slate-900 focus:bg-white bg-transparent px-2 text-sm font-bold text-slate-900 focus:outline-none"
                          />
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() =>
                              handleUpdatePhysician(phy.id, { isActive: !phy.isActive })
                            }
                            className={`h-8 px-2.5 rounded-lg text-xs font-bold border shrink-0 ${
                              phy.isActive
                                ? "bg-emerald-50 border-emerald-300 text-emerald-900"
                                : "bg-slate-100 border-slate-300 text-slate-500"
                            }`}
                          >
                            {phy.isActive ? "Active" : "Archived"}
                          </button>
                        </div>
                      ))}
                    </div>

                    <div className="flex justify-end">
                      <Link
                        href="/settings/cases"
                        className="text-xs font-bold text-sky-700 hover:text-sky-900 underline"
                      >
                        View Physician Monitoring →
                      </Link>
                    </div>
                  </section>
                </div>

                {/* Procedure Complexity Tiers */}
                <section className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-base font-extrabold text-slate-900">
                          Procedure Complexity Tiers
                        </h2>
                        <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                          {activeTierCount} active
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Configure procedure tiers, default scheduled block duration, default sedation (Mod Sed, GA, or Local), and badge color.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowAddTier((v) => !v)}
                      className="h-9 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs inline-flex items-center gap-1 shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Tier
                    </button>
                  </div>

                  {showAddTier && (
                    <form
                      onSubmit={async (e) => {
                        await handleAddTier(e);
                        setShowAddTier(false);
                      }}
                      className="flex flex-wrap items-center gap-2.5 rounded-2xl bg-slate-50 border border-slate-200 p-3.5"
                    >
                      <input
                        id="input-new-tier-name"
                        type="text"
                        autoFocus
                        placeholder="New tier (e.g. Rigid Bronch)"
                        value={newTierName}
                        onChange={(e) => setNewTierName(e.target.value)}
                        className="flex-1 min-w-[180px] h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold"
                      />
                      <div className="flex items-center gap-1.5">
                        <input
                          id="input-new-tier-minutes"
                          type="number"
                          min={5}
                          max={360}
                          value={newTierMinutes}
                          onChange={(e) => setNewTierMinutes(Number(e.target.value))}
                          className="w-20 h-10 rounded-xl border border-slate-300 bg-white px-2.5 text-sm font-mono font-bold"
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
                        className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-900"
                      >
                        <option value="MOD_SED">Mod Sed</option>
                        <option value="GA">GA</option>
                        <option value="LOCAL">Local</option>
                      </select>
                      <div className="flex items-center gap-1">
                        {TIER_COLORS.map((hex) => (
                          <button
                            key={hex}
                            type="button"
                            onClick={() => setNewTierColor(hex)}
                            style={{ backgroundColor: hex }}
                            className={`w-6 h-6 rounded-full border-2 ${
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
                        className="h-10 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-bold text-xs flex items-center gap-1.5"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add Tier
                      </button>
                    </form>
                  )}

                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden">
                    {payload.complexityTiers.map((tier, idx) => (
                      <div
                        key={tier.id}
                        className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 bg-white hover:bg-slate-50/70"
                      >
                        <div className="flex flex-wrap items-center gap-2.5 flex-1">
                          <div className="flex gap-0.5">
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
                              className="w-7 h-7 rounded-lg border border-slate-200 bg-white flex items-center justify-center disabled:opacity-30"
                              aria-label={`Move ${tier.name} up`}
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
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
                              className="w-7 h-7 rounded-lg border border-slate-200 bg-white flex items-center justify-center disabled:opacity-30"
                              aria-label={`Move ${tier.name} down`}
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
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
                            className="w-8 h-8 rounded-lg border border-slate-300 cursor-pointer bg-white p-0.5"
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
                            className="h-8 rounded-lg border border-slate-200 hover:border-slate-300 focus:border-slate-900 bg-white px-2.5 text-sm font-bold text-slate-900 w-40 focus:outline-none"
                          />

                          <div className="flex items-center gap-1">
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
                              className="h-8 w-16 rounded-lg border border-slate-200 bg-white px-2 text-sm font-mono font-bold text-slate-900"
                            />
                            <span className="text-xs font-semibold text-slate-500">min</span>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <label
                              htmlFor={`tier-anesthesia-${tier.id}`}
                              className="text-xs font-semibold text-slate-500"
                            >
                              Sedation:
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
                              className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs font-bold text-slate-900"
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
                          className={`h-8 px-2.5 rounded-lg text-xs font-bold border ${
                            tier.isActive
                              ? "bg-emerald-50 border-emerald-300 text-emerald-900"
                              : "bg-slate-100 border-slate-300 text-slate-500"
                          }`}
                        >
                          {tier.isActive ? "Active" : "Archived"}
                        </button>
                      </div>
                    ))}
                  </div>
                </section>
              </>
            )}

            {/* TAB 3: REASONS & TAGS (Cancellation & Delay Reasons) */}
            {activeTab === "reasons" && (
              <div className="space-y-6">
                {/* Same-Day Cancellation Reasons */}
                <section className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-base font-extrabold text-slate-900">
                          Same-Day Cancellation / No-Show Reasons
                        </h2>
                        <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                          {payload.cancellationReasons.filter((r) => r.isActive).length} active
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Root cause buttons displayed in the Live Logger cancellation modal.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowAddReason((v) => !v)}
                      className="h-9 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs inline-flex items-center gap-1 shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Reason
                    </button>
                  </div>

                  {showAddReason && (
                    <form
                      onSubmit={async (e) => {
                        await handleAddReason(e);
                        setShowAddReason(false);
                      }}
                      className="flex flex-wrap gap-2 rounded-2xl bg-slate-50 border border-slate-200 p-3"
                    >
                      <input
                        id="input-new-reason-label"
                        type="text"
                        autoFocus
                        placeholder="New root cause (e.g. Transportation Delay)"
                        value={newReasonLabel}
                        onChange={(e) => setNewReasonLabel(e.target.value)}
                        className="flex-1 min-w-[200px] h-9 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold"
                      />
                      <button
                        id="btn-add-reason"
                        type="submit"
                        disabled={saving || !newReasonLabel.trim()}
                        className="h-9 px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-bold text-xs"
                      >
                        Add Reason
                      </button>
                    </form>
                  )}

                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden">
                    {payload.cancellationReasons.map((reason, idx) => (
                      <div
                        key={reason.id}
                        className="flex items-center justify-between gap-2.5 px-3 py-2 bg-white hover:bg-slate-50/70"
                      >
                        <div className="flex items-center gap-2 flex-1 min-w-0">
                          <div className="flex gap-0.5 shrink-0">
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
                              className="w-7 h-7 rounded-lg border border-slate-200 bg-white flex items-center justify-center disabled:opacity-30"
                              aria-label={`Move ${reason.label} up`}
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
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
                              className="w-7 h-7 rounded-lg border border-slate-200 bg-white flex items-center justify-center disabled:opacity-30"
                              aria-label={`Move ${reason.label} down`}
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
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
                            className="h-8 flex-1 min-w-0 rounded-lg border border-transparent hover:border-slate-300 focus:border-slate-900 focus:bg-white bg-transparent px-2 text-sm font-bold text-slate-900 focus:outline-none"
                          />
                        </div>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() =>
                            handleUpdateReason(reason.id, { isActive: !reason.isActive })
                          }
                          className={`h-8 px-2.5 rounded-lg text-xs font-bold border shrink-0 ${
                            reason.isActive
                              ? "bg-emerald-50 border-emerald-300 text-emerald-900"
                              : "bg-slate-100 border-slate-300 text-slate-500"
                          }`}
                        >
                          {reason.isActive ? "Active" : "Archived"}
                        </button>
                      </div>
                    ))}
                  </div>
                </section>

                {/* Start & Turnover Delay Reasons */}
                <section
                  id="settings-delay-reasons-section"
                  className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs space-y-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-base font-extrabold text-slate-900">
                          Start &amp; Turnover Delay Reasons
                        </h2>
                        <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                          {payload.delayReasons.filter((d) => d.isActive).length} active
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Delay tags surfaced on the Live Logger when FCOTS is late or room turnover exceeds goal.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowAddDelay((v) => !v)}
                      className="h-9 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs inline-flex items-center gap-1 shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Delay
                    </button>
                  </div>

                  {showAddDelay && (
                    <form
                      onSubmit={async (e) => {
                        await handleAddDelayReason(e);
                        setShowAddDelay(false);
                      }}
                      className="flex flex-wrap gap-2 rounded-2xl bg-slate-50 border border-slate-200 p-3"
                    >
                      <input
                        id="input-new-delay-label"
                        type="text"
                        autoFocus
                        placeholder="New delay reason (e.g. Pacemaker Check)"
                        value={newDelayLabel}
                        onChange={(e) => setNewDelayLabel(e.target.value)}
                        className="flex-1 min-w-[180px] h-9 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold"
                      />
                      <select
                        value={newDelayCategory}
                        onChange={(e) =>
                          setNewDelayCategory(
                            e.target.value as "BOTH" | "FCOTS" | "TURNOVER"
                          )
                        }
                        className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-bold text-slate-800"
                      >
                        <option value="BOTH">FCOTS &amp; Turnover</option>
                        <option value="FCOTS">FCOTS Only</option>
                        <option value="TURNOVER">Turnover Only</option>
                      </select>
                      <button
                        id="btn-add-delay-reason"
                        type="submit"
                        disabled={saving || !newDelayLabel.trim()}
                        className="h-9 px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-bold text-xs"
                      >
                        Add Delay Reason
                      </button>
                    </form>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {payload.delayReasons.map((dr) => (
                      <div
                        key={dr.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 px-3 py-2 bg-white hover:bg-slate-50/70"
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
                          className="h-8 flex-1 min-w-0 rounded-lg border border-transparent hover:border-slate-300 focus:border-slate-900 bg-transparent px-2 text-sm font-bold text-slate-900 focus:outline-none"
                        />
                        <select
                          value={dr.category}
                          onChange={(e) =>
                            handleUpdateDelayReason(dr.id, { category: e.target.value })
                          }
                          className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs font-bold text-slate-700"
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
                          className={`h-8 px-2.5 rounded-lg text-xs font-bold border shrink-0 ${
                            dr.isActive
                              ? "bg-emerald-50 border-emerald-300 text-emerald-900"
                              : "bg-slate-100 border-slate-300 text-slate-500"
                          }`}
                        >
                          {dr.isActive ? "Active" : "Inactive"}
                        </button>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            )}

            {/* TAB 4: REPORTS & EXPORTS */}
            {activeTab === "reports" && (
              <div className="space-y-6">
                {/* Quick Launch Cards for Case Log Manager & Executive PDF Report */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <Link
                    id="link-open-case-manager"
                    href="/settings/cases"
                    className="group bg-white rounded-3xl border border-teal-200/90 hover:border-teal-400 p-5 shadow-xs transition-colors flex flex-col justify-between gap-4"
                  >
                    <div className="flex items-start gap-3.5">
                      <div className="w-11 h-11 rounded-2xl bg-teal-50 border border-teal-200 text-teal-700 flex items-center justify-center shrink-0">
                        <ClipboardList className="w-5 h-5" />
                      </div>
                      <div>
                        <h2 className="text-base font-extrabold text-slate-900">
                          Case Log Manager &amp; Physician Monitoring
                        </h2>
                        <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                          Edit past case timestamps, tiers, or safety flags, add forgotten entries, and view admin-only physician rollups.
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center justify-between pt-3 border-t border-slate-100 text-teal-800 font-bold text-xs">
                      <span>Open Case Log Manager</span>
                      <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                    </div>
                  </Link>

                  <Link
                    id="link-open-executive-report"
                    href="/settings/report"
                    className="group bg-white rounded-3xl border border-slate-200/90 hover:border-slate-400 p-5 shadow-xs transition-colors flex flex-col justify-between gap-4"
                  >
                    <div className="flex items-start gap-3.5">
                      <div className="w-11 h-11 rounded-2xl bg-slate-900 text-teal-300 flex items-center justify-center shrink-0">
                        <FileText className="w-5 h-5" />
                      </div>
                      <div>
                        <h2 className="text-base font-extrabold text-slate-900">
                          Executive Quality &amp; Ops PDF Report
                        </h2>
                        <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                          Print-ready summary with KPIs, phase breakdown, utilization heatmap, period comparison, and optional physician summary.
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center justify-between pt-3 border-t border-slate-100 text-slate-800 font-bold text-xs">
                      <span>Open Executive Report</span>
                      <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                    </div>
                  </Link>
                </div>

                {/* De-Identified CSV Exports */}
                <section className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs space-y-4">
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
                        <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 space-y-2.5">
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
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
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

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                          <a
                            id="export-csv-cases"
                            href={invalidRange ? undefined : buildExportUrl("cases")}
                            aria-disabled={invalidRange}
                            onClick={(e) => {
                              if (invalidRange) e.preventDefault();
                            }}
                            className={`h-11 px-4 rounded-xl border border-slate-300 font-bold text-xs text-slate-800 flex items-center justify-between gap-2 ${
                              invalidRange ? "opacity-45 cursor-not-allowed" : "hover:bg-slate-50"
                            }`}
                          >
                            <span className="truncate">
                              Case Logs CSV{rangeLabel ? ` (${rangeLabel})` : ""}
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
                            className={`h-11 px-4 rounded-xl border border-slate-300 font-bold text-xs text-slate-800 flex items-center justify-between gap-2 ${
                              invalidRange ? "opacity-45 cursor-not-allowed" : "hover:bg-slate-50"
                            }`}
                          >
                            <span className="truncate">
                              Cancellations CSV{rangeLabel ? ` (${rangeLabel})` : ""}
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
                            className={`h-11 px-4 rounded-xl border border-slate-300 font-bold text-xs text-slate-800 flex items-center justify-between gap-2 ${
                              invalidRange ? "opacity-45 cursor-not-allowed" : "hover:bg-slate-50"
                            }`}
                          >
                            <span className="truncate">
                              Weekly KPIs CSV{rangeLabel ? ` (${rangeLabel})` : ""}
                            </span>
                            <Download className="w-4 h-4 text-slate-600 shrink-0" />
                          </a>
                        </div>
                      </>
                    );
                  })()}
                </section>
              </div>
            )}

            {/* TAB 5: SYSTEM & SECURITY */}
            {activeTab === "system" && (
              <div className="space-y-6">
                {/* Admin PIN & Security Card */}
                <section className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs">
                  <div className="flex items-center gap-2.5 mb-1">
                    <KeyRound className="w-5 h-5 text-slate-700" />
                    <h2 className="text-lg font-extrabold text-slate-900">
                      Admin PIN &amp; Lock Security
                    </h2>
                  </div>
                  <p className="text-xs text-slate-500 mb-5">
                    Protect Admin Settings, Case Log Manager, Room Unlock, and TV Dashboard Customizer with a local numeric PIN.
                  </p>

                  <form
                    onSubmit={handleSaveSecurity}
                    className="flex flex-wrap items-end justify-between gap-4"
                  >
                    <div className="flex flex-wrap items-end gap-5 flex-1">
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
                        <div className="min-w-[200px] max-w-xs flex-1">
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
                            placeholder="Leave blank to keep current"
                            value={newPinValue}
                            onChange={(e) =>
                              setNewPinValue(e.target.value.replace(/\D/g, "").slice(0, 8))
                            }
                            className="w-full h-10 rounded-xl border border-slate-300 px-3 text-sm font-mono"
                          />
                        </div>
                      )}
                    </div>

                    <button
                      id="btn-save-security"
                      type="submit"
                      disabled={saving}
                      className="h-10 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-bold text-sm flex items-center gap-2"
                    >
                      <Save className="w-4 h-4 text-teal-300" />
                      Save Security
                    </button>
                  </form>
                </section>

                {/* Portable Config Backup & SQLite Backup / Rollback */}
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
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
                </div>

                {/* Collapsible Danger Zone */}
                <section className="rounded-3xl border-2 border-rose-200 bg-rose-50/40 overflow-hidden">
                  <button
                    id="btn-toggle-danger-zone"
                    type="button"
                    onClick={() => setShowDangerZone((v) => !v)}
                    className="w-full px-6 py-4 flex items-center justify-between gap-3 text-left hover:bg-rose-50/80 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bg-rose-100 border border-rose-200 text-rose-700 flex items-center justify-center shrink-0">
                        <ShieldAlert className="w-5 h-5" />
                      </div>
                      <div>
                        <h2 className="text-sm font-extrabold text-rose-950 flex items-center gap-2">
                          Danger Zone — Demo Seed &amp; Database Wipe
                        </h2>
                        <p className="text-xs text-rose-800/80">
                          Destructive maintenance actions: reload 5-week demo data or permanently erase local records.
                        </p>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-rose-800 shrink-0">
                      {showDangerZone ? (
                        <>
                          Hide <ChevronDown className="w-4 h-4" />
                        </>
                      ) : (
                        <>
                          Show <ChevronRight className="w-4 h-4" />
                        </>
                      )}
                    </span>
                  </button>

                  {showDangerZone && (
                    <div className="p-6 pt-2 space-y-6 border-t border-rose-200/80">
                      {/* Demo / Test Data Utility */}
                      <div className="bg-white rounded-3xl border border-amber-200 p-6 shadow-xs space-y-4">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2.5">
                            <Database className="w-5 h-5 text-amber-700" />
                            <h3 className="text-base font-extrabold text-slate-900">
                              Demo / Test Data Utility
                            </h3>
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
                            <p className="text-xs font-bold text-amber-950 flex items-center gap-1.5">
                              <AlertTriangle className="w-4 h-4 shrink-0" />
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

                      {/* Delete Database & Start Fresh */}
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
                    </div>
                  )}
                </section>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
