"use client";

import { useState } from "react";
import { CalendarX2, X } from "lucide-react";
import { CancellationReasonDto, ComplexityTierDto } from "./types";

interface CancellationModalProps {
  open: boolean;
  reasons: CancellationReasonDto[];
  tiers: ComplexityTierDto[];
  submitting: boolean;
  onClose: () => void;
  onSubmit: (reasonId: string, complexityTierId: string | null) => Promise<void>;
}

export function CancellationModal({
  open,
  reasons,
  tiers,
  submitting,
  onClose,
  onSubmit,
}: CancellationModalProps) {
  const [selectedTierId, setSelectedTierId] = useState<string | null>(null);

  if (!open) return null;

  const handleSelectReason = async (reasonId: string) => {
    await onSubmit(reasonId, selectedTierId);
    setSelectedTierId(null);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cancel-modal-title"
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-6 py-5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center">
              <CalendarX2 className="w-6 h-6" />
            </div>
            <div>
              <h2 id="cancel-modal-title" className="text-xl font-bold text-slate-900">
                Log Same-Day Cancellation / No-Show
              </h2>
              <p className="text-xs text-slate-600">
                Optional complexity tier, then tap root cause to log immediately (Zero PHI)
              </p>
            </div>
          </div>
          <button
            id="cancel-modal-close"
            type="button"
            onClick={onClose}
            className="w-12 h-12 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 flex items-center justify-center text-slate-700"
            aria-label="Close cancellation dialog"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-6">
          {/* Optional Complexity Tier */}
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2.5">
              1. Procedure Complexity (Optional)
            </p>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => setSelectedTierId(null)}
                className={`min-h-[52px] px-4 rounded-xl border-2 text-sm font-bold transition-colors ${
                  selectedTierId === null
                    ? "bg-slate-900 border-slate-900 text-white"
                    : "bg-white border-slate-200 text-slate-700 hover:border-slate-300"
                }`}
              >
                Unspecified
              </button>
              {tiers.map((tier) => (
                <button
                  key={tier.id}
                  type="button"
                  onClick={() => setSelectedTierId(tier.id)}
                  className={`min-h-[52px] px-4 rounded-xl border-2 text-sm font-bold flex items-center gap-2 transition-colors ${
                    selectedTierId === tier.id
                      ? "bg-slate-900 border-slate-900 text-white"
                      : "bg-white border-slate-200 text-slate-800 hover:border-slate-300"
                  }`}
                >
                  <span
                    className="w-3 h-3 rounded-full shrink-0"
                    style={{ backgroundColor: tier.colorHex }}
                  />
                  {tier.name}
                </button>
              ))}
            </div>
          </div>

          {/* 1-Tap Root Cause Grid */}
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2.5">
              2. Tap Root Cause to Record
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {reasons.map((reason) => (
                <button
                  key={reason.id}
                  id={`cancel-reason-${reason.id}`}
                  type="button"
                  disabled={submitting}
                  onClick={() => handleSelectReason(reason.id)}
                  className="touch-btn w-full rounded-2xl border-2 border-slate-200 hover:border-amber-500 hover:bg-amber-50/70 bg-white px-5 py-4 text-left font-bold text-base text-slate-900 flex items-center justify-between shadow-xs disabled:opacity-50"
                >
                  <span>{reason.label}</span>
                  <span className="text-xs font-semibold uppercase tracking-wide text-amber-700 bg-amber-100 px-2.5 py-1 rounded-lg">
                    Log
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
