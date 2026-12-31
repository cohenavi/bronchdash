"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  CalendarX2,
  CheckCircle2,
  Clock,
  Coffee,
  History,
  Home,
  Lock,
  Menu,
  Monitor,
  Pencil,
  Play,
  Power,
  Radio,
  RefreshCw,
  RotateCcw,
  Settings,
  ShieldAlert,
  Square,
  Timer,
  Undo2,
  Unlock,
  UserCheck,
  WifiOff,
  X,
} from "lucide-react";
import {
  ANESTHESIA_TYPE_OPTIONS,
  formatAnesthesiaShortLabel,
  normalizeAnesthesiaType,
  PATIENT_CLASS_OPTIONS,
} from "@/lib/defaults";
import {
  enqueueOfflineTap,
  flushOfflineQueue,
  isLikelyNetworkError,
  loadOfflineQueue,
  QueuedTap,
} from "@/lib/offline-queue";
import { CancellationModal } from "./CancellationModal";
import { ComplicationsGrid } from "./ComplicationsGrid";
import { RecentCasesDrawer } from "./RecentCasesDrawer";
import { TimeKeypadModal } from "./TimeKeypadModal";
import {
  AnesthesiaTypeValue,
  ComplicationFlags,
  countFlaggedComplications,
  evaluateCaseFcots,
  formatElapsedMMSS,
  formatTimeClock,
  LoggerStateDto,
  PatientClassValue,
  ProcedureCaseDto,
  RoomStateDto,
} from "./types";

const FCOTS_PRESETS = ["07:30", "08:00", "08:30", "09:00", "09:30", "10:00", "10:30", "11:00"];
const LOCKED_ROOM_STORAGE_KEY = "bronchdash_locked_room_id";

type UndoAction =
  | { kind: "DELETE_CASE"; caseId: string; label: string }
  | { kind: "UNDO_STEP"; caseId: string; label: string }
  | { kind: "DELETE_CANCELLATION"; cancellationId: string; label: string };

type TimeKeypadTarget =
  | "START_WHEELS_IN"
  | "EDIT_WHEELS_IN"
  | "SET_OR_EDIT_PATIENT_READY"
  | "SET_OR_EDIT_PHYSICIAN_IN_ROOM"
  | "SET_OR_EDIT_SCOPE_IN"
  | "SET_OR_EDIT_SCOPE_OUT"
  | "SET_WHEELS_OUT";

