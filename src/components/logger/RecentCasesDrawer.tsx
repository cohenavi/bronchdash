"use client";

import { useState } from "react";
import { Clock, History, Minus, Plus, ShieldAlert, X } from "lucide-react";
import { ComplicationsGrid } from "./ComplicationsGrid";
import {
  CancellationEventDto,
  ComplicationFlags,
  countFlaggedComplications,
  formatTimeClock,
  ProcedureCaseDto,
} from "./types";

interface RecentCasesDrawerProps {
  open: boolean;
  cases: ProcedureCaseDto[];
  cancellations: CancellationEventDto[];
  busy: boolean;
  onClose: () => void;
  onAdjustTime: (
    caseItem: ProcedureCaseDto,
    field:
      | "wheelsInAt"
      | "patientReadyAt"
      | "physicianInRoomAt"
      | "scopeInAt"
      | "scopeOutAt"
      | "wheelsOutAt",
    deltaMinutes: number
  ) => Promise<void>;
  onUpdateFlags: (caseId: string, flags: ComplicationFlags) => Promise<void>;
}

const TIME_FIELDS: Array<{
  key:
    | "wheelsInAt"
    | "patientReadyAt"
    | "physicianInRoomAt"
    | "scopeInAt"
    | "scopeOutAt"
    | "wheelsOutAt";
  label: string;
}> = [
  { key: "wheelsInAt", label: "Wheels In" },
  { key: "patientReadyAt", label: "Patient Ready" },
  { key: "physicianInRoomAt", label: "Physician In" },
  { key: "scopeInAt", label: "Scope In" },
  { key: "scopeOutAt", label: "Scope Out" },
  { key: "wheelsOutAt", label: "Wheels Out" },
];

