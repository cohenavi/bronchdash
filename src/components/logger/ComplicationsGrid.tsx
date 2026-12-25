"use client";

import { AlertTriangle, Check, Droplets, HeartPulse, Hospital, Wind } from "lucide-react";
import { ComplicationFlags } from "./types";

interface ComplicationsGridProps {
  flags: ComplicationFlags;
  onChange: (next: ComplicationFlags) => void;
  disabled?: boolean;
  compact?: boolean;
  idPrefix?: string;
}

export function ComplicationsGrid({
  flags,
  onChange,
  disabled = false,
  compact = false,
  idPrefix = "comp",
}: ComplicationsGridProps) {
  const togglePneumo = () =>
    onChange({
      ...flags,
      complicationPneumothorax: !flags.complicationPneumothorax,
    });

  const toggleBleed = (grade: 3 | 4) =>
    onChange({
      ...flags,
      bleedingNashvilleGrade: flags.bleedingNashvilleGrade === grade ? null : grade,
    });

  const toggleIntubation = () =>
    onChange({
      ...flags,
      sedationUnplannedIntubation: !flags.sedationUnplannedIntubation,
    });

  const toggleReversal = () =>
    onChange({
      ...flags,
      sedationReversalAgentUsed: !flags.sedationReversalAgentUsed,
    });

  const toggleEscalation = () =>
    onChange({
      ...flags,
      unplannedEscalationAdmission: !flags.unplannedEscalationAdmission,
    });

  return (
    <div className={compact ? "space-y-2.5" : "space-y-3"}>
      {/* Row 1: Significant Bleeding (Nashville Scale) — Grade 3 & Grade 4 with inline 2-sec criteria */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <button
          id={`${idPrefix}-bleeding-g3`}
          type="button"
          disabled={disabled}
          onClick={() => toggleBleed(3)}
          aria-pressed={flags.bleedingNashvilleGrade === 3}
          className={`touch-btn w-full text-left rounded-2xl border-2 px-4 py-3.5 flex items-start justify-between gap-3 ${
            flags.bleedingNashvilleGrade === 3
              ? "bg-amber-50 border-amber-600 text-amber-950 shadow-sm"
              : "bg-white border-slate-200 hover:border-slate-300 text-slate-900"
          }`}
        >
          <div className="flex items-start gap-3">
            <div
              className={`mt-0.5 w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                flags.bleedingNashvilleGrade === 3
                  ? "bg-amber-600 text-white"
                  : "bg-amber-50 text-amber-700"
              }`}
            >
              <Droplets className="w-5 h-5" />
            </div>
            <div>
              <div className="font-bold text-base leading-tight">
                Bleeding — Nashville Grade 3
              </div>
              <p className="text-xs text-slate-600 mt-1 leading-snug">
                Short-term airway isolation (&lt; 20 min) via selective intubation
                or balloon/bronchial blocker, or forced early stop.
              </p>
            </div>
          </div>
          <span
            className={`mt-1 w-7 h-7 rounded-full border-2 flex items-center justify-center shrink-0 ${
              flags.bleedingNashvilleGrade === 3
                ? "bg-amber-600 border-amber-600 text-white"
                : "border-slate-300 bg-slate-50"
            }`}
          >
            {flags.bleedingNashvilleGrade === 3 && <Check className="w-4 h-4 stroke-[3]" />}
          </span>
        </button>

        <button
          id={`${idPrefix}-bleeding-g4`}
          type="button"
          disabled={disabled}
          onClick={() => toggleBleed(4)}
          aria-pressed={flags.bleedingNashvilleGrade === 4}
          className={`touch-btn w-full text-left rounded-2xl border-2 px-4 py-3.5 flex items-start justify-between gap-3 ${
            flags.bleedingNashvilleGrade === 4
              ? "bg-rose-50 border-rose-600 text-rose-950 shadow-sm"
              : "bg-white border-slate-200 hover:border-slate-300 text-slate-900"
          }`}
        >
          <div className="flex items-start gap-3">
            <div
              className={`mt-0.5 w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                flags.bleedingNashvilleGrade === 4
                  ? "bg-rose-600 text-white"
                  : "bg-rose-50 text-rose-700"
              }`}
            >
              <Droplets className="w-5 h-5" />
            </div>
            <div>
              <div className="font-bold text-base leading-tight">
                Bleeding — Nashville Grade 4
              </div>
              <p className="text-xs text-slate-600 mt-1 leading-snug">
                Prolonged isolation (&gt; 20 min), new ICU admission, red-cell
                transfusion, or bronchial artery embolization.
              </p>
            </div>
          </div>
          <span
            className={`mt-1 w-7 h-7 rounded-full border-2 flex items-center justify-center shrink-0 ${
              flags.bleedingNashvilleGrade === 4
                ? "bg-rose-600 border-rose-600 text-white"
                : "border-slate-300 bg-slate-50"
            }`}
          >
            {flags.bleedingNashvilleGrade === 4 && <Check className="w-4 h-4 stroke-[3]" />}
          </span>
        </button>
      </div>

      {/* Row 2: Pneumothorax, Sedation Sub-Toggles, Unplanned Escalation */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          id={`${idPrefix}-pneumothorax`}
          type="button"
          disabled={disabled}
          onClick={togglePneumo}
          aria-pressed={flags.complicationPneumothorax}
          className={`touch-btn w-full text-left rounded-2xl border-2 px-4 py-3 flex items-center justify-between gap-2.5 ${
            flags.complicationPneumothorax
              ? "bg-rose-50 border-rose-600 text-rose-950 shadow-sm"
              : "bg-white border-slate-200 hover:border-slate-300 text-slate-900"
          }`}
        >
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                flags.complicationPneumothorax
                  ? "bg-rose-600 text-white"
                  : "bg-slate-100 text-slate-700"
              }`}
            >
              <Wind className="w-5 h-5" />
            </div>
            <div>
              <div className="font-bold text-sm leading-tight">Pneumothorax</div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Any post-procedure PTX
              </p>
            </div>
          </div>
          <span
            className={`w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 ${
              flags.complicationPneumothorax
                ? "bg-rose-600 border-rose-600 text-white"
                : "border-slate-300 bg-slate-50"
            }`}
          >
            {flags.complicationPneumothorax && <Check className="w-3.5 h-3.5 stroke-[3]" />}
          </span>
        </button>

        <button
          id={`${idPrefix}-sedation-intubation`}
          type="button"
          disabled={disabled}
          onClick={toggleIntubation}
          aria-pressed={flags.sedationUnplannedIntubation}
          className={`touch-btn w-full text-left rounded-2xl border-2 px-4 py-3 flex items-center justify-between gap-2.5 ${
            flags.sedationUnplannedIntubation
              ? "bg-rose-50 border-rose-600 text-rose-950 shadow-sm"
              : "bg-white border-slate-200 hover:border-slate-300 text-slate-900"
          }`}
        >
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                flags.sedationUnplannedIntubation
                  ? "bg-rose-600 text-white"
                  : "bg-slate-100 text-slate-700"
              }`}
            >
              <HeartPulse className="w-5 h-5" />
            </div>
            <div>
              <div className="font-bold text-sm leading-tight">
                Unplanned Intubation
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Sedation adverse event
              </p>
            </div>
          </div>
          <span
            className={`w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 ${
              flags.sedationUnplannedIntubation
                ? "bg-rose-600 border-rose-600 text-white"
                : "border-slate-300 bg-slate-50"
            }`}
          >
            {flags.sedationUnplannedIntubation && <Check className="w-3.5 h-3.5 stroke-[3]" />}
          </span>
        </button>

        <button
          id={`${idPrefix}-sedation-reversal`}
          type="button"
          disabled={disabled}
          onClick={toggleReversal}
          aria-pressed={flags.sedationReversalAgentUsed}
          className={`touch-btn w-full text-left rounded-2xl border-2 px-4 py-3 flex items-center justify-between gap-2.5 ${
            flags.sedationReversalAgentUsed
              ? "bg-amber-50 border-amber-600 text-amber-950 shadow-sm"
              : "bg-white border-slate-200 hover:border-slate-300 text-slate-900"
          }`}
        >
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                flags.sedationReversalAgentUsed
                  ? "bg-amber-600 text-white"
                  : "bg-slate-100 text-slate-700"
              }`}
            >
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <div className="font-bold text-sm leading-tight">
                Reversal Agent Used
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Naloxone / flumazenil
              </p>
            </div>
          </div>
          <span
            className={`w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 ${
              flags.sedationReversalAgentUsed
                ? "bg-amber-600 border-amber-600 text-white"
                : "border-slate-300 bg-slate-50"
            }`}
          >
            {flags.sedationReversalAgentUsed && <Check className="w-3.5 h-3.5 stroke-[3]" />}
          </span>
        </button>

        <button
          id={`${idPrefix}-escalation`}
          type="button"
          disabled={disabled}
          onClick={toggleEscalation}
          aria-pressed={flags.unplannedEscalationAdmission}
          className={`touch-btn w-full text-left rounded-2xl border-2 px-4 py-3 flex items-center justify-between gap-2.5 ${
            flags.unplannedEscalationAdmission
              ? "bg-rose-50 border-rose-600 text-rose-950 shadow-sm"
              : "bg-white border-slate-200 hover:border-slate-300 text-slate-900"
          }`}
        >
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                flags.unplannedEscalationAdmission
                  ? "bg-rose-600 text-white"
                  : "bg-slate-100 text-slate-700"
              }`}
            >
              <Hospital className="w-5 h-5" />
            </div>
            <div>
              <div className="font-bold text-sm leading-tight">
                Unplanned Escalation
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Admission / higher care
              </p>
            </div>
          </div>
          <span
            className={`w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 ${
              flags.unplannedEscalationAdmission
                ? "bg-rose-600 border-rose-600 text-white"
                : "border-slate-300 bg-slate-50"
            }`}
          >
            {flags.unplannedEscalationAdmission && <Check className="w-3.5 h-3.5 stroke-[3]" />}
          </span>
        </button>
      </div>
    </div>
  );
}
