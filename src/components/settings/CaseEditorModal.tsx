"use client";

import { useState } from "react";
import { Save, X } from "lucide-react";
import { ComplicationsGrid } from "@/components/logger/ComplicationsGrid";
import {
  AnesthesiaTypeValue,
  ComplicationFlags,
  ComplexityTierDto,
  DelayReasonDto,
  PatientClassValue,
  PhysicianDto,
  ProcedureCaseDto,
} from "@/components/logger/types";
import {
  ANESTHESIA_TYPE_OPTIONS,
  normalizeAnesthesiaType,
  PATIENT_CLASS_OPTIONS,
} from "@/lib/defaults";

interface RoomOption {
  id: string;
  name: string;
  isActive: boolean;
}

interface CaseEditorModalProps {
  mode: "create" | "edit";
  initialCase: ProcedureCaseDto | null;
  rooms: RoomOption[];
  tiers: ComplexityTierDto[];
  physicians: PhysicianDto[];
  delayReasons: DelayReasonDto[];
  defaultDate: string;
  onClose: () => void;
  onSaved: (saved: ProcedureCaseDto, mode: "create" | "edit") => Promise<void>;
}

function isoToHHMM(iso: string | null): string {
  if (!iso) return "";
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "";
  return `${String(dt.getHours()).padStart(2, "0")}:${String(dt.getMinutes()).padStart(2, "0")}`;
}

function combineLocalDateAndTime(dateStr: string, hhmm: string): string | null {
  if (!dateStr || !hhmm) return null;
  const [y, m, d] = dateStr.split("-").map(Number);
  const [hh, mm] = hhmm.split(":").map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1, hh || 0, mm || 0, 0, 0);
  return dt.toISOString();
}