export function RecentCasesDrawer({
  open,
  cases,
  cancellations,
  busy,
  onClose,
  onAdjustTime,
  onUpdateFlags,
}: RecentCasesDrawerProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="recent-drawer-title"
      className="fixed inset-0 z-50 bg-slate-950/50 flex justify-end"
    >
      <div className="bg-white w-full max-w-2xl h-full shadow-2xl flex flex-col border-l border-slate-200">
        <div className="px-6 py-5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center">
              <History className="w-5 h-5" />
            </div>
            <div>
              <h2 id="recent-drawer-title" className="text-lg font-bold text-slate-900">
                Recent Cases &amp; Cancellations Today
              </h2>
              <p className="text-xs text-slate-500">
                Adjust timestamps (+/- minutes) or retroactively flag safety events
              </p>
            </div>
          </div>
          <button
            id="recent-drawer-close"
            type="button"
            onClick={onClose}
            className="w-11 h-11 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 flex items-center justify-center text-slate-700"
            aria-label="Close recent cases drawer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {cases.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-slate-500 text-sm">
              No cases logged today yet.
            </div>
          ) : (
            <div className="space-y-3">
              {cases.map((c) => {
                const isExpanded = expandedId === c.id;
                const flags: ComplicationFlags = {
                  complicationPneumothorax: c.complicationPneumothorax,
                  bleedingNashvilleGrade: c.bleedingNashvilleGrade,
                  sedationUnplannedIntubation: c.sedationUnplannedIntubation,
                  sedationReversalAgentUsed: c.sedationReversalAgentUsed,
                  unplannedEscalationAdmission: c.unplannedEscalationAdmission,
                };
                const compCount = countFlaggedComplications(flags);

                return (
                  <div
                    key={c.id}
                    className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-xs"
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : c.id)}
                      className="w-full px-4 py-3.5 text-left flex items-center justify-between gap-3 hover:bg-slate-50"
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className="w-3 h-10 rounded-full shrink-0"
                          style={{ backgroundColor: c.complexityTier.colorHex }}
                        />
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-slate-900">
                              {c.caseCode}
                            </span>
                            <span className="text-sm font-semibold text-slate-700">
                              {c.room.name}
                            </span>
                            {c.physician && (
                              <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-sky-50 border border-sky-200 text-sky-900">
                                {c.physician.name}
                              </span>
                            )}
                            <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">
                              {c.complexityTier.name} ({c.scheduledBlockMinutes}m)
                            </span>
                            {c.patientClass && c.patientClass !== "OUTPATIENT" && (
                              <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-indigo-50 border border-indigo-200 text-indigo-900">
                                IP
                              </span>
                            )}
                            {c.isAddOn && (
                              <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-amber-50 border border-amber-300 text-amber-900">
                                Add-On
                              </span>
                            )}
                            {c.anesthesiaType && (
                              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                                {c.anesthesiaType === "GA"
                                  ? "GA"
                                  : c.anesthesiaType === "LOCAL"
                                  ? "Local"
                                  : "Mod Sed"}
                              </span>
                            )}
                            {c.delayReason && (
                              <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-rose-50 border border-rose-200 text-rose-800">
                                Delay: {c.delayReason.label}
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-500 mt-1 tabular-nums flex flex-wrap gap-x-3">
                            <span>WI {formatTimeClock(c.wheelsInAt)}</span>
                            <span>SI {formatTimeClock(c.scopeInAt)}</span>
                            <span>SO {formatTimeClock(c.scopeOutAt)}</span>
                            <span>WO {formatTimeClock(c.wheelsOutAt)}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {compCount > 0 && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-100 text-rose-800 text-xs font-bold">
                            <ShieldAlert className="w-3.5 h-3.5" />
                            {compCount}
                          </span>
                        )}
                        <span className="text-xs font-bold uppercase tracking-wide px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700">
                          {isExpanded ? "Hide" : "Edit"}
                        </span>
                      </div>
                    </button>

                    {isExpanded && (
                      <div className="px-4 pb-4 pt-3 border-t border-slate-200 bg-slate-50/70 space-y-4">
                        {/* Time-only +/- adjusters (zero keyboard typing) */}
                        <div>
                          <p className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2 flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5" />
                            Timestamp Adjustments (Time Only)
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {TIME_FIELDS.map(({ key, label }) => {
                              const val = c[key];
                              return (
                                <div
                                  key={key}
                                  className="rounded-xl bg-white border border-slate-200 px-3 py-2.5 flex items-center justify-between gap-2"
                                >
                                  <div>
                                    <div className="text-[11px] font-semibold uppercase text-slate-500">
                                      {label}
                                    </div>
                                    <div className="font-mono font-bold text-base text-slate-900 tabular-nums">
                                      {formatTimeClock(val)}
                                    </div>
                                  </div>
                                  {val ? (
                                    <div className="flex items-center gap-1">
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() => onAdjustTime(c, key, -5)}
                                        className="h-10 px-2.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-200 text-xs font-bold text-slate-800"
                                      >
                                        -5m
                                      </button>
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() => onAdjustTime(c, key, -1)}
                                        className="h-10 w-9 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-200 flex items-center justify-center text-slate-800"
                                        aria-label={`Subtract 1 minute from ${label}`}
                                      >
                                        <Minus className="w-4 h-4" />
                                      </button>
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() => onAdjustTime(c, key, 1)}
                                        className="h-10 w-9 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-200 flex items-center justify-center text-slate-800"
                                        aria-label={`Add 1 minute to ${label}`}
                                      >
                                        <Plus className="w-4 h-4" />
                                      </button>
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() => onAdjustTime(c, key, 5)}
                                        className="h-10 px-2.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-200 text-xs font-bold text-slate-800"
                                      >
                                        +5m
                                      </button>
                                    </div>
                                  ) : (
                                    <span className="text-xs text-slate-400">
                                      Not recorded
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        {/* Retroactive Complication Flagging */}
                        <div>
                          <p className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                            Retroactive Complication Flags
                          </p>
                          <ComplicationsGrid
                            flags={flags}
                            disabled={busy}
                            compact
                            idPrefix={`retro-${c.id}`}
                            onChange={(next) => onUpdateFlags(c.id, next)}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Today's Cancellations */}
          {cancellations.length > 0 && (
            <div className="pt-2 border-t border-slate-200">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2.5">
                Same-Day Cancellations Logged Today ({cancellations.length})
              </p>
              <div className="space-y-2">
                {cancellations.map((ev) => (
                  <div
                    key={ev.id}
                    className="rounded-xl border border-amber-200 bg-amber-50/60 px-4 py-2.5 flex items-center justify-between text-sm"
                  >
                    <div>
                      <span className="font-bold text-slate-900">
                        {ev.reason.label}
                      </span>
                      {ev.complexityTier && (
                        <span className="ml-2 text-xs font-semibold text-slate-600">
                          ({ev.complexityTier.name})
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-xs text-slate-500 tabular-nums">
                      {formatTimeClock(ev.loggedAt)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
