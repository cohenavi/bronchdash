"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  CalendarX2,
  CheckCircle2,
  Clock,
  Coffee,
  Home,
  Monitor,
  Radio,
  RefreshCw,
  Tablet,
  Timer,
  UserCheck,
  Volume2,
  VolumeX,
} from "lucide-react";
import { DashboardTheme } from "@/lib/dashboard-config";
import { formatElapsedMMSS, formatTimeClock } from "@/components/logger/types";

const READY_CHIME_STORAGE_KEY = "bronchdash_live_ready_chime";

function playPatientReadyChime() {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    // Gentle, crisp two-tone clinical chime (C6 -> E6)
    const notes = [
      { freq: 1046.5, start: 0, duration: 0.22 },
      { freq: 1318.5, start: 0.16, duration: 0.36 },
    ];
    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(note.freq, now + note.start);
      gain.gain.setValueAtTime(0.001, now + note.start);
      gain.gain.exponentialRampToValueAtTime(0.18, now + note.start + 0.02);
      gain.gain.exponentialRampToValueAtTime(
        0.0001,
        now + note.start + note.duration
      );
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + note.start);
      osc.stop(now + note.start + note.duration + 0.02);
    }
    setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 800);
  } catch {
    // Ignore autoplay or audio context errors
  }
}

interface LiveRoomBoard {
  roomId: string;
  roomName: string;
  phase:
    | "IDLE"
    | "IN_ROOM"
    | "SCOPE_ACTIVE"
    | "SCOPE_OUT"
    | "TURNING_OVER"
    | "ON_BREAK"
    | "DAY_ENDED";
  isDayEnded: boolean;
  breakStartedAt: string | null;
  completedCount: number;
  firstCaseOnTime: boolean | null;
  medianTurnoverMinutes: number | null;
  turnoverMinutesElapsed: number | null;
  lastWheelsOutAt: string | null;
  activeCase: {
    id: string;
    caseCode: string;
    status: string;
    tierName: string;
    tierColor: string;
    scheduledBlockMinutes: number;
    patientClass: string;
    isAddOn: boolean;
    anesthesiaType: string;
    delayReasonLabel: string | null;
    wheelsInAt: string;
    patientReadyAt: string | null;
    physicianInRoomAt: string | null;
    scopeInAt: string | null;
    scopeOutAt: string | null;
    physicianName: string | null;
  } | null;
}

interface LivePayload {
  generatedAt: string;
  operationalDate: string;
  suiteName: string;
  operationalStartTime: string;
  operationalEndTime: string;
  turnoverGoalMinutes: number;
  turnoverWarningMinutes: number;
  physiciansIncluded: boolean;
  summary: {
    activeRooms: number;
    totalRooms: number;
    completedToday: number;
    cancellationsToday: number;
    addOnsToday: number;
    medianTurnoverToday: number | null;
    fcotsOnTimeToday: number;
    fcotsTotalToday: number;
  };
  rooms: LiveRoomBoard[];
  recentCancellations: Array<{
    id: string;
    reasonLabel: string;
    loggedAt: string;
  }>;
}

interface LiveBoardClientProps {
  /** When embedded inside /report-card TV Playlist, hides top nav and strictly disables physician display */
  embedded?: boolean;
  theme?: DashboardTheme;
}