function shiftHHMM(hhmm: string, deltaMin: number): string {
  const [h, m] = hhmm.split(":").map(Number);
  const total = Math.max(6 * 60, Math.min(20 * 60, (h || 0) * 60 + (m || 0) + deltaMin));
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

function slugifyRoomName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function formatMilitaryTimeWithSeconds(ms: number): string {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, "0")}:${String(
    d.getMinutes()
  ).padStart(2, "0")}:${String(d.getSeconds()).padStart(2, "0")}`;
}

export function LoggerClient() {
  const [data, setData] = useState<LoggerStateDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [selectedRoomId, setSelectedRoomId] = useState<string>("");
  const [lockedRoomId, setLockedRoomId] = useState<string | null>(null);
  const [unlockModalOpen, setUnlockModalOpen] = useState(false);
  const [unlockPin, setUnlockPin] = useState("");
  const [unlockError, setUnlockError] = useState<string | null>(null);

  const [selectedTierId, setSelectedTierId] = useState<string>("");
  const [selectedPhysicianByRoom, setSelectedPhysicianByRoom] = useState<
    Record<string, string | null>
  >({});
  const [selectedPatientClass, setSelectedPatientClass] =
    useState<PatientClassValue>("OUTPATIENT");
  const [selectedIsAddOn, setSelectedIsAddOn] = useState<boolean>(false);
  const [selectedAnesthesiaType, setSelectedAnesthesiaType] =
    useState<AnesthesiaTypeValue>("MOD_SED");
  const [showActivePhysicianPicker, setShowActivePhysicianPicker] = useState(false);
  const [showActiveContextPicker, setShowActiveContextPicker] = useState(false);
  const [showManualDelayPicker, setShowManualDelayPicker] = useState(false);

  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [queuedTaps, setQueuedTaps] = useState<QueuedTap[]>([]);
  const [syncingQueue, setSyncingQueue] = useState(false);

  const [showFcotsOverride, setShowFcotsOverride] = useState(false);
  const [fcotsOverrideTime, setFcotsOverrideTime] = useState<string | null>(null);

  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [closeModalOpen, setCloseModalOpen] = useState(false);
  const [manualWheelsOutIso, setManualWheelsOutIso] = useState<string | null>(null);
  const [closeModalFlags, setCloseModalFlags] = useState<ComplicationFlags>({
    complicationPneumothorax: false,
    bleedingNashvilleGrade: null,
    sedationUnplannedIntubation: false,
    sedationReversalAgentUsed: false,
    unplannedEscalationAdmission: false,
  });

  const [keypadTarget, setKeypadTarget] = useState<TimeKeypadTarget | null>(null);
  const [keypadError, setKeypadError] = useState<string | null>(null);
  const [pendingUnassignedWheelsIn, setPendingUnassignedWheelsIn] = useState<{
    manualIso?: string;
  } | null>(null);
  const [unassignedModalPhysicianId, setUnassignedModalPhysicianId] = useState<
    string | null
  >(null);

  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [recentDrawerOpen, setRecentDrawerOpen] = useState(false);
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false);
  const headerMenuRef = useRef<HTMLDivElement | null>(null);
  const [lastUndo, setLastUndo] = useState<UndoAction | null>(null);
  const [toast, setToast] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  useEffect(() => {
    if (!headerMenuOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (
        headerMenuRef.current &&
        !headerMenuRef.current.contains(e.target as Node)
      ) {
        setHeaderMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setHeaderMenuOpen(false);
    };
    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [headerMenuOpen]);

  const showToast = useCallback((text: string, kind: "ok" | "error" = "ok") => {
    setToast({ text, kind });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const fetchState = useCallback(async () => {
    try {
      const res = await fetch("/api/logger/state", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load suite state");
      const json: LoggerStateDto = await res.json();
      setData(json);
      setIsOnline(true);

      // Resolve URL ?room=<id-or-slug>&lock=1 or saved localStorage lock
      let urlRoomMatch: string | null = null;
      let urlLockRequested = false;
      let savedLockId: string | null = null;
      if (typeof window !== "undefined") {
        const params = new URLSearchParams(window.location.search);
        const roomParam = params.get("room");
        urlLockRequested = params.get("lock") === "1" || params.get("lock") === "true";
        if (roomParam) {
          const lower = roomParam.trim().toLowerCase();
          const matched = json.rooms.find(
            (r) =>
              r.id === roomParam ||
              r.name.toLowerCase() === lower ||
              slugifyRoomName(r.name) === lower
          );
          if (matched) urlRoomMatch = matched.id;
        }
        const stored = window.localStorage.getItem(LOCKED_ROOM_STORAGE_KEY);
        if (stored && json.rooms.some((r) => r.id === stored)) {
          savedLockId = stored;
        }
      }

      if (urlRoomMatch && urlLockRequested) {
        setLockedRoomId(urlRoomMatch);
        setSelectedRoomId(urlRoomMatch);
        if (typeof window !== "undefined") {
          window.localStorage.setItem(LOCKED_ROOM_STORAGE_KEY, urlRoomMatch);
        }
      } else if (savedLockId) {
        setLockedRoomId(savedLockId);
        setSelectedRoomId(savedLockId);
      } else {
        setSelectedRoomId((prev) =>
          urlRoomMatch
            ? urlRoomMatch
            : prev && json.rooms.some((r) => r.id === prev)
            ? prev
            : json.rooms[0]?.id ?? ""
        );
      }

      setSelectedTierId((prev) => {
        const nextTier =
          (prev && json.complexityTiers.find((t) => t.id === prev)) ||
          json.complexityTiers[0] ||
          null;
        if (!prev && nextTier) {
          setSelectedAnesthesiaType(
            normalizeAnesthesiaType(nextTier.defaultAnesthesiaType)
          );
        }
        return nextTier?.id ?? "";
      });
      setSelectedPhysicianByRoom((prev) => {
        const next = { ...prev };
        for (const r of json.rooms) {
          if (next[r.id] === undefined && r.lastPhysicianId) {
            next[r.id] = r.lastPhysicianId;
          }
        }
        return next;
      });
    } catch (err) {
      console.error(err);
      if (isLikelyNetworkError(err)) {
        setIsOnline(false);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const handleSyncOfflineQueue = useCallback(async () => {
    const current = loadOfflineQueue();
    if (current.length === 0) {
      setQueuedTaps([]);
      return;
    }
    setSyncingQueue(true);
    try {
      const result = await flushOfflineQueue();
      setQueuedTaps(loadOfflineQueue());
      if (result.synced > 0) {
        showToast(
          `Synced ${result.synced} queued offline tap${result.synced === 1 ? "" : "s"}`
        );
        await fetchState();
      }
    } finally {
      setSyncingQueue(false);
    }
  }, [fetchState, showToast]);

  useEffect(() => {
    setIsOnline(typeof navigator !== "undefined" ? navigator.onLine : true);
    setQueuedTaps(loadOfflineQueue());

    const onOnline = () => {
      setIsOnline(true);
      void handleSyncOfflineQueue();
    };
    const onOffline = () => {
      setIsOnline(false);
    };

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [handleSyncOfflineQueue]);

  useEffect(() => {
    fetchState();
    const poll = setInterval(() => {
      if (typeof navigator === "undefined" || navigator.onLine) {
        void fetchState();
        if (loadOfflineQueue().length > 0) {
          void handleSyncOfflineQueue();
        }
      }
    }, 15000);
    return () => clearInterval(poll);
  }, [fetchState, handleSyncOfflineQueue]);

  useEffect(() => {
    const tick = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(tick);
  }, []);

  const currentRoom = useMemo(
    () => data?.rooms.find((r) => r.id === selectedRoomId) ?? data?.rooms[0] ?? null,
    [data, selectedRoomId]
  );

  const selectedTier = useMemo(
    () =>
      data?.complexityTiers.find((t) => t.id === selectedTierId) ??
      data?.complexityTiers[0] ??
      null,
    [data, selectedTierId]
  );

  const selectedPhysicianId = currentRoom
    ? selectedPhysicianByRoom[currentRoom.id] ?? null
    : null;

  const selectedPhysician = useMemo(
    () => data?.physicians.find((p) => p.id === selectedPhysicianId) ?? null,
    [data, selectedPhysicianId]
  );

  const effectiveBlockMinutes = selectedTier?.defaultBlockMinutes ?? 45;

  const handleSelectTier = (tierId: string) => {
    setSelectedTierId(tierId);
    const tier = data?.complexityTiers.find((t) => t.id === tierId);
    if (tier) {
      setSelectedAnesthesiaType(
        normalizeAnesthesiaType(tier.defaultAnesthesiaType)
      );
    }
  };

  const handleSelectRoomPhysician = (physicianId: string | null) => {
    if (!currentRoom) return;
    setSelectedPhysicianByRoom((prev) => ({
      ...prev,
      [currentRoom.id]: physicianId,
    }));
  };

  // Lock tablet to currently selected room (updates URL + localStorage)
  const handleLockCurrentRoom = () => {
    if (!currentRoom) return;
    setLockedRoomId(currentRoom.id);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(LOCKED_ROOM_STORAGE_KEY, currentRoom.id);
      const url = new URL(window.location.href);
      url.searchParams.set("room", slugifyRoomName(currentRoom.name));
      url.searchParams.set("lock", "1");
      window.history.replaceState({}, "", url.toString());
    }
    showToast(`Tablet locked to ${currentRoom.name}`);
  };

  const completeRoomUnlock = () => {
    setLockedRoomId(null);
    setUnlockModalOpen(false);
    setUnlockPin("");
    setUnlockError(null);
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(LOCKED_ROOM_STORAGE_KEY);
      const url = new URL(window.location.href);
      url.searchParams.delete("room");
      url.searchParams.delete("lock");
      window.history.replaceState({}, "", url.toString());
    }
    showToast("Room lock released — all rooms accessible");
  };

  const handleRequestUnlockRoom = () => {
    if (!data?.settings.pinEnabled) {
      completeRoomUnlock();
      return;
    }
    setUnlockPin("");
    setUnlockError(null);
    setUnlockModalOpen(true);
  };

  const handleConfirmUnlockRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    setUnlockError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/settings/verify-pin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin: unlockPin }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Incorrect PIN");
      completeRoomUnlock();
    } catch (err) {
      setUnlockError(err instanceof Error ? err.message : "Invalid PIN");
    } finally {
      setBusy(false);
    }
  };

  // Update attending physician during an active case
  const handleSetActivePhysician = async (physicianId: string | null) => {
    const active = currentRoom?.activeCase;
    if (!active || busy) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/cases/${active.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "SET_PHYSICIAN", physicianId }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Could not update physician");
      setShowActivePhysicianPicker(false);
      if (currentRoom) {
        setSelectedPhysicianByRoom((prev) => ({
          ...prev,
          [currentRoom.id]: physicianId,
        }));
      }
      showToast(
        body.physician?.name
          ? `Physician set to ${body.physician.name} for ${active.caseCode}`
          : `Cleared physician for ${active.caseCode}`
      );
      await fetchState();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Update failed", "error");
    } finally {
      setBusy(false);
    }
  };

  // Update case context pills (OP/IP/ICU, Add-On, Anesthesia) during an active case
  const handleSetActiveContext = async (patch: {
    patientClass?: PatientClassValue;
    isAddOn?: boolean;
    anesthesiaType?: AnesthesiaTypeValue;
  }) => {
    const active = currentRoom?.activeCase;
    if (!active || busy) return;
    setBusy(true);
    const payload = { action: "SET_CONTEXT", ...patch };
    try {
      const res = await fetch(`/api/cases/${active.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Could not update case context");
      showToast(`Updated case context for ${active.caseCode}`);
      await fetchState();
    } catch (err) {
      if (isLikelyNetworkError(err)) {
        setIsOnline(false);
        const nextQueue = enqueueOfflineTap({
          label: `Context (${active.caseCode})`,
          url: `/api/cases/${active.id}`,
          method: "PATCH",
          body: payload,
        });
        setQueuedTaps(nextQueue);
        showToast("Offline — case context queued for automatic sync");
      } else {
        showToast(err instanceof Error ? err.message : "Update failed", "error");
      }
    } finally {
      setBusy(false);
    }
  };

  // Tag or clear a delay reason (late FCOTS or long turnover) during an active case
  const handleSetActiveDelayReason = async (delayReasonId: string | null) => {
    const active = currentRoom?.activeCase;
    if (!active || busy) return;
    setBusy(true);
    const payload = { action: "SET_DELAY_REASON", delayReasonId };
    try {
      const res = await fetch(`/api/cases/${active.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Could not save delay reason");
      setShowManualDelayPicker(false);
      showToast(
        body.delayReason?.label
          ? `Delay tagged: ${body.delayReason.label}`
          : `Cleared delay tag for ${active.caseCode}`
      );
      await fetchState();
    } catch (err) {
      if (isLikelyNetworkError(err)) {
        setIsOnline(false);
        const nextQueue = enqueueOfflineTap({
          label: `Delay tag (${active.caseCode})`,
          url: `/api/cases/${active.id}`,
          method: "PATCH",
          body: payload,
        });
        setQueuedTaps(nextQueue);
        showToast("Offline — delay tag queued for automatic sync");
      } else {
        showToast(err instanceof Error ? err.message : "Update failed", "error");
      }
    } finally {
      setBusy(false);
    }
  };

  // Step 1: Wheels In (Start Case — live or manual exact time, with offline queue fallback)
  const handleWheelsIn = async (
    manualIso?: string,
    overridePhysicianId?: string | null
  ): Promise<boolean> => {
    if (!currentRoom || !selectedTier || busy) return false;
    setBusy(true);
    const capturedIso = manualIso ?? new Date().toISOString();
    const effectivePhysicianId =
      overridePhysicianId !== undefined ? overridePhysicianId : selectedPhysicianId;
    const payload: Record<string, unknown> = {
      roomId: currentRoom.id,
      complexityTierId: selectedTier.id,
      scheduledBlockMinutes: effectiveBlockMinutes,
      patientClass: selectedPatientClass,
      isAddOn: selectedIsAddOn,
      anesthesiaType: selectedAnesthesiaType,
      wheelsInAt: capturedIso,
    };
    if (effectivePhysicianId) {
      payload.physicianId = effectivePhysicianId;
    }
    if (currentRoom.nextIsFirstCase && fcotsOverrideTime) {
      payload.scheduledStartOverride = fcotsOverrideTime;
    }

    try {
      const res = await fetch("/api/cases", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Could not start case");

      setLastUndo({
        kind: "DELETE_CASE",
        caseId: body.id,
        label: `Wheels In (${body.caseCode})`,
      });
      setFcotsOverrideTime(null);
      setShowFcotsOverride(false);
      setSelectedPatientClass("OUTPATIENT");
      setSelectedIsAddOn(false);
      setSelectedAnesthesiaType(
        normalizeAnesthesiaType(selectedTier.defaultAnesthesiaType)
      );
      showToast(
        manualIso
          ? `Case ${body.caseCode} started — Wheels In set to ${formatTimeClock(manualIso)}`
          : `Case ${body.caseCode} started — Wheels In recorded`
      );
      await fetchState();
      return true;
    } catch (err) {
      if (isLikelyNetworkError(err)) {
        setIsOnline(false);
        const nextQueue = enqueueOfflineTap({
          label: `Wheels In (${currentRoom.name} · ${formatTimeClock(capturedIso)})`,
          url: "/api/cases",
          method: "POST",
          body: payload,
        });
        setQueuedTaps(nextQueue);
        showToast(
          `Offline — Wheels In (${formatTimeClock(capturedIso)}) queued for sync`
        );
        return true;
      }
      const msg = err instanceof Error ? err.message : "Error starting case";
      if (manualIso) setKeypadError(msg);
      showToast(msg, "error");
      return false;
    } finally {
      setBusy(false);
    }
  };

  // Prompt for confirmation if Wheels In is pressed with Unassigned physician
  const requestWheelsIn = (manualIso?: string) => {
    if (!currentRoom || !selectedTier || busy) return;
    if ((data?.physicians.length ?? 0) > 0 && selectedPhysicianId === null) {
      setUnassignedModalPhysicianId(null);
      setPendingUnassignedWheelsIn({ manualIso });
      return;
    }
    void handleWheelsIn(manualIso);
  };

  const handleConfirmUnassignedModal = async () => {
    if (!pendingUnassignedWheelsIn || busy) return;
    const { manualIso } = pendingUnassignedWheelsIn;
    const chosenPhysicianId = unassignedModalPhysicianId;
    if (chosenPhysicianId && currentRoom) {
      handleSelectRoomPhysician(chosenPhysicianId);
    }
    const ok = await handleWheelsIn(manualIso, chosenPhysicianId);
    if (ok) {
      setPendingUnassignedWheelsIn(null);
      setUnassignedModalPhysicianId(null);
    }
  };

  // Step 2 (Scope In) & Step 3 (Scope Out) — live or manual exact time, with offline queue fallback
  const handleMilestone = async (
    action: "SCOPE_IN" | "SCOPE_OUT",
    manualIso?: string
  ): Promise<boolean> => {
    const active = currentRoom?.activeCase;
    if (!active || busy) return false;
    if (
      action === "SCOPE_IN" &&
      (!active.patientReadyAt || !active.physicianInRoomAt)
    ) {
      const msg = "Record Patient Ready and Physician in Room before Scope In";
      if (manualIso) setKeypadError(msg);
      showToast(msg, "error");
      return false;
    }
    setBusy(true);
    const capturedIso = manualIso ?? new Date().toISOString();
    const payload: Record<string, unknown> = { action };
    if (action === "SCOPE_IN") payload.scopeInAt = capturedIso;
    if (action === "SCOPE_OUT") payload.scopeOutAt = capturedIso;
    try {
      const res = await fetch(`/api/cases/${active.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Failed to update milestone");

      setLastUndo({
        kind: "UNDO_STEP",
        caseId: active.id,
        label:
          action === "SCOPE_IN"
            ? `Scope In (${active.caseCode})`
            : `Scope Out (${active.caseCode})`,
      });
      showToast(
        action === "SCOPE_IN"
          ? `Scope In recorded${manualIso ? ` (${formatTimeClock(manualIso)})` : ""} for ${active.caseCode}`
          : `Scope Out recorded${manualIso ? ` (${formatTimeClock(manualIso)})` : ""} — Procedure duration locked`
      );
      await fetchState();
      return true;
    } catch (err) {
      if (isLikelyNetworkError(err)) {
        setIsOnline(false);
        const labelPrefix = action === "SCOPE_IN" ? "Scope In" : "Scope Out";
        const nextQueue = enqueueOfflineTap({
          label: `${labelPrefix} (${active.caseCode} · ${formatTimeClock(capturedIso)})`,
          url: `/api/cases/${active.id}`,
          method: "PATCH",
          body: payload,
        });
        setQueuedTaps(nextQueue);
        showToast(
          `Offline — ${labelPrefix} (${formatTimeClock(capturedIso)}) queued for sync`
        );
        return true;
      }
      const msg = err instanceof Error ? err.message : "Update failed";
      if (manualIso) setKeypadError(msg);
      showToast(msg, "error");
      return false;
    } finally {
      setBusy(false);
    }
  };

  // Optional pre-scope milestones: Patient Ready (1st Time-Out Done) & Physician in Room
  const handlePreScopeMilestone = async (
    action: "PATIENT_READY" | "PHYSICIAN_IN_ROOM",
    manualIso?: string
  ): Promise<boolean> => {
    const active = currentRoom?.activeCase;
    if (!active || busy) return false;
    setBusy(true);
    const capturedIso = manualIso ?? new Date().toISOString();
    const payload: Record<string, unknown> = { action };
    if (action === "PATIENT_READY") payload.patientReadyAt = capturedIso;
    if (action === "PHYSICIAN_IN_ROOM") payload.physicianInRoomAt = capturedIso;
    const label = action === "PATIENT_READY" ? "Patient Ready" : "Physician in Room";
    try {
      const res = await fetch(`/api/cases/${active.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || `Failed to record ${label}`);
      showToast(`${label} recorded (${formatTimeClock(capturedIso)}) for ${active.caseCode}`);
      await fetchState();
      return true;
    } catch (err) {
      if (isLikelyNetworkError(err)) {
        setIsOnline(false);
        const nextQueue = enqueueOfflineTap({
          label: `${label} (${active.caseCode} · ${formatTimeClock(capturedIso)})`,
          url: `/api/cases/${active.id}`,
          method: "PATCH",
          body: payload,
        });
        setQueuedTaps(nextQueue);
        showToast(`Offline — ${label} (${formatTimeClock(capturedIso)}) queued for sync`);
        return true;
      }
      const msg = err instanceof Error ? err.message : "Update failed";
      if (manualIso) setKeypadError(msg);
      showToast(msg, "error");
      return false;
    } finally {
      setBusy(false);
    }
  };

  // Edit an already-recorded milestone timestamp via the touch keypad
  const handleEditActiveTimestamp = async (
    field:
      | "wheelsInAt"
      | "patientReadyAt"
      | "physicianInRoomAt"
      | "scopeInAt"
      | "scopeOutAt",
    iso: string,
    label: string
  ): Promise<boolean> => {
    const active = currentRoom?.activeCase;
    if (!active || busy) return false;
    setBusy(true);
    try {
      const res = await fetch(`/api/cases/${active.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "ADJUST_TIMES", [field]: iso }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Invalid milestone time");
      showToast(`Updated ${label} to ${formatTimeClock(iso)} for ${active.caseCode}`);
      await fetchState();
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to update time";
      setKeypadError(msg);
      return false;
    } finally {
      setBusy(false);
    }
  };

  // Live complication flag updates during active case
  const handleActiveCaseFlags = async (nextFlags: ComplicationFlags) => {
    const active = currentRoom?.activeCase;
    if (!active || busy) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/cases/${active.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "UPDATE_FLAGS", ...nextFlags }),
      });
      if (!res.ok) {
        const body = await res.json();
        throw new Error(body.error || "Could not save safety flag");
      }
      showToast("Safety flag updated");
      await fetchState();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Save failed", "error");
    } finally {
      setBusy(false);
    }
  };

  // Open Wheels Out Fast-Close Modal (optionally with a manual Wheels Out timestamp)
  const openWheelsOutModal = (overrideWheelsOutIso: string | null = null) => {
    const active = currentRoom?.activeCase;
    if (!active) return;
    setManualWheelsOutIso(overrideWheelsOutIso);
    setCloseModalFlags({
      complicationPneumothorax: active.complicationPneumothorax,
      bleedingNashvilleGrade: active.bleedingNashvilleGrade,
      sedationUnplannedIntubation: active.sedationUnplannedIntubation,
      sedationReversalAgentUsed: active.sedationReversalAgentUsed,
      unplannedEscalationAdmission: active.unplannedEscalationAdmission,
    });
    setCloseModalOpen(true);
  };

  // Open keypad modal for any milestone
  const openTimeKeypad = (target: TimeKeypadTarget) => {
    setKeypadError(null);
    setKeypadTarget(target);
  };

  // Confirm manual time entered on the touch keypad
  const handleKeypadConfirm = async (iso: string) => {
    if (!keypadTarget) return;
    setKeypadError(null);

    if (keypadTarget === "START_WHEELS_IN") {
      if ((data?.physicians.length ?? 0) > 0 && selectedPhysicianId === null) {
        setKeypadTarget(null);
        setUnassignedModalPhysicianId(null);
        setPendingUnassignedWheelsIn({ manualIso: iso });
        return;
      }
      const ok = await handleWheelsIn(iso);
      if (ok) setKeypadTarget(null);
      return;
    }

    const active = currentRoom?.activeCase;
    if (!active) {
      setKeypadTarget(null);
      return;
    }

    if (keypadTarget === "EDIT_WHEELS_IN") {
      const ok = await handleEditActiveTimestamp("wheelsInAt", iso, "Wheels In");
      if (ok) setKeypadTarget(null);
      return;
    }

    if (keypadTarget === "SET_OR_EDIT_PATIENT_READY") {
      const ok = active.patientReadyAt
        ? await handleEditActiveTimestamp("patientReadyAt", iso, "Patient Ready")
        : await handlePreScopeMilestone("PATIENT_READY", iso);
      if (ok) setKeypadTarget(null);
      return;
    }

    if (keypadTarget === "SET_OR_EDIT_PHYSICIAN_IN_ROOM") {
      const ok = active.physicianInRoomAt
        ? await handleEditActiveTimestamp(
            "physicianInRoomAt",
            iso,
            "Physician in Room"
          )
        : await handlePreScopeMilestone("PHYSICIAN_IN_ROOM", iso);
      if (ok) setKeypadTarget(null);
      return;
    }

    if (keypadTarget === "SET_OR_EDIT_SCOPE_IN") {
      const ok = active.scopeInAt
        ? await handleEditActiveTimestamp("scopeInAt", iso, "Scope In")
        : await handleMilestone("SCOPE_IN", iso);
      if (ok) setKeypadTarget(null);
      return;
    }

    if (keypadTarget === "SET_OR_EDIT_SCOPE_OUT") {
      const ok = active.scopeOutAt
        ? await handleEditActiveTimestamp("scopeOutAt", iso, "Scope Out")
        : await handleMilestone("SCOPE_OUT", iso);
      if (ok) setKeypadTarget(null);
      return;
    }

    if (keypadTarget === "SET_WHEELS_OUT") {
      // Validate client-side against earliest preceding milestone before opening close modal
      const minRef = active.scopeOutAt ?? active.scopeInAt ?? active.wheelsInAt;
      if (new Date(iso).getTime() < new Date(minRef).getTime()) {
        setKeypadError(
          `Wheels Out cannot be earlier than ${formatTimeClock(minRef)}`
        );
        return;
      }
      setKeypadTarget(null);
      if (closeModalOpen) {
        setManualWheelsOutIso(iso);
      } else {
        openWheelsOutModal(iso);
      }
    }
  };

  // Confirm Wheels Out & Close Case
  const handleConfirmWheelsOut = async (clearComplications: boolean) => {
    const active = currentRoom?.activeCase;
    if (!active || busy) return;
    const isLateFirstCase =
      data &&
      evaluateCaseFcots(
        active,
        data.settings.defaultFirstCaseTime,
        data.settings.fcotsMilestone,
        data.settings.fcotsGraceMinutes
      ) === "LATE";
    if (
      isLateFirstCase &&
      (data?.delayReasons.length ?? 0) > 0 &&
      !active.delayReasonId
    ) {
      showToast(
        "Select an FCOT delay reason before completing this late first case",
        "error"
      );
      return;
    }
    setBusy(true);
    try {
      const flagsToSend: ComplicationFlags = clearComplications
        ? {
            complicationPneumothorax: false,
            bleedingNashvilleGrade: null,
            sedationUnplannedIntubation: false,
            sedationReversalAgentUsed: false,
            unplannedEscalationAdmission: false,
          }
        : closeModalFlags;

      const payload: Record<string, unknown> = {
        action: "WHEELS_OUT",
        ...flagsToSend,
      };
      if (manualWheelsOutIso) {
        payload.wheelsOutAt = manualWheelsOutIso;
      }

      const res = await fetch(`/api/cases/${active.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Could not complete case");

      setCloseModalOpen(false);
      setManualWheelsOutIso(null);
      setLastUndo({
        kind: "UNDO_STEP",
        caseId: active.id,
        label: `Wheels Out (${active.caseCode})`,
      });
      showToast(`Case ${active.caseCode} completed — Turnover timer started`);
      await fetchState();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Completion failed", "error");
    } finally {
      setBusy(false);
    }
  };

  // End Room Day / Reopen Room
  const handleToggleRoomDay = async (reopen: boolean) => {
    if (!currentRoom || busy) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/rooms/${currentRoom.id}/end-day`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reopen }),
      });
      if (!res.ok) throw new Error("Failed to update room status");
      showToast(
        reopen
          ? `${currentRoom.name} reopened for cases`
          : `${currentRoom.name} marked End of Day — Turnover timer stopped`
      );
      await fetchState();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Error updating room", "error");
    } finally {
      setBusy(false);
    }
  };

  // Start / End Staff Break (pauses turnover timer and excludes break gap from turnover metrics)
  const handleToggleRoomBreak = async (endBreak: boolean) => {
    if (!currentRoom || busy) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/rooms/${currentRoom.id}/break`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ endBreak }),
      });
      if (!res.ok) throw new Error("Failed to update room break status");
      showToast(
        endBreak
          ? `${currentRoom.name} break ended — turnover excluded for next case`
          : `${currentRoom.name} on staff break — turnover paused & excluded`
      );
      await fetchState();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Error updating break", "error");
    } finally {
      setBusy(false);
    }
  };

  // Same-Day Cancellation
  const handleLogCancellation = async (
    reasonId: string,
    complexityTierId: string | null
  ) => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/cancellations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reasonId, complexityTierId }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Failed to log cancellation");
      setCancelModalOpen(false);
      setLastUndo({
        kind: "DELETE_CANCELLATION",
        cancellationId: body.id,
        label: `Cancellation (${body.reason?.label ?? "Logged"})`,
      });
      showToast(`Same-day cancellation logged: ${body.reason?.label}`);
      await fetchState();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Error logging cancellation", "error");
    } finally {
      setBusy(false);
    }
  };

  // Undo Last Tap
  const handleUndo = async () => {
    if (!lastUndo || busy) return;
    setBusy(true);
    try {
      let res: Response;
      if (lastUndo.kind === "DELETE_CASE") {
        res = await fetch(`/api/cases/${lastUndo.caseId}`, { method: "DELETE" });
      } else if (lastUndo.kind === "UNDO_STEP") {
        res = await fetch(`/api/cases/${lastUndo.caseId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "UNDO_STEP" }),
        });
      } else {
        res = await fetch(`/api/cancellations/${lastUndo.cancellationId}`, {
          method: "DELETE",
        });
      }
      if (!res.ok) {
        const body = await res.json();
        throw new Error(body.error || "Could not undo action");
      }
      showToast(`Undid: ${lastUndo.label}`);
      setLastUndo(null);
      await fetchState();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Undo failed", "error");
    } finally {
      setBusy(false);
    }
  };

  // Recent cases timestamp adjustments
  const handleAdjustCaseTime = async (
    caseItem: ProcedureCaseDto,
    field:
      | "wheelsInAt"
      | "patientReadyAt"
      | "physicianInRoomAt"
      | "scopeInAt"
      | "scopeOutAt"
      | "wheelsOutAt",
    deltaMinutes: number
  ) => {
    const currentVal = caseItem[field];
    if (!currentVal || busy) return;
    setBusy(true);
    try {
      const nextIso = new Date(
        new Date(currentVal).getTime() + deltaMinutes * 60000
      ).toISOString();
      const res = await fetch(`/api/cases/${caseItem.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "ADJUST_TIMES", [field]: nextIso }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Time adjustment rejected");
      showToast(`Updated ${caseItem.caseCode} timestamp`);
      await fetchState();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Adjustment failed", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleRetroFlags = async (caseId: string, flags: ComplicationFlags) => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/cases/${caseId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "UPDATE_FLAGS", ...flags }),
      });
      if (!res.ok) throw new Error("Failed to update flags");
      showToast("Retroactive safety flag saved");
      await fetchState();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Save failed", "error");
    } finally {
      setBusy(false);
    }
  };

  if (loading || !data) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f3f6fa] text-slate-600 font-semibold">
        Loading Live Room Logger...
      </div>
    );
  }

  const activeCase = currentRoom?.activeCase ?? null;
  const activeFlags: ComplicationFlags | null = activeCase
    ? {
        complicationPneumothorax: activeCase.complicationPneumothorax,
        bleedingNashvilleGrade: activeCase.bleedingNashvilleGrade,
        sedationUnplannedIntubation: activeCase.sedationUnplannedIntubation,
        sedationReversalAgentUsed: activeCase.sedationReversalAgentUsed,
        unplannedEscalationAdmission: activeCase.unplannedEscalationAdmission,
      }
    : null;

  // Compute live block progress when scope is active or completed
  let scopeElapsedMinutes = 0;
  let blockProgressPct = 0;
  let progressTone: "normal" | "amber" | "red" = "normal";
  if (activeCase?.scopeInAt) {
    const endMs = activeCase.scopeOutAt
      ? new Date(activeCase.scopeOutAt).getTime()
      : nowMs;
    scopeElapsedMinutes = Math.max(
      0,
      (endMs - new Date(activeCase.scopeInAt).getTime()) / 60000
    );
    blockProgressPct = (scopeElapsedMinutes / Math.max(1, activeCase.scheduledBlockMinutes)) * 100;
    if (blockProgressPct > 100) progressTone = "red";
    else if (blockProgressPct >= 85) progressTone = "amber";
  }

  const liveFcotsResult = activeCase
    ? evaluateCaseFcots(
        activeCase,
        data.settings.defaultFirstCaseTime,
        data.settings.fcotsMilestone,
        data.settings.fcotsGraceMinutes
      )
    : null;

  const fcotsDelayReasonRequired = Boolean(
    activeCase &&
      liveFcotsResult === "LATE" &&
      data.delayReasons.length > 0 &&
      !activeCase.delayReasonId
  );

  const modalFlagCount = countFlaggedComplications(closeModalFlags);
  const scopeInUnlocked = Boolean(
    activeCase?.patientReadyAt && activeCase?.physicianInRoomAt
  );
  const missingScopeInPrereqs = activeCase
    ? [
        !activeCase.patientReadyAt ? "Patient Ready" : null,
        !activeCase.physicianInRoomAt ? "Physician in Room" : null,
      ].filter((v): v is string => Boolean(v))
    : [];

  return (
    <div className="min-h-screen bg-[#f3f6fa] text-slate-900 flex flex-col">
      {/* Compact Single-Row Top Bar */}
      <header className="bg-slate-900 text-white px-4 lg:px-6 py-2 shadow-sm sticky top-0 z-30">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <Link
              href="/"
              className="w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 flex items-center justify-center text-slate-200 shrink-0"
              aria-label="Back to home launchpad"
            >
              <Home className="w-4 h-4" />
            </Link>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <Activity className="w-4 h-4 text-teal-400 shrink-0" />
                <h1 className="text-base font-extrabold tracking-tight truncate">
                  {data.settings.suiteName}
                </h1>
              </div>
              <p className="text-xs text-slate-300 font-mono tabular-nums leading-tight">
                <span>{data.operationalDate}</span>
                <span className="text-slate-500 mx-1.5">·</span>
                <span id="logger-live-clock" className="font-bold text-teal-300">
                  {formatMilitaryTimeWithSeconds(nowMs)}
                </span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {lastUndo && (
              <button
                id="btn-undo-last-tap"
                type="button"
                disabled={busy}
                onClick={handleUndo}
                className="h-10 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 shadow-sm max-w-[200px]"
              >
                <Undo2 className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Undo: {lastUndo.label}</span>
              </button>
            )}

            <button
              id="btn-log-cancellation"
              type="button"
              onClick={() => setCancelModalOpen(true)}
              className="h-10 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs flex items-center gap-1.5 border border-slate-700 hover:border-rose-400/50 transition-colors"
            >
              <CalendarX2 className="w-4 h-4 text-rose-400 shrink-0" />
              <span className="hidden sm:inline">Cancel / No-Show</span>
            </button>

            <button
              id="btn-recent-cases"
              type="button"
              onClick={() => setRecentDrawerOpen(true)}
              className="h-10 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold text-xs flex items-center gap-1.5 border border-slate-700 tabular-nums"
            >
              <History className="w-4 h-4 text-teal-300 shrink-0" />
              <span>Today · {data.recentCasesToday.length}</span>
            </button>

            {/* Secondary Navigation & Room Lock Dropdown */}
            <div ref={headerMenuRef} className="relative">
              <button
                id="btn-logger-header-menu"
                type="button"
                aria-expanded={headerMenuOpen}
                aria-haspopup="menu"
                onClick={() => setHeaderMenuOpen((v) => !v)}
                className={`h-10 px-3 rounded-xl font-semibold text-xs flex items-center gap-1.5 border transition-colors ${
                  lockedRoomId
                    ? "bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border-amber-400/50"
                    : "bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700"
                }`}
              >
                {lockedRoomId ? (
                  <Lock className="w-3.5 h-3.5 text-amber-300" />
                ) : (
                  <Menu className="w-4 h-4 text-slate-300" />
                )}
                <span className="hidden sm:inline">Menu</span>
              </button>

              {headerMenuOpen && (
                <div
                  id="logger-header-menu-popover"
                  role="menu"
                  className="absolute right-0 mt-2 w-56 rounded-2xl bg-white text-slate-900 shadow-xl border border-slate-200 py-1.5 z-50"
                >
                  {lockedRoomId && currentRoom ? (
                    <button
                      id="btn-unlock-room"
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setHeaderMenuOpen(false);
                        handleRequestUnlockRoom();
                      }}
                      className="w-full px-3.5 py-2.5 text-left text-xs font-bold text-amber-900 hover:bg-amber-50 flex items-center gap-2.5"
                    >
                      <Lock className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>Unlock {currentRoom.name}</span>
                    </button>
                  ) : currentRoom ? (
                    <button
                      id="btn-lock-room"
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setHeaderMenuOpen(false);
                        handleLockCurrentRoom();
                      }}
                      className="w-full px-3.5 py-2.5 text-left text-xs font-bold text-slate-800 hover:bg-slate-100 flex items-center gap-2.5"
                    >
                      <Unlock className="w-4 h-4 text-slate-500 shrink-0" />
                      <span>Lock Tablet to {currentRoom.name}</span>
                    </button>
                  ) : null}

                  <div className="my-1 border-t border-slate-100" />

                  <Link
                    href="/live"
                    role="menuitem"
                    onClick={() => setHeaderMenuOpen(false)}
                    className="w-full px-3.5 py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-100 flex items-center gap-2.5"
                  >
                    <Radio className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Live Board</span>
                  </Link>
                  <Link
                    href="/report-card"
                    role="menuitem"
                    onClick={() => setHeaderMenuOpen(false)}
                    className="w-full px-3.5 py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-100 flex items-center gap-2.5"
                  >
                    <Monitor className="w-4 h-4 text-sky-600 shrink-0" />
                    <span>TV Report Card</span>
                  </Link>
                  <Link
                    href="/settings"
                    role="menuitem"
                    onClick={() => setHeaderMenuOpen(false)}
                    className="w-full px-3.5 py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-100 flex items-center gap-2.5"
                  >
                    <Settings className="w-4 h-4 text-slate-600 shrink-0" />
                    <span>Admin Settings</span>
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Instant Visual Confirmation Toast */}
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
            <CheckCircle2 className="w-5 h-5 text-teal-300 shrink-0" />
            <span>{toast.text}</span>
          </div>
        </div>
      )}

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 lg:px-6 py-5 space-y-5">
        {/* Offline Tap Queue Banner */}
        {(!isOnline || queuedTaps.length > 0) && (
          <div
            id="offline-queue-banner"
            className="rounded-2xl bg-amber-50 border-2 border-amber-400 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 shadow-xs"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0">
                <WifiOff className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm font-extrabold text-amber-950">
                  {!isOnline
                    ? "Offline Mode — Taps are buffered locally with exact timestamps"
                    : `${queuedTaps.length} Offline Tap${queuedTaps.length === 1 ? "" : "s"} Ready to Sync`}
                </p>
                <p className="text-xs text-amber-800">
                  {queuedTaps.length > 0
                    ? `Queued (${queuedTaps.length}): ${queuedTaps
                        .slice(0, 3)
                        .map((q) => q.label)
                        .join(" · ")}${queuedTaps.length > 3 ? " …" : ""}`
                    : "Reconnecting automatically when suite Wi-Fi returns."}
                </p>
              </div>
            </div>
            {queuedTaps.length > 0 && (
              <button
                id="btn-sync-offline-queue"
                type="button"
                disabled={syncingQueue}
                onClick={() => void handleSyncOfflineQueue()}
                className="min-h-[44px] px-4 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-bold text-sm inline-flex items-center gap-2"
              >
                <RefreshCw
                  className={`w-4 h-4 ${syncingQueue ? "animate-spin" : ""}`}
                />
                {syncingQueue ? "Syncing..." : `Sync Now (${queuedTaps.length})`}
              </button>
            )}
          </div>
        )}

        {/* Room Switcher Bar (Oversized Gloved-Hand Pills — Single Locked Banner when Room-Locked) */}
        <section aria-label="Procedure room switcher">
          {lockedRoomId && currentRoom ? (
            <div
              id="room-locked-banner"
              className="rounded-2xl bg-white border-2 border-slate-900 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 shadow-sm"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-slate-900 text-amber-300 flex items-center justify-center shrink-0">
                  <Lock className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-lg font-extrabold text-slate-900 leading-tight">
                    {currentRoom.name} · Room-Locked Tablet
                  </div>
                  <div className="text-xs text-slate-500 tabular-nums">
                    {currentRoom.completedTodayCount} done today
                    {currentRoom.activeCase
                      ? ` · Active: ${currentRoom.activeCase.caseCode}`
                      : ""}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={handleRequestUnlockRoom}
                className="min-h-[44px] px-4 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 font-bold text-xs inline-flex items-center gap-1.5"
              >
                <Unlock className="w-3.5 h-3.5" />
                Unlock Rooms
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {data.rooms.map((room) => {
                const isSelected = currentRoom?.id === room.id;
                const badgeStyles: Record<RoomStateDto["liveStatus"], string> = {
                  IDLE: "bg-slate-100 text-slate-700 border-slate-200",
                  IN_ROOM: "bg-sky-100 text-sky-900 border-sky-300",
                  SCOPE_ACTIVE: "bg-teal-100 text-teal-900 border-teal-300",
                  SCOPE_OUT: "bg-indigo-100 text-indigo-900 border-indigo-300",
                  TURNOVER: "bg-amber-100 text-amber-900 border-amber-300",
                  ON_BREAK: "bg-sky-100 text-sky-900 border-sky-300",
                  DAY_ENDED: "bg-slate-200 text-slate-600 border-slate-300",
                };
                const statusLabel: Record<RoomStateDto["liveStatus"], string> = {
                  IDLE: "Idle",
                  IN_ROOM: "In Room",
                  SCOPE_ACTIVE: "Scope Active",
                  SCOPE_OUT: "Scope Out",
                  TURNOVER: "Turnover",
                  ON_BREAK: "On Break",
                  DAY_ENDED: "Day Ended",
                };

                let liveClockText: string | null = null;
                if (room.activeCase) {
                  const refIso =
                    room.liveStatus === "SCOPE_ACTIVE" && room.activeCase.scopeInAt
                      ? room.activeCase.scopeInAt
                      : room.activeCase.wheelsInAt;
                  liveClockText = formatElapsedMMSS(refIso, nowMs);
                } else if (room.liveStatus === "ON_BREAK" && room.breakStartedAt) {
                  liveClockText = formatElapsedMMSS(room.breakStartedAt, nowMs);
                } else if (room.liveStatus === "TURNOVER" && room.lastCompletedAt) {
                  liveClockText = formatElapsedMMSS(room.lastCompletedAt, nowMs);
                }

                return (
                  <button
                    key={room.id}
                    id={`room-tab-${room.id}`}
                    type="button"
                    onClick={() => {
                      setSelectedRoomId(room.id);
                      setShowFcotsOverride(false);
                      setFcotsOverrideTime(null);
                    }}
                    className={`touch-btn rounded-2xl border-2 px-5 py-3.5 text-left flex items-center justify-between gap-3 ${
                      isSelected
                        ? "bg-white border-slate-900 shadow-md ring-2 ring-slate-900/10"
                        : "bg-white/75 border-slate-200 hover:border-slate-300 text-slate-700"
                    }`}
                  >
                    <div>
                      <div className="text-lg font-extrabold text-slate-900 leading-tight">
                        {room.name}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                        {room.completedTodayCount} done today
                        {room.activeCase ? ` · ${room.activeCase.caseCode}` : ""}
                      </div>
                    </div>
                    <div className="text-right">
                      <span
                        className={`inline-block text-xs font-bold uppercase tracking-wide px-2.5 py-1 rounded-lg border ${
                          badgeStyles[room.liveStatus]
                        }`}
                      >
                        {statusLabel[room.liveStatus]}
                      </span>
                      {liveClockText && (
                        <div className="font-mono font-bold text-sm text-slate-800 mt-1 tabular-nums">
                          {liveClockText}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Main Room Workspace */}
        {currentRoom && !activeCase && (
          <section className="space-y-5">
            {/* Turnover Timer Banner OR Staff Break Banner OR End of Day Banner */}
            {currentRoom.liveStatus === "TURNOVER" && currentRoom.lastCompletedAt && (
              <div
                id="turnover-timer-banner"
                className="rounded-3xl bg-amber-50 border-2 border-amber-300 px-6 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 shadow-xs"
              >
                <div className="flex items-center gap-4">
                  <div className="w-14 h-14 rounded-2xl bg-amber-500 text-white flex items-center justify-center shrink-0">
                    <Timer className="w-7 h-7" />
                  </div>
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-amber-800">
                      Room Turnover In Progress · {currentRoom.name}
                    </p>
                    <div className="flex flex-wrap items-baseline gap-3">
                      <span
                        id="live-turnover-clock"
                        className="font-mono text-4xl font-extrabold text-amber-950 tabular-nums"
                      >
                        {formatElapsedMMSS(currentRoom.lastCompletedAt, nowMs)}
                      </span>
                      <span className="text-sm font-semibold text-amber-800">
                        {currentRoom.breakExcludedTurnover
                          ? "Break logged — gap excluded from turnover metrics"
                          : `Target ≤ ${data.settings.metricGoals.turnoverMinutes.target}m`}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    id="btn-start-room-break"
                    type="button"
                    disabled={busy}
                    onClick={() => handleToggleRoomBreak(false)}
                    className="touch-btn px-5 rounded-2xl bg-sky-50 border-2 border-sky-400 hover:bg-sky-100 text-sky-950 font-bold text-sm flex items-center justify-center gap-2"
                  >
                    <Coffee className="w-5 h-5 text-sky-700" />
                    Break
                  </button>
                  <button
                    id="btn-end-room-day"
                    type="button"
                    disabled={busy}
                    onClick={() => handleToggleRoomDay(false)}
                    className="touch-btn px-5 rounded-2xl bg-white border-2 border-amber-400 hover:bg-amber-100 text-amber-950 font-bold text-sm flex items-center justify-center gap-2"
                  >
                    <Power className="w-5 h-5" />
                    End Room Day
                  </button>
                </div>
              </div>
            )}

            {currentRoom.liveStatus === "ON_BREAK" && currentRoom.breakStartedAt && (
              <div
                id="room-break-banner"
                className="rounded-3xl bg-sky-50 border-2 border-sky-300 px-6 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 shadow-xs"
              >
                <div className="flex items-center gap-4">
                  <div className="w-14 h-14 rounded-2xl bg-sky-600 text-white flex items-center justify-center shrink-0">
                    <Coffee className="w-7 h-7" />
                  </div>
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-sky-800">
                      Staff Break In Progress · {currentRoom.name}
                    </p>
                    <div className="flex flex-wrap items-baseline gap-3">
                      <span
                        id="live-break-clock"
                        className="font-mono text-4xl font-extrabold text-sky-950 tabular-nums"
                      >
                        {formatElapsedMMSS(currentRoom.breakStartedAt, nowMs)}
                      </span>
                      <span className="text-sm font-semibold text-sky-800">
                        Turnover paused — excluded from turnover metrics
                      </span>
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    id="btn-end-room-break"
                    type="button"
                    disabled={busy}
                    onClick={() => handleToggleRoomBreak(true)}
                    className="touch-btn px-5 rounded-2xl bg-sky-700 hover:bg-sky-600 text-white font-bold text-sm flex items-center justify-center gap-2"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    End Break
                  </button>
                  <button
                    id="btn-end-room-day"
                    type="button"
                    disabled={busy}
                    onClick={() => handleToggleRoomDay(false)}
                    className="touch-btn px-5 rounded-2xl bg-white border-2 border-sky-300 hover:bg-sky-100 text-sky-950 font-bold text-sm flex items-center justify-center gap-2"
                  >
                    <Power className="w-5 h-5" />
                    End Room Day
                  </button>
                </div>
              </div>
            )}

            {currentRoom.liveStatus === "DAY_ENDED" && (
              <div className="rounded-3xl bg-slate-200/80 border-2 border-slate-300 px-6 py-4 flex items-center justify-between gap-4">
                <div>
                  <p className="font-bold text-slate-900">
                    {currentRoom.name} marked End of Day
                  </p>
                  <p className="text-xs text-slate-600">
                    Turnover timer paused. Starting a new case will automatically reopen the room.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleToggleRoomDay(true)}
                  className="touch-btn px-5 rounded-2xl bg-white border-2 border-slate-300 font-bold text-sm text-slate-800 flex items-center gap-2"
                >
                  <RotateCcw className="w-4 h-4" />
                  Reopen
                </button>
              </div>
            )}

            {currentRoom.nextIsFirstCase && (
              <div
                id="fcots-eligible-banner"
                className="rounded-3xl bg-sky-50 border-2 border-sky-200 px-6 py-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-sky-700 text-white font-bold text-sm tabular-nums">
                      <Clock className="w-4 h-4" />
                      FCOTS Eligible — Target{" "}
                      {fcotsOverrideTime ?? data.settings.defaultFirstCaseTime}
                    </span>
                    <span className="text-sm font-medium text-sky-900">
                      First Case of the Day in {currentRoom.name}
                    </span>
                  </div>
                  <button
                    id="btn-fcots-override-toggle"
                    type="button"
                    onClick={() => setShowFcotsOverride((v) => !v)}
                    className="min-h-[48px] px-4 rounded-xl bg-white border-2 border-sky-300 hover:bg-sky-100 text-sky-900 font-bold text-sm"
                  >
                    {fcotsOverrideTime
                      ? `Override: ${fcotsOverrideTime} (Edit)`
                      : "Override FCOT Target Time"}
                  </button>
                </div>

                {showFcotsOverride && (
                  <div className="pt-2 border-t border-sky-200 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setFcotsOverrideTime(null)}
                      className={`min-h-[48px] px-3.5 rounded-xl border-2 text-sm font-bold ${
                        fcotsOverrideTime === null
                          ? "bg-sky-700 border-sky-700 text-white"
                          : "bg-white border-sky-200 text-sky-900"
                      }`}
                    >
                      Default ({data.settings.defaultFirstCaseTime})
                    </button>
                    {FCOTS_PRESETS.map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setFcotsOverrideTime(t)}
                        className={`min-h-[48px] px-3.5 rounded-xl border-2 font-mono text-sm font-bold tabular-nums ${
                          fcotsOverrideTime === t
                            ? "bg-sky-700 border-sky-700 text-white"
                            : "bg-white border-sky-200 text-sky-900"
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() =>
                        setFcotsOverrideTime(
                          shiftHHMM(
                            fcotsOverrideTime ?? data.settings.defaultFirstCaseTime,
                            15
                          )
                        )
                      }
                      className="min-h-[48px] px-3.5 rounded-xl bg-sky-100 border-2 border-sky-300 text-sky-950 font-bold text-sm"
                    >
                      +15m
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Start Case Panel: Procedure Complexity + Block Override + Step 1 Wheels In */}
            <div className="bg-white rounded-3xl border border-slate-200/90 p-5 md:p-6 shadow-sm space-y-6">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">
                    1. Select Procedure Complexity
                  </h2>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  {data.complexityTiers.map((tier) => {
                    const isSelected = selectedTier?.id === tier.id;
                    const defaultSedLabel = formatAnesthesiaShortLabel(
                      tier.defaultAnesthesiaType
                    );
                    return (
                      <button
                        key={tier.id}
                        id={`tier-btn-${tier.id}`}
                        type="button"
                        onClick={() => handleSelectTier(tier.id)}
                        className={`touch-btn rounded-2xl border-2 p-4 text-left flex flex-col justify-between min-h-[88px] ${
                          isSelected
                            ? "bg-slate-900 border-slate-900 text-white shadow-md"
                            : "bg-slate-50/80 border-slate-200 hover:border-slate-400 text-slate-900"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className="w-4 h-4 rounded-full shrink-0 border border-white/40"
                            style={{ backgroundColor: tier.colorHex }}
                          />
                          <div className="flex items-center gap-1">
                            <span
                              className={`text-[11px] font-bold px-1.5 py-0.5 rounded-md ${
                                isSelected
                                  ? "bg-teal-400/20 text-teal-200"
                                  : "bg-teal-50 border border-teal-200 text-teal-800"
                              }`}
                            >
                              {defaultSedLabel}
                            </span>
                            <span
                              className={`text-xs font-mono font-bold px-2 py-0.5 rounded-md tabular-nums ${
                                isSelected
                                  ? "bg-white/15 text-white"
                                  : "bg-white border border-slate-200 text-slate-700"
                              }`}
                            >
                              {tier.defaultBlockMinutes}m
                            </span>
                          </div>
                        </div>
                        <div className="mt-3 font-extrabold text-xl tracking-tight leading-none">
                          {tier.name}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2. Attending Physician (1-Tap Alphabetical Selector) */}
              {data.physicians.length > 0 && (
                <div>
                  <div className="flex items-center justify-between mb-2.5">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                      <UserCheck className="w-4 h-4 text-sky-700" />
                      2. Attending Physician in {currentRoom.name}
                    </h3>
                    <span className="text-xs font-bold text-slate-700">
                      {selectedPhysician ? selectedPhysician.name : "Optional / Unassigned"}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      id="physician-btn-none"
                      type="button"
                      onClick={() => handleSelectRoomPhysician(null)}
                      className={`min-h-[52px] px-4 rounded-xl border-2 text-sm font-bold transition-colors ${
                        selectedPhysicianId === null
                          ? "bg-slate-800 border-slate-800 text-white"
                          : "bg-white border-slate-200 hover:border-slate-400 text-slate-600"
                      }`}
                    >
                      Unassigned
                    </button>
                    {data.physicians.map((phy) => {
                      const active = selectedPhysicianId === phy.id;
                      return (
                        <button
                          key={phy.id}
                          id={`physician-btn-${phy.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
                          type="button"
                          onClick={() => handleSelectRoomPhysician(phy.id)}
                          className={`min-h-[52px] px-4 rounded-xl border-2 text-sm font-bold transition-colors ${
                            active
                              ? "bg-sky-700 border-sky-700 text-white shadow-xs"
                              : "bg-white border-slate-200 hover:border-slate-400 text-slate-900"
                          }`}
                        >
                          {phy.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 3. Case Context Pills */}
              <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    3. Case Context
                  </h3>
                  <span className="text-xs font-semibold text-slate-600">
                    {PATIENT_CLASS_OPTIONS.find((o) => o.value === selectedPatientClass)?.label}
                    {selectedIsAddOn ? " · Add-on" : " · Scheduled"} ·{" "}
                    {ANESTHESIA_TYPE_OPTIONS.find((o) => o.value === selectedAnesthesiaType)?.shortLabel}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  {/* Patient Class */}
                  <div className="flex items-center gap-1.5" role="group" aria-label="Patient class">
                    {PATIENT_CLASS_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        id={`ctx-class-${opt.value.toLowerCase()}`}
                        type="button"
                        onClick={() => setSelectedPatientClass(opt.value)}
                        className={`min-h-[46px] px-3.5 rounded-xl border-2 text-xs font-bold transition-colors ${
                          selectedPatientClass === opt.value
                            ? "bg-indigo-700 border-indigo-700 text-white"
                            : "bg-white border-slate-200 hover:border-slate-400 text-slate-800"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  <span className="hidden sm:inline-block w-px h-7 bg-slate-300" />

                  {/* Scheduled vs Add-on */}
                  <div className="flex items-center gap-1.5" role="group" aria-label="Scheduling type">
                    <button
                      id="ctx-scheduled-btn"
                      type="button"
                      onClick={() => setSelectedIsAddOn(false)}
                      className={`min-h-[46px] px-3.5 rounded-xl border-2 text-xs font-bold transition-colors ${
                        !selectedIsAddOn
                          ? "bg-slate-800 border-slate-800 text-white"
                          : "bg-white border-slate-200 hover:border-slate-400 text-slate-800"
                      }`}
                    >
                      Scheduled
                    </button>
                    <button
                      id="ctx-addon-btn"
                      type="button"
                      onClick={() => setSelectedIsAddOn(true)}
                      className={`min-h-[46px] px-3.5 rounded-xl border-2 text-xs font-bold transition-colors ${
                        selectedIsAddOn
                          ? "bg-amber-600 border-amber-600 text-white"
                          : "bg-white border-slate-200 hover:border-slate-400 text-slate-800"
                      }`}
                    >
                      Add-on
                    </button>
                  </div>

                  <span className="hidden sm:inline-block w-px h-7 bg-slate-300" />

                  {/* Anesthesia Type */}
                  <div className="flex items-center gap-1.5" role="group" aria-label="Anesthesia type">
                    {ANESTHESIA_TYPE_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        id={`ctx-anes-${opt.value.toLowerCase()}`}
                        type="button"
                        onClick={() => setSelectedAnesthesiaType(opt.value)}
                        className={`min-h-[46px] px-3.5 rounded-xl border-2 text-xs font-bold transition-colors ${
                          selectedAnesthesiaType === opt.value
                            ? "bg-teal-700 border-teal-700 text-white"
                            : "bg-white border-slate-200 hover:border-slate-400 text-slate-800"
                        }`}
                      >
                        {opt.shortLabel}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Giant Step 1: Wheels In CTA + Manual Time Keypad Option */}
              <div className="pt-2 flex flex-col sm:flex-row gap-3">
                <button
                  id="btn-step-wheels-in"
                  type="button"
                  disabled={busy || !selectedTier}
                  onClick={() => requestWheelsIn()}
                  className="touch-btn flex-1 min-h-[88px] rounded-2xl bg-sky-700 hover:bg-sky-600 disabled:opacity-50 text-white px-6 py-5 shadow-md flex items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-4 text-left">
                    <div className="w-13 h-13 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
                      <Play className="w-7 h-7 fill-current" />
                    </div>
                    <div>
                      <div className="text-xs font-bold uppercase tracking-widest text-sky-200">
                        Step 1 · Start Case in {currentRoom.name}
                      </div>
                      <div className="text-2xl md:text-3xl font-extrabold tracking-tight">
                        WHEELS IN
                      </div>
                    </div>
                  </div>
                  <div className="text-right hidden sm:block">
                    <div className="text-base font-bold">
                      {selectedTier?.name}
                      {selectedPhysician ? ` · ${selectedPhysician.name}` : ""}
                    </div>
                    <div className="text-xs text-sky-200 font-mono tabular-nums">
                      Block: {effectiveBlockMinutes} min
                    </div>
                  </div>
                </button>

                <button
                  id="btn-manual-wheels-in"
                  type="button"
                  disabled={busy || !selectedTier}
                  onClick={() => openTimeKeypad("START_WHEELS_IN")}
                  className="touch-btn sm:w-48 min-h-[88px] rounded-2xl bg-slate-100 hover:bg-slate-200 border-2 border-slate-300 disabled:opacity-50 text-slate-900 px-4 py-3 font-bold flex flex-col items-center justify-center gap-1"
                >
                  <div className="flex items-center gap-1.5 text-sky-800 text-xs font-extrabold uppercase tracking-wide">
                    <Pencil className="w-4 h-4" />
                    Keypad
                  </div>
                  <span className="text-sm font-extrabold leading-tight text-center">
                    Manual Wheels In
                  </span>
                </button>
              </div>
            </div>
          </section>
        )}

        {/* Active Case State Machine */}
        {currentRoom && activeCase && activeFlags && (
          <section className="space-y-5">
            {/* Case Status Header + Live Timers + Block Progress */}
            <div className="bg-white rounded-3xl border border-slate-200/90 p-5 md:p-6 shadow-sm space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <span
                    className="w-4 h-12 rounded-full shrink-0"
                    style={{ backgroundColor: activeCase.complexityTier.colorHex }}
                  />
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-2xl font-extrabold text-slate-900">
                        {activeCase.caseCode}
                      </span>
                      <span className="px-3 py-1 rounded-lg bg-slate-900 text-white text-sm font-bold">
                        {activeCase.complexityTier.name} · {activeCase.scheduledBlockMinutes}m block
                      </span>
                      <button
                        id="btn-active-physician-toggle"
                        type="button"
                        onClick={() => setShowActivePhysicianPicker((v) => !v)}
                        className="px-3 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 border border-sky-300 text-sky-900 text-sm font-bold inline-flex items-center gap-1.5"
                      >
                        <UserCheck className="w-4 h-4 text-sky-700" />
                        {activeCase.physician ? activeCase.physician.name : "Assign Physician"}
                      </button>
                      <button
                        id="btn-active-context-toggle"
                        type="button"
                        onClick={() => setShowActiveContextPicker((v) => !v)}
                        className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-900 text-xs font-bold inline-flex items-center gap-1.5"
                      >
                        {activeCase.patientClass === "INPATIENT" ? "IP" : "OP"}
                        {activeCase.isAddOn ? " · Add-On" : ""} ·{" "}
                        {formatAnesthesiaShortLabel(activeCase.anesthesiaType)}
                      </button>
                      <button
                        id="btn-active-delay-toggle"
                        type="button"
                        onClick={() => setShowManualDelayPicker((v) => !v)}
                        className={`px-2.5 py-1 rounded-lg border text-xs font-bold inline-flex items-center gap-1 ${
                          activeCase.delayReason
                            ? "bg-rose-50 border-rose-300 text-rose-900"
                            : "bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-600"
                        }`}
                      >
                        <AlertTriangle className="w-3.5 h-3.5" />
                        {activeCase.delayReason
                          ? `Delay: ${activeCase.delayReason.label}`
                          : "Tag Delay"}
                      </button>
                      {liveFcotsResult === "ON_TIME" && (
                        <span className="px-3 py-1 rounded-lg bg-emerald-100 text-emerald-900 border border-emerald-300 text-xs font-bold uppercase">
                          FCOTS On Time
                        </span>
                      )}
                      {liveFcotsResult === "LATE" && (
                        <span className="px-3 py-1 rounded-lg bg-rose-100 text-rose-900 border border-rose-300 text-xs font-bold uppercase">
                          FCOTS Late
                        </span>
                      )}
                      {liveFcotsResult === "PENDING" && (
                        <span className="px-3 py-1 rounded-lg bg-sky-100 text-sky-900 border border-sky-300 text-xs font-bold uppercase">
                          FCOTS Pending Scope In
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-1 tabular-nums">
                      {currentRoom.name} · Wheels In {formatTimeClock(activeCase.wheelsInAt)}
                      {activeCase.scopeInAt
                        ? ` · Scope In ${formatTimeClock(activeCase.scopeInAt)}`
                        : ""}
                      {activeCase.scopeOutAt
                        ? ` · Scope Out ${formatTimeClock(activeCase.scopeOutAt)}`
                        : ""}
                    </p>
                  </div>
                </div>

                {/* Live Elapsed Timers */}
                <div className="flex items-center gap-4">
                  <div className="rounded-2xl bg-slate-50 border border-slate-200 px-4 py-2.5 text-right min-w-[132px]">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      In Room
                    </div>
                    <div className="font-mono text-2xl font-extrabold text-slate-900 tabular-nums">
                      {formatElapsedMMSS(activeCase.wheelsInAt, nowMs)}
                    </div>
                  </div>
                  <div
                    className={`rounded-2xl border px-4 py-2.5 text-right min-w-[156px] ${
                      progressTone === "red"
                        ? "bg-rose-50 border-rose-300 text-rose-950"
                        : progressTone === "amber"
                        ? "bg-amber-50 border-amber-300 text-amber-950"
                        : "bg-teal-50 border-teal-200 text-teal-950"
                    }`}
                  >
                    <div className="text-[11px] font-bold uppercase tracking-wider opacity-75">
                      {activeCase.scopeOutAt ? "Scope Duration (Locked)" : "Scope Elapsed"}
                    </div>
                    <div className="font-mono text-2xl font-extrabold tabular-nums">
                      {activeCase.scopeInAt
                        ? formatElapsedMMSS(
                            activeCase.scopeInAt,
                            nowMs,
                            activeCase.scopeOutAt
                          )
                        : "00:00"}
                    </div>
                  </div>
                </div>
              </div>

              {/* Quick 1-Tap Physician Switcher Strip during Active Case */}
              {showActivePhysicianPicker && data.physicians.length > 0 && (
                <div className="rounded-2xl bg-sky-50/80 border border-sky-200 p-3.5 flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-sky-900 mr-1">
                    Attending:
                  </span>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleSetActivePhysician(null)}
                    className={`min-h-[44px] px-3.5 rounded-xl border-2 text-xs font-bold ${
                      !activeCase.physicianId
                        ? "bg-slate-900 border-slate-900 text-white"
                        : "bg-white border-sky-200 text-slate-700"
                    }`}
                  >
                    Unassigned
                  </button>
                  {data.physicians.map((phy) => (
                    <button
                      key={phy.id}
                      type="button"
                      disabled={busy}
                      onClick={() => handleSetActivePhysician(phy.id)}
                      className={`min-h-[44px] px-3.5 rounded-xl border-2 text-xs font-bold ${
                        activeCase.physicianId === phy.id
                          ? "bg-sky-700 border-sky-700 text-white"
                          : "bg-white border-sky-200 text-slate-900 hover:bg-sky-100"
                      }`}
                    >
                      {phy.name}
                    </button>
                  ))}
                </div>
              )}

              {/* Quick 1-Tap Case Context Strip during Active Case */}
              {showActiveContextPicker && (
                <div
                  id="active-context-strip"
                  className="rounded-2xl bg-indigo-50/70 border border-indigo-200 p-3.5 flex flex-wrap items-center gap-2.5"
                >
                  <span className="text-xs font-bold uppercase tracking-wider text-indigo-900">
                    Context:
                  </span>
                  {PATIENT_CLASS_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={busy}
                      onClick={() => handleSetActiveContext({ patientClass: opt.value })}
                      className={`min-h-[42px] px-3 rounded-xl border-2 text-xs font-bold ${
                        activeCase.patientClass === opt.value
                          ? "bg-indigo-700 border-indigo-700 text-white"
                          : "bg-white border-indigo-200 text-slate-800"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleSetActiveContext({ isAddOn: !activeCase.isAddOn })}
                    className={`min-h-[42px] px-3 rounded-xl border-2 text-xs font-bold ${
                      activeCase.isAddOn
                        ? "bg-amber-600 border-amber-600 text-white"
                        : "bg-white border-indigo-200 text-slate-700"
                    }`}
                  >
                    {activeCase.isAddOn ? "Add-On ✓" : "Scheduled"}
                  </button>
                  {ANESTHESIA_TYPE_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={busy}
                      onClick={() => handleSetActiveContext({ anesthesiaType: opt.value })}
                      className={`min-h-[42px] px-3 rounded-xl border-2 text-xs font-bold ${
                        activeCase.anesthesiaType === opt.value
                          ? "bg-teal-700 border-teal-700 text-white"
                          : "bg-white border-indigo-200 text-slate-800"
                      }`}
                    >
                      {opt.shortLabel}
                    </button>
                  ))}
                </div>
              )}

              {/* Contextual 1-Tap Delay Reason Strip (auto-surfaces on Late FCOTS or Long Turnover) */}
              {data.delayReasons.length > 0 &&
                (showManualDelayPicker ||
                  (!activeCase.delayReasonId &&
                    (liveFcotsResult === "LATE" ||
                      (activeCase.turnoverMinutes !== null &&
                        activeCase.turnoverMinutes >
                          data.settings.metricGoals.turnoverMinutes.target &&
                        activeCase.turnoverMinutes <=
                          data.settings.maxTurnoverMinutes)))) && (
                  <div
                    id="delay-reason-strip"
                    className="rounded-2xl bg-rose-50/90 border-2 border-rose-200 p-3.5 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-extrabold uppercase tracking-wider text-rose-900 flex flex-wrap items-center gap-1.5">
                        <AlertTriangle className="w-4 h-4 text-rose-600" />
                        {liveFcotsResult === "LATE"
                          ? "First Case Started Late — Delay Reason Required"
                          : activeCase.turnoverMinutes !== null &&
                            activeCase.turnoverMinutes >
                              data.settings.metricGoals.turnoverMinutes.target
                          ? `Turnover ${Math.round(activeCase.turnoverMinutes)}m (Goal ≤ ${data.settings.metricGoals.turnoverMinutes.target}m) — Delay Reason`
                          : "Tag Start / Turnover Delay Reason (Optional)"}
                        {fcotsDelayReasonRequired && (
                          <span className="px-2 py-0.5 rounded-md bg-rose-700 text-white text-[10px] font-extrabold uppercase tracking-wider">
                            Required
                          </span>
                        )}
                      </span>
                      {activeCase.delayReasonId && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleSetActiveDelayReason(null)}
                          className="text-xs font-bold text-rose-700 hover:underline"
                        >
                          Clear Tag
                        </button>
                      )}
                    </div>
                    {liveFcotsResult !== "LATE" &&
                      activeCase.turnoverMinutes !== null &&
                      activeCase.turnoverMinutes >
                        data.settings.metricGoals.turnoverMinutes.target && (
                        <p className="text-xs font-medium text-rose-800">
                          Select the primary contributing cause.
                        </p>
                      )}
                    <div className="flex flex-wrap gap-2">
                      {data.delayReasons.map((dr) => {
                        const selected = activeCase.delayReasonId === dr.id;
                        return (
                          <button
                            key={dr.id}
                            id={`delay-btn-${dr.label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              handleSetActiveDelayReason(selected ? null : dr.id)
                            }
                            className={`min-h-[44px] px-3.5 rounded-xl border-2 text-xs font-bold transition-colors ${
                              selected
                                ? "bg-rose-700 border-rose-700 text-white shadow-xs"
                                : "bg-white border-rose-200 hover:border-rose-400 text-slate-900"
                            }`}
                          >
                            {dr.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

              {/* Pre-Scope Milestones (Required before Scope In): Patient Ready & Physician in Room */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Patient Ready (First Time-Out Completed) */}
                <div
                  id="card-patient-ready"
                  className={`rounded-2xl border-2 p-3.5 flex items-center justify-between gap-3 transition-all ${
                    activeCase.patientReadyAt
                      ? activeCase.status === "IN_ROOM"
                        ? "bg-emerald-600 border-emerald-700 text-white shadow-md ring-2 ring-emerald-400/60"
                        : "bg-emerald-50 border-emerald-400 text-emerald-950"
                      : "bg-emerald-50/70 border-emerald-400 hover:border-emerald-500"
                  }`}
                >
                  <button
                    id="btn-step-patient-ready"
                    type="button"
                    disabled={busy || Boolean(activeCase.patientReadyAt)}
                    onClick={() => handlePreScopeMilestone("PATIENT_READY")}
                    className="flex-1 text-left min-h-[54px] flex items-center gap-3 disabled:cursor-default"
                  >
                    <div
                      className={`relative w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${
                        activeCase.patientReadyAt
                          ? activeCase.status === "IN_ROOM"
                            ? "bg-white text-emerald-700 shadow-xs"
                            : "bg-emerald-600 text-white"
                          : "bg-emerald-600 text-white shadow-xs"
                      }`}
                    >
                      {activeCase.patientReadyAt && activeCase.status === "IN_ROOM" && (
                        <span className="absolute -top-1 -right-1 flex h-3.5 w-3.5">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-200 opacity-90" />
                          <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-white border-2 border-emerald-600" />
                        </span>
                      )}
                      <CheckCircle2 className="w-6 h-6" />
                    </div>
                    <div className="min-w-0">
                      <div
                        className={`text-[11px] font-extrabold uppercase tracking-wider ${
                          activeCase.patientReadyAt && activeCase.status === "IN_ROOM"
                            ? "text-emerald-100"
                            : "text-emerald-800"
                        }`}
                      >
                        {activeCase.patientReadyAt
                          ? "1st Time-Out Complete"
                          : "After Wheels In · 1st Time-Out Done"}
                      </div>
                      <div
                        className={`text-lg font-black leading-tight ${
                          activeCase.patientReadyAt && activeCase.status === "IN_ROOM"
                            ? "text-white"
                            : "text-slate-900"
                        }`}
                      >
                        {activeCase.patientReadyAt
                          ? `PATIENT READY · ${formatTimeClock(activeCase.patientReadyAt)}`
                          : "Tap: Patient Ready"}
                      </div>
                    </div>
                  </button>
                  <button
                    id="btn-edit-time-patient-ready"
                    type="button"
                    disabled={busy}
                    onClick={() => openTimeKeypad("SET_OR_EDIT_PATIENT_READY")}
                    className={`min-h-[44px] px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1 shrink-0 ${
                      activeCase.patientReadyAt && activeCase.status === "IN_ROOM"
                        ? "bg-white/15 hover:bg-white/25 border-white/30 text-white"
                        : "bg-white hover:bg-slate-100 border-slate-300 text-slate-800"
                    }`}
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    {activeCase.patientReadyAt ? "Edit" : "Keypad"}
                  </button>
                </div>

                {/* Physician in Room */}
                <div
                  className={`rounded-2xl border-2 p-3.5 flex items-center justify-between gap-3 ${
                    activeCase.physicianInRoomAt
                      ? "bg-sky-50/80 border-sky-300"
                      : "bg-slate-50 border-slate-200"
                  }`}
                >
                  <button
                    id="btn-step-physician-in-room"
                    type="button"
                    disabled={busy || Boolean(activeCase.physicianInRoomAt)}
                    onClick={() => handlePreScopeMilestone("PHYSICIAN_IN_ROOM")}
                    className="flex-1 text-left min-h-[52px] flex items-center gap-3 disabled:cursor-default"
                  >
                    <div
                      className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                        activeCase.physicianInRoomAt
                          ? "bg-sky-700 text-white"
                          : "bg-white border-2 border-sky-400 text-sky-700"
                      }`}
                    >
                      <UserCheck className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Attending Room Arrival
                      </div>
                      <div className="text-base font-extrabold text-slate-900 leading-tight">
                        {activeCase.physicianInRoomAt
                          ? `Physician in Room · ${formatTimeClock(activeCase.physicianInRoomAt)}`
                          : "Tap: Physician in Room"}
                      </div>
                    </div>
                  </button>
                  <button
                    id="btn-edit-time-physician-in-room"
                    type="button"
                    disabled={busy}
                    onClick={() => openTimeKeypad("SET_OR_EDIT_PHYSICIAN_IN_ROOM")}
                    className="min-h-[44px] px-3 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-xs font-bold text-slate-800 inline-flex items-center gap-1 shrink-0"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    {activeCase.physicianInRoomAt ? "Edit" : "Keypad"}
                  </button>
                </div>
              </div>

              {/* 4-Step Milestone Timeline Strip with Per-Step Manual Time Edit / Entry */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {[
                  {
                    id: "btn-edit-time-wheels-in",
                    label: "1. Wheels In",
                    time: formatTimeClock(activeCase.wheelsInAt),
                    done: true,
                    active: activeCase.status === "IN_ROOM",
                    actionLabel: "Edit",
                    disabled: busy,
                    onEdit: () => openTimeKeypad("EDIT_WHEELS_IN"),
                  },
                  {
                    id: "btn-edit-time-scope-in",
                    label: "2. Scope In",
                    time: formatTimeClock(activeCase.scopeInAt),
                    done: Boolean(activeCase.scopeInAt),
                    active: activeCase.status === "SCOPE_ACTIVE",
                    actionLabel: activeCase.scopeInAt ? "Edit" : "Set Time",
                    disabled: busy || (!activeCase.scopeInAt && !scopeInUnlocked),
                    onEdit: () => openTimeKeypad("SET_OR_EDIT_SCOPE_IN"),
                  },
                  {
                    id: "btn-edit-time-scope-out",
                    label: "3. Scope Out",
                    time: formatTimeClock(activeCase.scopeOutAt),
                    done: Boolean(activeCase.scopeOutAt),
                    active: activeCase.status === "SCOPE_OUT",
                    actionLabel: activeCase.scopeOutAt ? "Edit" : "Set Time",
                    disabled: busy || !activeCase.scopeInAt,
                    onEdit: () => openTimeKeypad("SET_OR_EDIT_SCOPE_OUT"),
                  },
                  {
                    id: "btn-edit-time-wheels-out",
                    label: "4. Wheels Out",
                    time: formatTimeClock(activeCase.wheelsOutAt),
                    done: false,
                    active: false,
                    actionLabel: "Set Time",
                    disabled: busy,
                    onEdit: () => openTimeKeypad("SET_WHEELS_OUT"),
                  },
                ].map((step) => (
                  <div
                    key={step.label}
                    className={`rounded-2xl px-3 py-2.5 border flex flex-col items-center justify-between gap-2 ${
                      step.active
                        ? "bg-slate-900 border-slate-900 text-white"
                        : step.done
                        ? "bg-emerald-50 border-emerald-200 text-emerald-950"
                        : "bg-slate-50 border-slate-200 text-slate-600"
                    }`}
                  >
                    <div className="text-center">
                      <div className="text-[11px] font-bold uppercase tracking-wide opacity-80">
                        {step.label}
                      </div>
                      <div className="font-mono text-base font-extrabold mt-0.5 tabular-nums">
                        {step.time}
                      </div>
                    </div>

                    <button
                      id={step.id}
                      type="button"
                      disabled={step.disabled}
                      onClick={step.onEdit}
                      className={`w-full min-h-[36px] px-2.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 border transition-colors disabled:opacity-35 disabled:cursor-not-allowed ${
                        step.active
                          ? "bg-white/15 hover:bg-white/25 border-white/25 text-white"
                          : step.done
                          ? "bg-white hover:bg-emerald-100 border-emerald-300 text-emerald-900"
                          : "bg-white hover:bg-slate-200 border-slate-300 text-slate-800"
                      }`}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>{step.actionLabel}</span>
                    </button>
                  </div>
                ))}
              </div>

              {/* Live Procedure vs. Block Time Progress Bar */}
              {activeCase.scopeInAt && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-slate-600 uppercase tracking-wider">
                      Procedure vs. Scheduled Block ({activeCase.scheduledBlockMinutes}m)
                    </span>
                    <span
                      className={`tabular-nums ${
                        progressTone === "red"
                          ? "text-rose-700"
                          : progressTone === "amber"
                          ? "text-amber-700"
                          : "text-teal-700"
                      }`}
                    >
                      {scopeElapsedMinutes.toFixed(1)}m / {activeCase.scheduledBlockMinutes}m
                      {progressTone === "red"
                        ? ` (+${(scopeElapsedMinutes - activeCase.scheduledBlockMinutes).toFixed(1)}m OVER)`
                        : progressTone === "amber"
                        ? " (Approaching limit)"
                        : ""}
                    </span>
                  </div>
                  <div className="h-3.5 w-full rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        progressTone === "red"
                          ? "bg-rose-600"
                          : progressTone === "amber"
                          ? "bg-amber-500"
                          : "bg-teal-600"
                      }`}
                      style={{ width: `${Math.min(100, Math.max(2, blockProgressPct))}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Primary Sequential Milestone Button */}
              <div className="flex flex-col sm:flex-row gap-3 pt-1">
                {activeCase.status === "IN_ROOM" && (
                  <button
                    id="btn-step-scope-in"
                    type="button"
                    disabled={busy || !scopeInUnlocked}
                    onClick={() => handleMilestone("SCOPE_IN")}
                    className={`touch-btn flex-1 min-h-[88px] rounded-2xl px-6 py-5 shadow-md flex items-center justify-between transition-colors ${
                      scopeInUnlocked
                        ? "bg-teal-700 hover:bg-teal-600 text-white"
                        : "bg-slate-200 border-2 border-slate-300 text-slate-500 cursor-not-allowed shadow-none"
                    }`}
                  >
                    <div className="text-left">
                      <div
                        className={`text-xs font-bold uppercase tracking-widest ${
                          scopeInUnlocked ? "text-teal-200" : "text-amber-700"
                        }`}
                      >
                        {scopeInUnlocked
                          ? "Step 2 · Begin Procedure"
                          : `Locked · Tap ${missingScopeInPrereqs.join(" & ")} first`}
                      </div>
                      <div className="text-2xl md:text-3xl font-extrabold tracking-tight">
                        SCOPE IN
                      </div>
                    </div>
                    {scopeInUnlocked ? (
                      <Play className="w-8 h-8 fill-current" />
                    ) : (
                      <Lock className="w-7 h-7 text-slate-400" />
                    )}
                  </button>
                )}

                {activeCase.status === "SCOPE_ACTIVE" && (
                  <button
                    id="btn-step-scope-out"
                    type="button"
                    disabled={busy}
                    onClick={() => handleMilestone("SCOPE_OUT")}
                    className="touch-btn flex-1 min-h-[88px] rounded-2xl bg-indigo-700 hover:bg-indigo-600 text-white px-6 py-5 shadow-md flex items-center justify-between"
                  >
                    <div className="text-left">
                      <div className="text-xs font-bold uppercase tracking-widest text-indigo-200">
                        Step 3 · Lock Procedure Duration
                      </div>
                      <div className="text-2xl md:text-3xl font-extrabold tracking-tight">
                        SCOPE OUT
                      </div>
                    </div>
                    <Square className="w-7 h-7 fill-current" />
                  </button>
                )}

                {activeCase.status === "SCOPE_OUT" && (
                  <button
                    id="btn-step-wheels-out"
                    type="button"
                    disabled={busy}
                    onClick={() => openWheelsOutModal(null)}
                    className="touch-btn flex-1 min-h-[88px] rounded-2xl bg-emerald-700 hover:bg-emerald-600 text-white px-6 py-5 shadow-md flex items-center justify-between"
                  >
                    <div className="text-left">
                      <div className="text-xs font-bold uppercase tracking-widest text-emerald-200">
                        Step 4 · Safety Check &amp; Start Turnover
                      </div>
                      <div className="text-2xl md:text-3xl font-extrabold tracking-tight">
                        WHEELS OUT — COMPLETE CASE
                      </div>
                    </div>
                    <CheckCircle2 className="w-8 h-8" />
                  </button>
                )}

                {activeCase.status !== "SCOPE_OUT" && (
                  <button
                    id="btn-quick-wheels-out"
                    type="button"
                    disabled={busy}
                    onClick={() => openWheelsOutModal(null)}
                    className="touch-btn sm:w-52 min-h-[88px] rounded-2xl bg-slate-100 hover:bg-slate-200 border-2 border-slate-300 text-slate-800 px-5 font-bold text-sm flex flex-col items-center justify-center"
                  >
                    <span>Jump to</span>
                    <span className="text-base font-extrabold">Wheels Out</span>
                  </button>
                )}
              </div>
            </div>

            {/* Always-Accessible Quick Complication Panel */}
            <div className="bg-white rounded-3xl border border-slate-200/90 p-5 md:p-6 shadow-sm space-y-3.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <ShieldAlert className="w-5 h-5 text-rose-600" />
                  <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700">
                    Quick Complication Logging
                  </h2>
                </div>
                <span className="text-xs font-semibold text-slate-500">
                  {countFlaggedComplications(activeFlags) === 0
                    ? "None flagged"
                    : `${countFlaggedComplications(activeFlags)} flagged on ${activeCase.caseCode}`}
                </span>
              </div>
              <ComplicationsGrid
                flags={activeFlags}
                disabled={busy}
                idPrefix="live"
                onChange={handleActiveCaseFlags}
              />
            </div>
          </section>
        )}
      </main>

      {/* Step 4: Fast 1-Tap Wheels Out / Complication Check Modal */}
      {closeModalOpen && activeCase && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="wheels-out-modal-title"
          className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div>
                <h2
                  id="wheels-out-modal-title"
                  className="text-xl font-extrabold text-slate-900"
                >
                  Close Case {activeCase.caseCode} — Safety &amp; Complication Check
                </h2>
                <p className="text-xs text-slate-600">
                  Confirm routine completion in 1 tap, or flag any complication below before closing
                </p>
              </div>
              <button
                id="close-modal-cancel"
                type="button"
                onClick={() => setCloseModalOpen(false)}
                className="w-11 h-11 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 flex items-center justify-center text-slate-700"
                aria-label="Cancel Wheels Out"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5">
              {/* Editable Wheels Out Time Strip */}
              <div className="rounded-2xl bg-slate-50 border border-slate-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 text-sm">
                  <Clock className="w-4 h-4 text-slate-600" />
                  <span className="font-bold text-slate-700">Wheels Out Time:</span>
                  <span
                    id="modal-wheels-out-time"
                    className="font-mono font-extrabold text-slate-950 bg-white border border-slate-200 px-2.5 py-0.5 rounded-lg tabular-nums"
                  >
                    {manualWheelsOutIso
                      ? `${formatTimeClock(manualWheelsOutIso)} (Manual)`
                      : "Now (Live Clock)"}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {manualWheelsOutIso && (
                    <button
                      type="button"
                      onClick={() => setManualWheelsOutIso(null)}
                      className="h-9 px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-xs font-bold text-slate-700"
                    >
                      Use Now
                    </button>
                  )}
                  <button
                    id="btn-modal-edit-wheels-out"
                    type="button"
                    onClick={() => openTimeKeypad("SET_WHEELS_OUT")}
                    className="h-9 px-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-xs font-bold text-slate-900 inline-flex items-center gap-1.5"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Edit Time
                  </button>
                </div>
              </div>

              {/* Required FCOT Delay Reason Gate */}
              {fcotsDelayReasonRequired && (
                <div
                  id="modal-required-fcot-delay"
                  className="rounded-2xl bg-rose-50 border-2 border-rose-300 p-4 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-rose-900">
                    <AlertTriangle className="w-4 h-4 text-rose-600" />
                    First Case Started Late — Delay Reason Required
                    <span className="px-2 py-0.5 rounded-md bg-rose-700 text-white text-[10px]">
                      Required
                    </span>
                  </div>
                  <p className="text-xs text-rose-800">
                    Select a delay reason below before completing this case.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {data.delayReasons.map((dr) => (
                      <button
                        key={dr.id}
                        id={`modal-delay-btn-${dr.label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
                        type="button"
                        disabled={busy}
                        onClick={() => handleSetActiveDelayReason(dr.id)}
                        className="min-h-[44px] px-3.5 rounded-xl border-2 border-rose-300 bg-white hover:border-rose-600 hover:bg-rose-100 text-xs font-bold text-slate-900 transition-colors"
                      >
                        {dr.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Dominant 1-Tap Primary Action */}
              {modalFlagCount === 0 ? (
                <button
                  id="btn-confirm-no-complications"
                  type="button"
                  disabled={busy || fcotsDelayReasonRequired}
                  onClick={() => handleConfirmWheelsOut(true)}
                  className="touch-btn w-full min-h-[84px] rounded-2xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 disabled:cursor-not-allowed text-white px-6 py-4 shadow-md flex items-center justify-center gap-3 text-xl md:text-2xl font-extrabold"
                >
                  <CheckCircle2 className="w-8 h-8" />
                  No Complications — Complete Case
                </button>
              ) : (
                <div className="flex flex-col sm:flex-row gap-3">
                  <button
                    id="btn-confirm-with-complications"
                    type="button"
                    disabled={busy || fcotsDelayReasonRequired}
                    onClick={() => handleConfirmWheelsOut(false)}
                    className="touch-btn flex-1 min-h-[84px] rounded-2xl bg-rose-700 hover:bg-rose-600 disabled:opacity-45 disabled:cursor-not-allowed text-white px-6 py-4 shadow-md flex items-center justify-center gap-3 text-lg md:text-xl font-extrabold"
                  >
                    <ShieldAlert className="w-7 h-7" />
                    Complete Case ({modalFlagCount} Complication{modalFlagCount > 1 ? "s" : ""} Flagged)
                  </button>
                  <button
                    id="btn-confirm-no-complications"
                    type="button"
                    disabled={busy || fcotsDelayReasonRequired}
                    onClick={() => handleConfirmWheelsOut(true)}
                    className="touch-btn sm:w-64 min-h-[84px] rounded-2xl bg-emerald-50 hover:bg-emerald-100 disabled:opacity-45 disabled:cursor-not-allowed border-2 border-emerald-400 text-emerald-950 px-4 py-3 font-bold text-sm"
                  >
                    Clear Flags &amp; Close Without Complications
                  </button>
                </div>
              )}

              <div className="pt-1">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
                  Or Flag Any Complication Before Closing
                </p>
                <ComplicationsGrid
                  flags={closeModalFlags}
                  disabled={busy}
                  idPrefix="close"
                  onChange={setCloseModalFlags}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Gloved-Hand Manual Time Keypad Modal */}
      <TimeKeypadModal
        open={keypadTarget !== null}
        title={
          keypadTarget === "START_WHEELS_IN"
            ? `Manual Wheels In — ${currentRoom?.name ?? ""}`
            : keypadTarget === "EDIT_WHEELS_IN"
            ? "Edit Wheels In Time"
            : keypadTarget === "SET_OR_EDIT_PATIENT_READY"
            ? activeCase?.patientReadyAt
              ? "Edit Patient Ready Time"
              : "Set Patient Ready Time"
            : keypadTarget === "SET_OR_EDIT_PHYSICIAN_IN_ROOM"
            ? activeCase?.physicianInRoomAt
              ? "Edit Physician in Room Time"
              : "Set Physician in Room Time"
            : keypadTarget === "SET_OR_EDIT_SCOPE_IN"
            ? activeCase?.scopeInAt
              ? "Edit Scope In Time"
              : "Set Scope In Time"
            : keypadTarget === "SET_OR_EDIT_SCOPE_OUT"
            ? activeCase?.scopeOutAt
              ? "Edit Scope Out Time"
              : "Set Scope Out Time"
            : "Set Wheels Out Time"
        }
        subtitle={
          keypadTarget === "START_WHEELS_IN"
            ? `${selectedTier?.name ?? "Case"} · ${effectiveBlockMinutes}m block`
            : activeCase
            ? `${activeCase.caseCode} · ${currentRoom?.name ?? ""}`
            : undefined
        }
        confirmLabel={
          keypadTarget === "START_WHEELS_IN"
            ? "Start Case at Entered Time"
            : keypadTarget === "SET_WHEELS_OUT"
            ? closeModalOpen
              ? "Apply Wheels Out Time"
              : "Continue to Close Case"
            : undefined
        }
        operationalDate={activeCase?.operationalDate ?? data.operationalDate}
        initialIso={
          keypadTarget === "EDIT_WHEELS_IN"
            ? activeCase?.wheelsInAt ?? null
            : keypadTarget === "SET_OR_EDIT_PATIENT_READY"
            ? activeCase?.patientReadyAt ?? null
            : keypadTarget === "SET_OR_EDIT_PHYSICIAN_IN_ROOM"
            ? activeCase?.physicianInRoomAt ?? null
            : keypadTarget === "SET_OR_EDIT_SCOPE_IN"
            ? activeCase?.scopeInAt ?? null
            : keypadTarget === "SET_OR_EDIT_SCOPE_OUT"
            ? activeCase?.scopeOutAt ?? null
            : keypadTarget === "SET_WHEELS_OUT"
            ? manualWheelsOutIso
            : null
        }
        busy={busy}
        errorMessage={keypadError}
        onClose={() => {
          setKeypadTarget(null);
          setKeypadError(null);
        }}
        onConfirm={handleKeypadConfirm}
      />

      {/* Same-Day Cancellation Modal */}
      <CancellationModal
        open={cancelModalOpen}
        reasons={data.cancellationReasons}
        tiers={data.complexityTiers}
        submitting={busy}
        onClose={() => setCancelModalOpen(false)}
        onSubmit={handleLogCancellation}
      />

      {/* Recent Cases Today Drawer */}
      <RecentCasesDrawer
        open={recentDrawerOpen}
        cases={data.recentCasesToday}
        cancellations={data.recentCancellationsToday}
        busy={busy}
        onClose={() => setRecentDrawerOpen(false)}
        onAdjustTime={handleAdjustCaseTime}
        onUpdateFlags={handleRetroFlags}
      />

      {/* Unassigned Physician Confirmation Modal */}
      {pendingUnassignedWheelsIn && currentRoom && selectedTier && (
        <div
          id="unassigned-physician-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="unassigned-physician-title"
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-lg w-full p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-amber-100 border border-amber-300 text-amber-800 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-6 h-6" />
                </div>
                <div>
                  <h2
                    id="unassigned-physician-title"
                    className="text-lg font-extrabold text-slate-900"
                  >
                    No Attending Physician Assigned
                  </h2>
                  <p className="text-xs font-semibold text-slate-500 mt-0.5">
                    {currentRoom.name} · {selectedTier.name}
                    {pendingUnassignedWheelsIn.manualIso
                      ? ` · Wheels In ${formatTimeClock(pendingUnassignedWheelsIn.manualIso)}`
                      : ""}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setPendingUnassignedWheelsIn(null);
                  setUnassignedModalPhysicianId(null);
                }}
                className="w-9 h-9 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-500"
                aria-label="Cancel Wheels In confirmation"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-sm text-slate-700 leading-relaxed">
              This procedure is about to move forward{" "}
              <span className="font-bold text-slate-900">
                without an assigned attending physician
              </span>
              . Select a physician below before starting, or proceed unassigned.
            </p>

            {/* Quick 1-Tap Physician Picker */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <UserCheck className="w-3.5 h-3.5 text-sky-700" />
                  Select Attending Physician
                </span>
                {unassignedModalPhysicianId && (
                  <button
                    type="button"
                    onClick={() => setUnassignedModalPhysicianId(null)}
                    className="text-xs font-bold text-slate-500 hover:text-slate-800 underline"
                  >
                    Keep Unassigned
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {data.physicians.map((phy) => {
                  const active = unassignedModalPhysicianId === phy.id;
                  return (
                    <button
                      key={phy.id}
                      id={`unassigned-modal-phy-${phy.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        setUnassignedModalPhysicianId(active ? null : phy.id)
                      }
                      className={`min-h-[48px] px-4 rounded-xl border-2 text-sm font-bold transition-colors ${
                        active
                          ? "bg-sky-700 border-sky-700 text-white shadow-xs"
                          : "bg-slate-50 border-slate-200 hover:border-slate-400 text-slate-900"
                      }`}
                    >
                      {phy.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
              <button
                id="btn-unassigned-cancel"
                type="button"
                disabled={busy}
                onClick={() => {
                  setPendingUnassignedWheelsIn(null);
                  setUnassignedModalPhysicianId(null);
                }}
                className="touch-btn sm:w-32 min-h-[54px] rounded-2xl border-2 border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold text-sm"
              >
                Cancel
              </button>
              <button
                id="btn-unassigned-confirm"
                type="button"
                disabled={busy}
                onClick={handleConfirmUnassignedModal}
                className={`touch-btn flex-1 min-h-[54px] rounded-2xl px-5 font-extrabold text-base text-white shadow-sm flex items-center justify-center gap-2 transition-colors ${
                  unassignedModalPhysicianId
                    ? "bg-sky-700 hover:bg-sky-600"
                    : "bg-amber-600 hover:bg-amber-500"
                }`}
              >
                <Play className="w-4 h-4 fill-current" />
                {unassignedModalPhysicianId
                  ? `Start Wheels In · ${
                      data.physicians.find((p) => p.id === unassignedModalPhysicianId)
                        ?.name ?? "Selected"
                    }`
                  : "Proceed Without Physician"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Room Unlock PIN Modal (no default PIN hint) */}
      {unlockModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="room-unlock-title"
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-sm w-full p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-slate-900 text-amber-300 flex items-center justify-center">
                  <Lock className="w-5 h-5" />
                </div>
                <h2 id="room-unlock-title" className="text-lg font-extrabold text-slate-900">
                  Unlock Tablet Rooms
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setUnlockModalOpen(false)}
                className="w-9 h-9 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-500"
                aria-label="Close unlock dialog"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleConfirmUnlockRoom} className="space-y-4">
              <div>
                <label
                  htmlFor="room-unlock-pin-input"
                  className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5"
                >
                  Admin PIN
                </label>
                <input
                  id="room-unlock-pin-input"
                  type="password"
                  inputMode="numeric"
                  autoFocus
                  value={unlockPin}
                  onChange={(e) => setUnlockPin(e.target.value)}
                  placeholder="Enter PIN"
                  className="w-full h-12 rounded-xl border-2 border-slate-300 px-4 text-center font-mono text-xl font-bold tracking-widest focus:outline-none focus:border-slate-900"
                />
              </div>
              {unlockError && (
                <p className="text-xs font-bold text-rose-600 text-center">
                  {unlockError}
                </p>
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setUnlockModalOpen(false)}
                  className="flex-1 h-11 rounded-xl border border-slate-300 font-bold text-sm text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  id="btn-confirm-unlock-room"
                  type="submit"
                  disabled={busy || unlockPin.length < 4}
                  className="flex-1 h-11 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-bold text-sm"
                >
                  Unlock
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