export function CaseEditorModal({
  mode,
  initialCase,
  rooms,
  tiers,
  physicians,
  delayReasons,
  defaultDate,
  onClose,
  onSaved,
}: CaseEditorModalProps) {
  const defaultRoom = rooms.find((r) => r.isActive) ?? rooms[0];
  const defaultTier = tiers.find((t) => t.isActive) ?? tiers[0];

  const [operationalDate, setOperationalDate] = useState(
    initialCase?.operationalDate ?? defaultDate
  );
  const [roomId, setRoomId] = useState(
    initialCase?.roomId ?? defaultRoom?.id ?? ""
  );
  const [complexityTierId, setComplexityTierId] = useState(
    initialCase?.complexityTierId ?? defaultTier?.id ?? ""
  );
  const [physicianId, setPhysicianId] = useState(
    initialCase?.physicianId ?? ""
  );
  const [patientClass, setPatientClass] = useState<PatientClassValue>(
    initialCase?.patientClass ?? "OUTPATIENT"
  );
  const [isAddOn, setIsAddOn] = useState<boolean>(initialCase?.isAddOn ?? false);
  const [anesthesiaType, setAnesthesiaType] = useState<AnesthesiaTypeValue>(
    initialCase?.anesthesiaType ??
      normalizeAnesthesiaType(defaultTier?.defaultAnesthesiaType)
  );
  const [delayReasonId, setDelayReasonId] = useState<string>(
    initialCase?.delayReasonId ?? ""
  );
  const [scheduledBlockMinutes, setScheduledBlockMinutes] = useState(
    initialCase?.scheduledBlockMinutes ?? defaultTier?.defaultBlockMinutes ?? 45
  );
  const [scheduledStartOverride, setScheduledStartOverride] = useState(
    initialCase?.scheduledStartOverride ?? ""
  );
  const [wheelsInTime, setWheelsInTime] = useState(
    initialCase ? isoToHHMM(initialCase.wheelsInAt) : "08:30"
  );
  const [patientReadyTime, setPatientReadyTime] = useState(
    initialCase ? isoToHHMM(initialCase.patientReadyAt) : "08:35"
  );
  const [physicianInRoomTime, setPhysicianInRoomTime] = useState(
    initialCase ? isoToHHMM(initialCase.physicianInRoomAt) : "08:37"
  );
  const [scopeInTime, setScopeInTime] = useState(
    initialCase ? isoToHHMM(initialCase.scopeInAt) : "08:40"
  );
  const [scopeOutTime, setScopeOutTime] = useState(
    initialCase ? isoToHHMM(initialCase.scopeOutAt) : "09:20"
  );
  const [wheelsOutTime, setWheelsOutTime] = useState(
    initialCase ? isoToHHMM(initialCase.wheelsOutAt) : "09:30"
  );
  const [status, setStatus] = useState<
    "IN_ROOM" | "SCOPE_ACTIVE" | "SCOPE_OUT" | "COMPLETED"
  >(initialCase?.status ?? "COMPLETED");

  const [flags, setFlags] = useState<ComplicationFlags>({
    complicationPneumothorax: initialCase?.complicationPneumothorax ?? false,
    bleedingNashvilleGrade: initialCase?.bleedingNashvilleGrade ?? null,
    sedationUnplannedIntubation:
      initialCase?.sedationUnplannedIntubation ?? false,
    sedationReversalAgentUsed: initialCase?.sedationReversalAgentUsed ?? false,
    unplannedEscalationAdmission:
      initialCase?.unplannedEscalationAdmission ?? false,
  });

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleTierChange = (nextTierId: string) => {
    setComplexityTierId(nextTierId);
    if (mode === "create") {
      const found = tiers.find((t) => t.id === nextTierId);
      if (found) {
        setScheduledBlockMinutes(found.defaultBlockMinutes);
        setAnesthesiaType(normalizeAnesthesiaType(found.defaultAnesthesiaType));
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const wheelsInIso = combineLocalDateAndTime(operationalDate, wheelsInTime);
    if (!wheelsInIso) {
      setError("Operational Date and Wheels In time are required.");
      return;
    }

    const patientReadyIso = patientReadyTime
      ? combineLocalDateAndTime(operationalDate, patientReadyTime)
      : null;
    const physicianInRoomIso = physicianInRoomTime
      ? combineLocalDateAndTime(operationalDate, physicianInRoomTime)
      : null;
    const scopeInIso = scopeInTime
      ? combineLocalDateAndTime(operationalDate, scopeInTime)
      : null;
    const scopeOutIso = scopeOutTime
      ? combineLocalDateAndTime(operationalDate, scopeOutTime)
      : null;
    const wheelsOutIso = wheelsOutTime
      ? combineLocalDateAndTime(operationalDate, wheelsOutTime)
      : null;

    const payload = {
      operationalDate,
      roomId,
      complexityTierId,
      physicianId: physicianId || null,
      patientClass,
      isAddOn,
      anesthesiaType,
      delayReasonId: delayReasonId || null,
      scheduledBlockMinutes: Number(scheduledBlockMinutes),
      scheduledStartOverride: scheduledStartOverride || null,
      wheelsInAt: wheelsInIso,
      patientReadyAt: patientReadyIso,
      physicianInRoomAt: physicianInRoomIso,
      scopeInAt: scopeInIso,
      scopeOutAt: scopeOutIso,
      wheelsOutAt: wheelsOutIso,
      status,
      ...flags,
    };

    setSubmitting(true);
    try {
      const url =
        mode === "create"
          ? "/api/admin/cases"
          : `/api/admin/cases/${initialCase!.id}`;
      const method = mode === "create" ? "POST" : "PATCH";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Could not save case");
      }
      await onSaved(json, mode);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="case-editor-modal-title"
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div>
            <h2
              id="case-editor-modal-title"
              className="text-xl font-extrabold text-slate-900"
            >
              {mode === "create"
                ? "Add Forgotten / Retroactive Case"
                : `Modify Case ${initialCase?.caseCode}`}
            </h2>
            <p className="text-xs text-slate-500">
              Strict Zero-PHI structured fields only — turnovers and first-case flags recompute automatically
            </p>
          </div>
          <button
            id="case-editor-close"
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 flex items-center justify-center text-slate-700"
            aria-label="Close case editor"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-5">
          {error && (
            <div
              role="alert"
              className="rounded-xl bg-rose-50 border border-rose-300 px-4 py-3 text-sm font-bold text-rose-900"
            >
              {error}
            </div>
          )}

          {/* Core Case Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-4">
            <div>
              <label
                htmlFor="editor-date"
                className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5"
              >
                Operational Date
              </label>
              <input
                id="editor-date"
                type="date"
                required
                value={operationalDate}
                onChange={(e) => setOperationalDate(e.target.value)}
                className="w-full h-11 rounded-xl border border-slate-300 px-3 text-sm font-mono font-bold text-slate-900"
              />
            </div>

            <div>
              <label
                htmlFor="editor-room"
                className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5"
              >
                Procedure Room
              </label>
              <select
                id="editor-room"
                value={roomId}
                onChange={(e) => setRoomId(e.target.value)}
                className="w-full h-11 rounded-xl border border-slate-300 px-3 text-sm font-bold bg-white text-slate-900"
              >
                {rooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                    {r.isActive ? "" : " (Inactive)"}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="editor-physician"
                className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5"
              >
                Physician
              </label>
              <select
                id="editor-physician"
                value={physicianId}
                onChange={(e) => setPhysicianId(e.target.value)}
                className="w-full h-11 rounded-xl border border-slate-300 px-3 text-sm font-bold bg-white text-slate-900"
              >
                <option value="">Unassigned</option>
                {physicians.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                    {p.isActive ? "" : " (Archived)"}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="editor-tier"
                className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5"
              >
                Complexity Tier
              </label>
              <select
                id="editor-tier"
                value={complexityTierId}
                onChange={(e) => handleTierChange(e.target.value)}
                className="w-full h-11 rounded-xl border border-slate-300 px-3 text-sm font-bold bg-white text-slate-900"
              >
                {tiers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.defaultBlockMinutes}m)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="editor-block-minutes"
                className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5"
              >
                Block (min)
              </label>
              <input
                id="editor-block-minutes"
                type="number"
                min={5}
                max={360}
                required
                value={scheduledBlockMinutes}
                onChange={(e) => setScheduledBlockMinutes(Number(e.target.value))}
                className="w-full h-11 rounded-xl border border-slate-300 px-3 text-sm font-mono font-bold text-slate-900"
              />
            </div>
          </div>

          {/* Case Context & Delay Reason (Zero PHI) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <label
                htmlFor="editor-patient-class"
                className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5"
              >
                Patient Class
              </label>
              <select
                id="editor-patient-class"
                value={patientClass}
                onChange={(e) => setPatientClass(e.target.value as PatientClassValue)}
                className="w-full h-11 rounded-xl border border-slate-300 px-3 text-sm font-bold bg-white text-slate-900"
              >
                {PATIENT_CLASS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="editor-anesthesia"
                className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5"
              >
                Anesthesia
              </label>
              <select
                id="editor-anesthesia"
                value={anesthesiaType}
                onChange={(e) =>
                  setAnesthesiaType(e.target.value as AnesthesiaTypeValue)
                }
                className="w-full h-11 rounded-xl border border-slate-300 px-3 text-sm font-bold bg-white text-slate-900"
              >
                {ANESTHESIA_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="editor-delay-reason"
                className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5"
              >
                Delay Reason
              </label>
              <select
                id="editor-delay-reason"
                value={delayReasonId}
                onChange={(e) => setDelayReasonId(e.target.value)}
                className="w-full h-11 rounded-xl border border-slate-300 px-3 text-sm font-bold bg-white text-slate-900"
              >
                <option value="">None</option>
                {delayReasons.map((dr) => (
                  <option key={dr.id} value={dr.id}>
                    {dr.label}
                    {dr.isActive ? "" : " (Inactive)"}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-end">
              <label className="w-full h-11 rounded-xl border border-slate-300 bg-slate-50 px-3.5 flex items-center gap-2.5 text-sm font-bold text-slate-800 cursor-pointer">
                <input
                  id="editor-is-addon"
                  type="checkbox"
                  checked={isAddOn}
                  onChange={(e) => setIsAddOn(e.target.checked)}
                  className="w-4 h-4 accent-amber-600"
                />
                Add-On Case
              </label>
            </div>
          </div>

          {/* Timestamps & Status */}
          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Milestone Timestamps (24-Hour Suite Local Time)
              </h3>
              <div className="flex items-center gap-2">
                <label
                  htmlFor="editor-status"
                  className="text-xs font-bold text-slate-600"
                >
                  Status:
                </label>
                <select
                  id="editor-status"
                  value={status}
                  onChange={(e) =>
                    setStatus(
                      e.target.value as
                        | "IN_ROOM"
                        | "SCOPE_ACTIVE"
                        | "SCOPE_OUT"
                        | "COMPLETED"
                    )
                  }
                  className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-bold text-slate-900"
                >
                  <option value="COMPLETED">Completed</option>
                  <option value="SCOPE_OUT">Scope Out</option>
                  <option value="SCOPE_ACTIVE">Scope Active</option>
                  <option value="IN_ROOM">In Room</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label
                  htmlFor="editor-wheels-in"
                  className="block text-[11px] font-bold uppercase text-slate-600 mb-1"
                >
                  1. Wheels In *
                </label>
                <input
                  id="editor-wheels-in"
                  type="time"
                  required
                  value={wheelsInTime}
                  onChange={(e) => setWheelsInTime(e.target.value)}
                  className="w-full h-10 rounded-xl border border-slate-300 bg-white px-2.5 text-sm font-mono font-bold"
                />
              </div>

              <div>
                <label
                  htmlFor="editor-patient-ready"
                  className="block text-[11px] font-bold uppercase text-emerald-700 mb-1"
                >
                  Patient Ready
                </label>
                <input
                  id="editor-patient-ready"
                  type="time"
                  value={patientReadyTime}
                  onChange={(e) => setPatientReadyTime(e.target.value)}
                  className="w-full h-10 rounded-xl border border-emerald-300 bg-white px-2.5 text-sm font-mono font-bold"
                />
              </div>

              <div>
                <label
                  htmlFor="editor-physician-in-room"
                  className="block text-[11px] font-bold uppercase text-sky-700 mb-1"
                >
                  Physician in Room
                </label>
                <input
                  id="editor-physician-in-room"
                  type="time"
                  value={physicianInRoomTime}
                  onChange={(e) => setPhysicianInRoomTime(e.target.value)}
                  className="w-full h-10 rounded-xl border border-sky-300 bg-white px-2.5 text-sm font-mono font-bold"
                />
              </div>

              <div>
                <label
                  htmlFor="editor-scope-in"
                  className="block text-[11px] font-bold uppercase text-slate-600 mb-1"
                >
                  2. Scope In
                </label>
                <input
                  id="editor-scope-in"
                  type="time"
                  value={scopeInTime}
                  onChange={(e) => setScopeInTime(e.target.value)}
                  className="w-full h-10 rounded-xl border border-slate-300 bg-white px-2.5 text-sm font-mono font-bold"
                />
              </div>

              <div>
                <label
                  htmlFor="editor-scope-out"
                  className="block text-[11px] font-bold uppercase text-slate-600 mb-1"
                >
                  3. Scope Out
                </label>
                <input
                  id="editor-scope-out"
                  type="time"
                  value={scopeOutTime}
                  onChange={(e) => setScopeOutTime(e.target.value)}
                  className="w-full h-10 rounded-xl border border-slate-300 bg-white px-2.5 text-sm font-mono font-bold"
                />
              </div>

              <div>
                <label
                  htmlFor="editor-wheels-out"
                  className="block text-[11px] font-bold uppercase text-slate-600 mb-1"
                >
                  4. Wheels Out
                </label>
                <input
                  id="editor-wheels-out"
                  type="time"
                  value={wheelsOutTime}
                  onChange={(e) => {
                    setWheelsOutTime(e.target.value);
                    if (e.target.value) setStatus("COMPLETED");
                  }}
                  className="w-full h-10 rounded-xl border border-slate-300 bg-white px-2.5 text-sm font-mono font-bold"
                />
              </div>

              <div>
                <label
                  htmlFor="editor-fcots-override"
                  className="block text-[11px] font-bold uppercase text-slate-600 mb-1"
                >
                  FCOTS Override
                </label>
                <input
                  id="editor-fcots-override"
                  type="time"
                  value={scheduledStartOverride}
                  onChange={(e) => setScheduledStartOverride(e.target.value)}
                  className="w-full h-10 rounded-xl border border-slate-300 bg-white px-2.5 text-sm font-mono font-bold"
                />
              </div>
            </div>
          </div>

          {/* Structured Complications */}
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-2.5">
              Structured Safety &amp; Complication Flags
            </p>
            <ComplicationsGrid
              flags={flags}
              onChange={setFlags}
              disabled={submitting}
              compact
              idPrefix="admin-case"
            />
          </div>

          <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="h-11 px-5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 font-bold text-sm text-slate-700"
            >
              Cancel
            </button>
            <button
              id="btn-save-case-editor"
              type="submit"
              disabled={submitting}
              className="h-11 px-6 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-bold text-sm flex items-center gap-2"
            >
              <Save className="w-4 h-4 text-teal-300" />
              {submitting
                ? "Saving..."
                : mode === "create"
                ? "Add Case Record"
                : "Save Case Changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