export function LiveBoardClient({
  embedded = false,
  theme = "light",
}: LiveBoardClientProps) {
  const [data, setData] = useState<LivePayload | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [chimeEnabled, setChimeEnabled] = useState<boolean>(false);
  const chimeEnabledRef = useRef<boolean>(false);
  const initializedRoomsRef = useRef<boolean>(false);
  const seenReadyByRoomRef = useRef<Record<string, string | null>>({});

  useEffect(() => {
    chimeEnabledRef.current = chimeEnabled;
  }, [chimeEnabled]);

  useEffect(() => {
    if (embedded || typeof window === "undefined") return;
    const saved = window.localStorage.getItem(READY_CHIME_STORAGE_KEY);
    if (saved === "1") {
      setChimeEnabled(true);
      chimeEnabledRef.current = true;
    }
  }, [embedded]);

  const handleToggleChime = () => {
    const next = !chimeEnabled;
    setChimeEnabled(next);
    chimeEnabledRef.current = next;
    if (typeof window !== "undefined") {
      window.localStorage.setItem(READY_CHIME_STORAGE_KEY, next ? "1" : "0");
    }
    if (next) {
      playPatientReadyChime();
    }
  };

  const isDark = theme === "dark" || theme === "high_contrast";
  const isHighContrast = theme === "high_contrast";

  const fetchLive = useCallback(async () => {
    try {
      const res = await fetch(
        `/api/live${embedded ? "?hidePhysicians=1" : ""}`,
        { cache: "no-store" }
      );
      if (!res.ok) return;
      const json: LivePayload = await res.json();

      // Detect newly entered PATIENT READY state to play optional audio chime
      if (!embedded) {
        let shouldChime = false;
        for (const room of json.rooms) {
          const readyAt =
            room.phase === "IN_ROOM" && room.activeCase?.patientReadyAt
              ? room.activeCase.patientReadyAt
              : null;
          const prevReadyAt = seenReadyByRoomRef.current[room.roomId] ?? null;
          if (initializedRoomsRef.current && readyAt && readyAt !== prevReadyAt) {
            shouldChime = true;
          }
          seenReadyByRoomRef.current[room.roomId] = readyAt;
        }
        initializedRoomsRef.current = true;
        if (shouldChime && chimeEnabledRef.current) {
          playPatientReadyChime();
        }
      }

      setData(json);
    } catch (err) {
      console.error(err);
    }
  }, [embedded]);

  useEffect(() => {
    fetchLive();
    const poll = setInterval(fetchLive, 5000);
    return () => clearInterval(poll);
  }, [fetchLive]);

  useEffect(() => {
    const tick = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(tick);
  }, []);

  const surfaceBg = isHighContrast
    ? "bg-black text-white"
    : isDark
    ? "bg-slate-950 text-slate-100"
    : "bg-[#f3f6fa] text-slate-900";

  const cardSurface = isHighContrast
    ? "bg-zinc-950 border-2 border-zinc-700 text-white"
    : isDark
    ? "bg-slate-900 border border-slate-800 text-slate-100"
    : "bg-white border border-slate-200/90 text-slate-900";

  const mutedText = isDark ? "text-slate-400" : "text-slate-500";

  if (!data) {
    return (
      <div className={`min-h-[300px] flex items-center justify-center ${surfaceBg}`}>
        <span className="text-sm font-semibold opacity-75">
          Loading Live Suite Board...
        </span>
      </div>
    );
  }

  const nowClock = new Date(nowMs).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

  const phaseBadge = (phase: LiveRoomBoard["phase"]) => {
    switch (phase) {
      case "SCOPE_ACTIVE":
        return {
          label: "Scope Active",
          cls: isDark
            ? "bg-teal-950 text-teal-200 border-teal-700"
            : "bg-teal-100 text-teal-900 border-teal-300",
          accent: "#0d9488",
        };
      case "IN_ROOM":
        return {
          label: "Wheels In · Prep",
          cls: isDark
            ? "bg-sky-950 text-sky-200 border-sky-700"
            : "bg-sky-100 text-sky-900 border-sky-300",
          accent: "#0284c7",
        };
      case "SCOPE_OUT":
        return {
          label: "Scope Out · Recovery",
          cls: isDark
            ? "bg-indigo-950 text-indigo-200 border-indigo-700"
            : "bg-indigo-100 text-indigo-900 border-indigo-300",
          accent: "#4f46e5",
        };
      case "TURNING_OVER":
        return {
          label: "Turning Over",
          cls: isDark
            ? "bg-amber-950 text-amber-200 border-amber-700"
            : "bg-amber-100 text-amber-900 border-amber-300",
          accent: "#d97706",
        };
      case "ON_BREAK":
        return {
          label: "Staff Break",
          cls: isDark
            ? "bg-sky-950 text-sky-200 border-sky-700"
            : "bg-sky-100 text-sky-900 border-sky-300",
          accent: "#0284c7",
        };
      case "DAY_ENDED":
        return {
          label: "Day Ended",
          cls: isDark
            ? "bg-slate-800 text-slate-400 border-slate-700"
            : "bg-slate-200 text-slate-600 border-slate-300",
          accent: "#64748b",
        };
      default:
        return {
          label: "Idle / Ready",
          cls: isDark
            ? "bg-slate-800 text-slate-300 border-slate-700"
            : "bg-slate-100 text-slate-700 border-slate-200",
          accent: "#94a3b8",
        };
    }
  };

  return (
    <div
      id="live-suite-board"
      className={embedded ? "flex-1 flex flex-col gap-3 min-h-0" : `min-h-screen flex flex-col ${surfaceBg}`}
    >
      {!embedded && (
        <header className="bg-slate-900 text-white px-5 py-3 shadow-sm">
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
                  <Radio className="w-4 h-4 text-emerald-400 animate-pulse" />
                  <h1 className="text-lg font-extrabold tracking-tight">
                    {data.suiteName} — Today&apos;s Live Suite Board
                  </h1>
                </div>
                <p className="text-xs text-slate-400 tabular-nums">
                  {data.operationalDate} · Hours {data.operationalStartTime}–
                  {data.operationalEndTime} · Zero-PHI Live View
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <span className="font-mono text-sm font-bold text-emerald-300 bg-slate-800 border border-slate-700 px-3 py-1.5 rounded-xl tabular-nums">
                {nowClock}
              </span>

              <button
                id="btn-toggle-ready-chime"
                type="button"
                onClick={handleToggleChime}
                className={`h-10 px-3.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
                  chimeEnabled
                    ? "bg-emerald-600 hover:bg-emerald-500 border-emerald-500 text-white"
                    : "bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-300"
                }`}
                title="Play an optional audio chime when any room becomes Patient Ready"
              >
                {chimeEnabled ? (
                  <>
                    <Volume2 className="w-4 h-4" />
                    Ready Chime: On
                  </>
                ) : (
                  <>
                    <VolumeX className="w-4 h-4 text-slate-400" />
                    Ready Chime: Off
                  </>
                )}
              </button>

              <Link
                href="/logger"
                className="h-10 px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Tablet className="w-4 h-4 text-teal-300" />
                Logger
              </Link>

              <Link
                href="/report-card"
                className="h-10 px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Monitor className="w-4 h-4 text-sky-300" />
                TV Report Card
              </Link>
            </div>
          </div>
        </header>
      )}

      <div
        className={
          embedded
            ? "flex-1 flex flex-col gap-3 min-h-0"
            : "flex-1 max-w-7xl w-full mx-auto px-5 py-5 flex flex-col gap-5"
        }
      >
        {/* Top Live Summary KPI Strip */}
        <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className={`rounded-2xl p-4 shadow-xs ${cardSurface}`}>
            <div className={`text-[11px] font-bold uppercase tracking-wider ${mutedText}`}>
              Active Rooms
            </div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="text-3xl font-extrabold tabular-nums text-teal-600 dark:text-teal-400">
                {data.summary.activeRooms}
              </span>
              <span className={`text-sm font-bold ${mutedText}`}>
                / {data.summary.totalRooms}
              </span>
            </div>
          </div>

          <div className={`rounded-2xl p-4 shadow-xs ${cardSurface}`}>
            <div className={`text-[11px] font-bold uppercase tracking-wider ${mutedText}`}>
              Completed Today
            </div>
            <div className="mt-1 text-3xl font-extrabold tabular-nums">
              {data.summary.completedToday}
            </div>
          </div>

          <div className={`rounded-2xl p-4 shadow-xs ${cardSurface}`}>
            <div className={`text-[11px] font-bold uppercase tracking-wider ${mutedText}`}>
              Today&apos;s FCOTS
            </div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="text-3xl font-extrabold tabular-nums">
                {data.summary.fcotsTotalToday > 0
                  ? `${Math.round(
                      (data.summary.fcotsOnTimeToday / data.summary.fcotsTotalToday) * 100
                    )}%`
                  : "—"}
              </span>
              <span className={`text-xs font-semibold tabular-nums ${mutedText}`}>
                {data.summary.fcotsOnTimeToday}/{data.summary.fcotsTotalToday}
              </span>
            </div>
          </div>

          <div className={`rounded-2xl p-4 shadow-xs ${cardSurface}`}>
            <div className={`text-[11px] font-bold uppercase tracking-wider ${mutedText}`}>
              Median Turnover
            </div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="text-3xl font-extrabold tabular-nums">
                {data.summary.medianTurnoverToday !== null
                  ? `${data.summary.medianTurnoverToday}m`
                  : "—"}
              </span>
              <span className={`text-xs font-semibold ${mutedText}`}>
                ≤{data.turnoverGoalMinutes}m
              </span>
            </div>
          </div>

          <div className={`rounded-2xl p-4 shadow-xs ${cardSurface}`}>
            <div className={`text-[11px] font-bold uppercase tracking-wider ${mutedText}`}>
              Add-On Cases
            </div>
            <div className="mt-1 text-3xl font-extrabold tabular-nums text-amber-600">
              {data.summary.addOnsToday}
            </div>
          </div>

          <div className={`rounded-2xl p-4 shadow-xs ${cardSurface}`}>
            <div className={`text-[11px] font-bold uppercase tracking-wider ${mutedText}`}>
              Cancellations
            </div>
            <div className="mt-1 text-3xl font-extrabold tabular-nums text-rose-600">
              {data.summary.cancellationsToday}
            </div>
          </div>
        </section>

        {/* Live Per-Room Status Grid */}
        <section
          className={`grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 ${
            embedded ? "flex-1 min-h-0" : ""
          }`}
        >
          {data.rooms.map((room) => {
            const badge = phaseBadge(room.phase);
            const active = room.activeCase;

            let scopePct = 0;
            let scopeOver = false;
            if (active?.scopeInAt) {
              const endMs = active.scopeOutAt
                ? new Date(active.scopeOutAt).getTime()
                : nowMs;
              const mins = Math.max(
                0,
                (endMs - new Date(active.scopeInAt).getTime()) / 60000
              );
              scopePct = (mins / Math.max(1, active.scheduledBlockMinutes)) * 100;
              scopeOver = scopePct > 100;
            }

            const turnoverOverGoal =
              room.phase === "TURNING_OVER" &&
              room.turnoverMinutesElapsed !== null &&
              room.turnoverMinutesElapsed > data.turnoverGoalMinutes;

            const isPatientReadyWaiting =
              room.phase === "IN_ROOM" && Boolean(active?.patientReadyAt);
            const cardAccent = isPatientReadyWaiting ? "#10b981" : badge.accent;

            return (
              <div
                key={room.roomId}
                id={`live-room-card-${room.roomId}`}
                className={`rounded-3xl p-5 shadow-sm flex flex-col justify-between gap-4 relative overflow-hidden transition-all ${cardSurface} ${
                  isPatientReadyWaiting
                    ? "ring-2 ring-emerald-500 border-emerald-500 shadow-emerald-500/15 shadow-lg"
                    : ""
                }`}
              >
                <div
                  className="absolute top-0 left-0 right-0 h-2"
                  style={{ backgroundColor: cardAccent }}
                />

                {/* Room Header */}
                <div className="flex items-start justify-between gap-3 pt-1">
                  <div>
                    <h2 className="text-2xl font-extrabold tracking-tight leading-none">
                      {room.roomName}
                    </h2>
                    <p className={`text-xs font-semibold mt-1.5 tabular-nums ${mutedText}`}>
                      {room.completedCount} completed today
                      {room.medianTurnoverMinutes !== null
                        ? ` · Med TO ${room.medianTurnoverMinutes}m`
                        : ""}
                    </p>
                  </div>
                  {isPatientReadyWaiting ? (
                    <span
                      id={`live-badge-patient-ready-${room.roomId}`}
                      className="px-3.5 py-1.5 rounded-xl bg-emerald-600 text-white border border-emerald-500 text-xs font-black uppercase tracking-wide inline-flex items-center gap-2 shadow-sm"
                    >
                      <span className="relative flex h-2.5 w-2.5">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-200 opacity-90" />
                        <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-white" />
                      </span>
                      PATIENT READY
                    </span>
                  ) : (
                    <span
                      className={`px-3 py-1.5 rounded-xl border text-xs font-extrabold uppercase tracking-wide ${badge.cls}`}
                    >
                      {badge.label}
                    </span>
                  )}
                </div>

                {/* Live Room Body */}
                {active ? (
                  <div className="space-y-3.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xl font-extrabold">
                        {active.caseCode}
                      </span>
                      <span
                        className="px-2.5 py-0.5 rounded-lg text-white text-xs font-bold"
                        style={{ backgroundColor: active.tierColor }}
                      >
                        {active.tierName} · {active.scheduledBlockMinutes}m
                      </span>
                      {!embedded && active.physicianName && (
                        <span className="px-2.5 py-0.5 rounded-lg bg-sky-100 text-sky-900 border border-sky-300 text-xs font-bold inline-flex items-center gap-1">
                          <UserCheck className="w-3.5 h-3.5" />
                          {active.physicianName}
                        </span>
                      )}
                      {active.patientClass === "INPATIENT" && (
                        <span className="px-2 py-0.5 rounded-md bg-indigo-100 text-indigo-900 text-[11px] font-bold">
                          IP
                        </span>
                      )}
                      {active.isAddOn && (
                        <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 text-[11px] font-bold">
                          Add-On
                        </span>
                      )}
                      <span
                        className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                          isDark ? "bg-slate-800 text-slate-300" : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {active.anesthesiaType === "GA"
                          ? "GA"
                          : active.anesthesiaType === "LOCAL"
                          ? "Local"
                          : "Mod Sed"}
                      </span>
                    </div>

                    {/* High-Visibility Patient Ready Alert Banner when 1st Time-Out is Done */}
                    {isPatientReadyWaiting && active.patientReadyAt && (
                      <div
                        id={`patient-ready-alert-${room.roomId}`}
                        className="rounded-2xl bg-emerald-600 text-white px-4 py-3 shadow-md border border-emerald-500 flex flex-wrap items-center justify-between gap-2.5"
                      >
                        <div className="flex items-center gap-2.5">
                          <div className="relative w-9 h-9 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
                            <span className="animate-ping absolute inline-flex h-6 w-6 rounded-full bg-emerald-200 opacity-50" />
                            <CheckCircle2 className="relative w-5 h-5 text-white" />
                          </div>
                          <div>
                            <div className="text-[10px] font-black uppercase tracking-widest text-emerald-100">
                              1st Time-Out Complete
                            </div>
                            <div className="text-base font-black tracking-tight leading-tight tabular-nums">
                              PATIENT READY · {formatTimeClock(active.patientReadyAt)}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-sm font-black bg-emerald-800/70 px-2.5 py-1 rounded-lg tabular-nums">
                            {formatElapsedMMSS(active.patientReadyAt, nowMs)}
                          </span>
                          {!embedded &&
                            (active.physicianInRoomAt ? (
                              <span className="px-2.5 py-1 rounded-lg bg-white text-emerald-900 text-xs font-extrabold inline-flex items-center gap-1 tabular-nums">
                                <UserCheck className="w-3.5 h-3.5 text-sky-700" />
                                MD In {formatTimeClock(active.physicianInRoomAt)}
                              </span>
                            ) : (
                              <span className="px-2.5 py-1 rounded-lg bg-amber-300 text-slate-950 text-xs font-black uppercase tracking-wide">
                                Awaiting MD
                              </span>
                            ))}
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-3">
                      <div
                        className={`rounded-2xl p-3 border ${
                          isDark
                            ? "bg-slate-800/70 border-slate-700"
                            : "bg-slate-50 border-slate-200"
                        }`}
                      >
                        <div className={`text-[10px] font-bold uppercase tracking-wider ${mutedText}`}>
                          In Room (WI {formatTimeClock(active.wheelsInAt)})
                        </div>
                        <div className="font-mono text-3xl font-extrabold tabular-nums mt-0.5">
                          {formatElapsedMMSS(active.wheelsInAt, nowMs)}
                        </div>
                      </div>
                      <div
                        className={`rounded-2xl p-3 border ${
                          scopeOver
                            ? "bg-rose-500/15 border-rose-400 text-rose-600 dark:text-rose-300"
                            : isDark
                            ? "bg-teal-950/60 border-teal-800 text-teal-200"
                            : "bg-teal-50 border-teal-200 text-teal-950"
                        }`}
                      >
                        <div className="text-[10px] font-bold uppercase tracking-wider opacity-80">
                          {active.scopeOutAt ? "Scope Locked" : "Scope Elapsed"}
                        </div>
                        <div className="font-mono text-3xl font-extrabold tabular-nums mt-0.5">
                          {active.scopeInAt
                            ? formatElapsedMMSS(active.scopeInAt, nowMs, active.scopeOutAt)
                            : "00:00"}
                        </div>
                      </div>
                    </div>

                    {/* Block Progress Bar */}
                    <div>
                      <div className={`flex justify-between text-[11px] font-bold mb-1 ${mutedText}`}>
                        <span>Block Progress</span>
                        <span className="tabular-nums">
                          {Math.round(scopePct)}% of {active.scheduledBlockMinutes}m
                        </span>
                      </div>
                      <div
                        className={`h-2.5 rounded-full overflow-hidden ${
                          isDark ? "bg-slate-800" : "bg-slate-100"
                        }`}
                      >
                        <div
                          className={`h-full rounded-full transition-all ${
                            scopeOver
                              ? "bg-rose-500"
                              : scopePct >= 85
                              ? "bg-amber-500"
                              : "bg-teal-500"
                          }`}
                          style={{ width: `${Math.min(100, Math.max(4, scopePct))}%` }}
                        />
                      </div>
                    </div>

                    {!isPatientReadyWaiting &&
                      (active.patientReadyAt || (!embedded && active.physicianInRoomAt)) && (
                        <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                          {active.patientReadyAt && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-950 border border-emerald-400 tabular-nums">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                              Patient Ready {formatTimeClock(active.patientReadyAt)}
                            </span>
                          )}
                          {!embedded && active.physicianInRoomAt && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-100 text-sky-900 border border-sky-300 tabular-nums">
                              <UserCheck className="w-3.5 h-3.5" />
                              MD In {formatTimeClock(active.physicianInRoomAt)}
                            </span>
                          )}
                        </div>
                      )}

                    {active.delayReasonLabel && (
                      <div className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-600 dark:text-rose-300">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Delay: {active.delayReasonLabel}
                      </div>
                    )}
                  </div>
                ) : room.phase === "ON_BREAK" && room.breakStartedAt ? (
                  <div
                    id={`live-break-card-${room.roomId}`}
                    className={`rounded-2xl p-4 border-2 flex items-center justify-between gap-3 ${
                      isDark
                        ? "bg-sky-950/50 border-sky-700"
                        : "bg-sky-50 border-sky-300"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <Coffee className="w-8 h-8 text-sky-500" />
                      <div>
                        <div className="text-xs font-bold uppercase tracking-wider opacity-80">
                          Staff Break
                        </div>
                        <div className="font-mono text-4xl font-extrabold tabular-nums">
                          {formatElapsedMMSS(room.breakStartedAt, nowMs)}
                        </div>
                      </div>
                    </div>
                    <div className="text-right text-xs font-bold opacity-80">
                      Turnover Paused
                    </div>
                  </div>
                ) : room.phase === "TURNING_OVER" && room.lastWheelsOutAt ? (
                  <div
                    className={`rounded-2xl p-4 border-2 flex items-center justify-between gap-3 ${
                      turnoverOverGoal
                        ? "bg-rose-500/10 border-rose-400"
                        : isDark
                        ? "bg-amber-950/50 border-amber-700"
                        : "bg-amber-50 border-amber-300"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <Timer
                        className={`w-8 h-8 ${
                          turnoverOverGoal ? "text-rose-500" : "text-amber-500"
                        }`}
                      />
                      <div>
                        <div className="text-xs font-bold uppercase tracking-wider opacity-80">
                          Room Turnover Clock
                        </div>
                        <div className="font-mono text-4xl font-extrabold tabular-nums">
                          {formatElapsedMMSS(room.lastWheelsOutAt, nowMs)}
                        </div>
                      </div>
                    </div>
                    <div className="text-right text-xs font-bold opacity-80">
                      Goal ≤ {data.turnoverGoalMinutes}m
                    </div>
                  </div>
                ) : (
                  <div
                    className={`rounded-2xl p-6 border border-dashed text-center ${
                      isDark
                        ? "border-slate-700 text-slate-400"
                        : "border-slate-200 text-slate-500"
                    }`}
                  >
                    <Activity className="w-6 h-6 mx-auto mb-1.5 opacity-50" />
                    <p className="text-sm font-bold">
                      {room.phase === "DAY_ENDED"
                        ? "Room Closed for Today"
                        : "Ready for Next Patient"}
                    </p>
                  </div>
                )}

                {/* Footer Row */}
                <div
                  className={`pt-3 border-t flex items-center justify-between text-xs font-semibold ${
                    isDark ? "border-slate-800 text-slate-400" : "border-slate-100 text-slate-500"
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    {room.firstCaseOnTime === true ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                        FCOTS On Time
                      </>
                    ) : room.firstCaseOnTime === false ? (
                      <>
                        <Clock className="w-3.5 h-3.5 text-rose-500" />
                        FCOTS Late
                      </>
                    ) : (
                      <>
                        <Clock className="w-3.5 h-3.5 opacity-60" />
                        Awaiting 1st Case
                      </>
                    )}
                  </span>
                  <span className="inline-flex items-center gap-1 tabular-nums opacity-75">
                    <RefreshCw className="w-3 h-3" />
                    Live 5s
                  </span>
                </div>
              </div>
            );
          })}
        </section>

        {/* Recent Same-Day Cancellations Footer Strip (if any) */}
        {data.recentCancellations.length > 0 && (
          <section className={`rounded-2xl px-5 py-3 flex flex-wrap items-center gap-3 ${cardSurface}`}>
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-rose-600">
              <CalendarX2 className="w-4 h-4" />
              Today&apos;s Cancellations:
            </span>
            {data.recentCancellations.map((c) => (
              <span
                key={c.id}
                className={`text-xs font-semibold px-2.5 py-1 rounded-lg border ${
                  isDark
                    ? "bg-rose-950/50 border-rose-800 text-rose-200"
                    : "bg-rose-50 border-rose-200 text-rose-900"
                }`}
              >
                {c.reasonLabel} · {formatTimeClock(c.loggedAt)}
              </span>
            ))}
          </section>
        )}
      </div>
    </div>
  );
}
