"use client";

import { useEffect, useState } from "react";
import { Check, Clock, Delete, Minus, Plus, X } from "lucide-react";

interface TimeKeypadModalProps {
  open: boolean;
  title: string;
  subtitle?: string;
  confirmLabel?: string;
  operationalDate: string; // YYYY-MM-DD
  initialIso: string | null;
  busy?: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onConfirm: (isoTimestamp: string, hhmm: string) => Promise<void> | void;
}

function isoToDigits(iso: string | null): string {
  const dt = iso ? new Date(iso) : new Date();
  const h = String(dt.getHours()).padStart(2, "0");
  const m = String(dt.getMinutes()).padStart(2, "0");
  return `${h}${m}`;
}

function digitsToMinutes(digits: string): number | null {
  if (digits.length !== 4) return null;
  const h = Number(digits.slice(0, 2));
  const m = Number(digits.slice(2, 4));
  if (!Number.isInteger(h) || !Number.isInteger(m)) return null;
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

function minutesToDigits(totalMinutes: number): string {
  const clamped = ((totalMinutes % 1440) + 1440) % 1440;
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, "0")}${String(m).padStart(2, "0")}`;
}

function combineOperationalDateAndDigits(
  operationalDate: string,
  digits: string
): string | null {
  const mins = digitsToMinutes(digits);
  if (mins === null) return null;
  const [y, m, d] = operationalDate.split("-").map(Number);
  const h = Math.floor(mins / 60);
  const min = mins % 60;
  const dt = new Date(y, (m || 1) - 1, d || 1, h, min, 0, 0);
  return dt.toISOString();
}

export function TimeKeypadModal({
  open,
  title,
  subtitle,
  confirmLabel,
  operationalDate,
  initialIso,
  busy = false,
  errorMessage = null,
  onClose,
  onConfirm,
}: TimeKeypadModalProps) {
  const [digits, setDigits] = useState<string>(() => isoToDigits(initialIso));
  const [freshPrefill, setFreshPrefill] = useState(true);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setDigits(isoToDigits(initialIso));
      setFreshPrefill(true);
      setLocalError(null);
    }
  }, [open, initialIso]);

  if (!open) return null;

  const displayH =
    digits.length >= 2
      ? digits.slice(0, 2)
      : digits.length === 1
      ? `${digits[0]}_`
      : "__";
  const displayM =
    digits.length >= 4
      ? digits.slice(2, 4)
      : digits.length === 3
      ? `${digits[2]}_`
      : "__";

  const parsedMinutes = digitsToMinutes(digits);
  const isComplete = digits.length === 4;
  const isValidTime = parsedMinutes !== null;
  const formattedHHMM = isValidTime
    ? `${digits.slice(0, 2)}:${digits.slice(2, 4)}`
    : null;

  const handleDigit = (d: string) => {
    setLocalError(null);
    if (freshPrefill) {
      setDigits(d);
      setFreshPrefill(false);
      return;
    }
    if (digits.length >= 4) return;
    setDigits((prev) => prev + d);
  };

  const handleBackspace = () => {
    setLocalError(null);
    setFreshPrefill(false);
    setDigits((prev) => prev.slice(0, -1));
  };

  const handleClear = () => {
    setLocalError(null);
    setFreshPrefill(false);
    setDigits("");
  };

  const handleNudge = (deltaMinutes: number) => {
    setLocalError(null);
    const base =
      digitsToMinutes(digits) ?? digitsToMinutes(isoToDigits(new Date().toISOString())) ?? 510;
    setDigits(minutesToDigits(base + deltaMinutes));
    setFreshPrefill(true);
  };

  const handleSetNow = () => {
    setLocalError(null);
    setDigits(isoToDigits(new Date().toISOString()));
    setFreshPrefill(true);
  };

  const handleSave = async () => {
    if (!isComplete || !isValidTime || !formattedHHMM) {
      setLocalError("Enter a valid 24-hour time (00:00 – 23:59).");
      return;
    }
    const iso = combineOperationalDateAndDigits(operationalDate, digits);
    if (!iso) {
      setLocalError("Invalid time value.");
      return;
    }
    await onConfirm(iso, formattedHHMM);
  };

  const activeError = localError || errorMessage;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="time-keypad-title"
      className="fixed inset-0 z-[60] bg-slate-950/65 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-900 text-teal-300 flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <h2
                id="time-keypad-title"
                className="text-lg font-extrabold text-slate-900 leading-tight"
              >
                {title}
              </h2>
              {subtitle && (
                <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>
              )}
            </div>
          </div>
          <button
            id="time-keypad-close"
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 flex items-center justify-center text-slate-700"
            aria-label="Close time keypad"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Large Digital Time Readout */}
          <div
            className={`rounded-2xl border-2 px-5 py-3.5 text-center ${
              isComplete && !isValidTime
                ? "bg-rose-50 border-rose-400 text-rose-900"
                : "bg-slate-900 border-slate-900 text-white"
            }`}
          >
            <div className="text-[11px] font-bold uppercase tracking-widest opacity-65">
              24-Hour Time ({operationalDate})
            </div>
            <div
              id="time-keypad-display"
              className="font-mono text-5xl font-black tracking-wider tabular-nums mt-1"
            >
              {displayH}
              <span className="opacity-60 mx-1">:</span>
              {displayM}
            </div>
            <div className="text-[11px] opacity-70 mt-1">
              {freshPrefill
                ? "Tap any digit to type exact HH:MM, or use +/- quick adjust"
                : isComplete && !isValidTime
                ? "Invalid 24-hour time (must be 00:00 – 23:59)"
                : "Enter 4 digits (e.g. 0830 for 08:30)"}
            </div>
          </div>

          {/* Quick +/- Minute Nudge Row */}
          <div className="grid grid-cols-5 gap-2">
            <button
              id="keypad-nudge-minus5"
              type="button"
              onClick={() => handleNudge(-5)}
              className="h-12 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-200 font-bold text-xs text-slate-800"
            >
              -5m
            </button>
            <button
              id="keypad-nudge-minus1"
              type="button"
              onClick={() => handleNudge(-1)}
              className="h-12 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-200 font-bold text-xs text-slate-800 flex items-center justify-center gap-0.5"
            >
              <Minus className="w-3.5 h-3.5" />
              1m
            </button>
            <button
              id="keypad-set-now"
              type="button"
              onClick={handleSetNow}
              className="h-12 rounded-xl border border-sky-300 bg-sky-50 hover:bg-sky-100 font-bold text-xs text-sky-900"
            >
              Now
            </button>
            <button
              id="keypad-nudge-plus1"
              type="button"
              onClick={() => handleNudge(1)}
              className="h-12 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-200 font-bold text-xs text-slate-800 flex items-center justify-center gap-0.5"
            >
              <Plus className="w-3.5 h-3.5" />
              1m
            </button>
            <button
              id="keypad-nudge-plus5"
              type="button"
              onClick={() => handleNudge(5)}
              className="h-12 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-200 font-bold text-xs text-slate-800"
            >
              +5m
            </button>
          </div>

          {activeError && (
            <div
              role="alert"
              className="rounded-xl bg-rose-50 border border-rose-300 px-3.5 py-2.5 text-xs font-bold text-rose-900 text-center"
            >
              {activeError}
            </div>
          )}

          {/* Oversized Gloved-Hand 0–9 Keypad */}
          <div className="grid grid-cols-3 gap-2.5">
            {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
              <button
                key={d}
                id={`time-key-${d}`}
                type="button"
                onClick={() => handleDigit(d)}
                className="touch-btn min-h-[60px] rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-900 font-mono font-extrabold text-2xl"
              >
                {d}
              </button>
            ))}
            <button
              id="time-key-clear"
              type="button"
              onClick={handleClear}
              className="touch-btn min-h-[60px] rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-sm"
            >
              Clear
            </button>
            <button
              id="time-key-0"
              type="button"
              onClick={() => handleDigit("0")}
              className="touch-btn min-h-[60px] rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-900 font-mono font-extrabold text-2xl"
            >
              0
            </button>
            <button
              id="time-key-backspace"
              type="button"
              onClick={handleBackspace}
              className="touch-btn min-h-[60px] rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center"
              aria-label="Backspace digit"
            >
              <Delete className="w-6 h-6" />
            </button>
          </div>

          {/* Primary Confirm CTA */}
          <button
            id="time-keypad-confirm"
            type="button"
            disabled={busy || !isComplete || !isValidTime}
            onClick={handleSave}
            className="touch-btn w-full min-h-[68px] rounded-2xl bg-teal-700 hover:bg-teal-600 disabled:opacity-45 text-white font-extrabold text-lg flex items-center justify-center gap-2 shadow-sm"
          >
            <Check className="w-6 h-6 stroke-[2.75]" />
            <span>
              {busy
                ? "Saving..."
                : confirmLabel ??
                  (formattedHHMM ? `Save Time (${formattedHHMM})` : "Save Time")}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
