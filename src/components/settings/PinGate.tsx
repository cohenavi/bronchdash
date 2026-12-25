"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, CheckCircle2, Delete, KeyRound, Lock, ShieldCheck } from "lucide-react";

interface PinGateProps {
  suiteName: string;
  onUnlocked: () => Promise<void>;
}

export function PinGate({ suiteName: _suiteName, onUnlocked }: PinGateProps) {
  void _suiteName;
  const [mode, setMode] = useState<"unlock" | "change">("unlock");
  const [pin, setPin] = useState("");
  const [currentPin, setCurrentPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [confirmNewPin, setConfirmNewPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const submitPin = async (value: string) => {
    if (!value || submitting) return;
    setSubmitting(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch("/api/settings/verify-pin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin: value }),
      });
      if (!res.ok) {
        const body = await res.json();
        setError(body.error || "Incorrect PIN");
        setPin("");
        return;
      }
      await onUnlocked();
    } catch {
      setError("Unable to verify PIN");
    } finally {
      setSubmitting(false);
    }
  };

  const handleChangePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSuccess(null);

    if (newPin.length < 4 || newPin.length > 8) {
      setError("New PIN must be 4 to 8 digits.");
      return;
    }
    if (newPin !== confirmNewPin) {
      setError("New PIN and confirmation do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/settings/change-pin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPin, newPin }),
      });
      const body = await res.json();
      if (!res.ok) {
        setError(body.error || "Could not update PIN");
        return;
      }
      setCurrentPin("");
      setNewPin("");
      setConfirmNewPin("");
      setSuccess("PIN updated successfully.");
      setMode("unlock");
      await onUnlocked();
    } catch {
      setError("Unable to update PIN");
    } finally {
      setSubmitting(false);
    }
  };

  const appendDigit = (d: string) => {
    if (pin.length >= 8) return;
    const next = pin + d;
    setPin(next);
    setError(null);
  };

  return (
    <div className="min-h-screen bg-[#f3f6fa] flex items-center justify-center p-6">
      <div className="bg-white rounded-3xl border border-slate-200 shadow-lg max-w-md w-full p-8 space-y-6">
        <div className="text-center space-y-2">
          <div className="w-14 h-14 rounded-2xl bg-slate-900 text-teal-300 flex items-center justify-center mx-auto">
            {mode === "unlock" ? (
              <Lock className="w-7 h-7" />
            ) : (
              <KeyRound className="w-7 h-7" />
            )}
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            {mode === "unlock" ? "Admin Settings Locked" : "Change Admin PIN"}
          </h1>
        </div>

        {mode === "unlock" ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitPin(pin);
            }}
            className="space-y-4"
          >
            <div>
              <label htmlFor="admin-pin-input" className="sr-only">
                Admin PIN
              </label>
              <input
                id="admin-pin-input"
                type="password"
                inputMode="numeric"
                autoFocus
                value={pin}
                onChange={(e) => {
                  setPin(e.target.value.replace(/\D/g, "").slice(0, 8));
                  setError(null);
                }}
                placeholder="Enter PIN"
                className="w-full h-14 rounded-2xl border-2 border-slate-300 focus:border-slate-900 focus:outline-none text-center font-mono text-2xl tracking-[0.4em] text-slate-900 bg-slate-50"
              />
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm font-semibold px-4 py-2.5 text-center"
              >
                {error}
              </div>
            )}

            {success && (
              <div
                role="status"
                className="rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm font-semibold px-4 py-2.5 flex items-center justify-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                <span>{success}</span>
              </div>
            )}

            {/* Touch-Friendly Keypad */}
            <div className="grid grid-cols-3 gap-2.5">
              {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => appendDigit(d)}
                  className="h-14 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 font-mono font-bold text-xl transition-colors"
                >
                  {d}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setPin("");
                  setError(null);
                }}
                className="h-14 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-sm"
              >
                Clear
              </button>
              <button
                type="button"
                onClick={() => appendDigit("0")}
                className="h-14 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 font-mono font-bold text-xl"
              >
                0
              </button>
              <button
                type="button"
                onClick={() => setPin((p) => p.slice(0, -1))}
                className="h-14 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center"
                aria-label="Backspace"
              >
                <Delete className="w-5 h-5" />
              </button>
            </div>

            <button
              id="btn-unlock-settings"
              type="submit"
              disabled={submitting || pin.length < 4}
              className="w-full h-14 rounded-2xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-bold text-base flex items-center justify-center gap-2 shadow-sm"
            >
              <ShieldCheck className="w-5 h-5 text-teal-300" />
              {submitting ? "Verifying..." : "Unlock Settings"}
            </button>

            <button
              id="btn-open-change-pin"
              type="button"
              onClick={() => {
                setError(null);
                setSuccess(null);
                setMode("change");
              }}
              className="w-full h-11 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold text-sm flex items-center justify-center gap-2"
            >
              <KeyRound className="w-4 h-4 text-slate-500" />
              Change PIN Code
            </button>
          </form>
        ) : (
          <form onSubmit={handleChangePin} className="space-y-4">
            <div>
              <label
                htmlFor="change-pin-current"
                className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5"
              >
                Current PIN
              </label>
              <input
                id="change-pin-current"
                type="password"
                inputMode="numeric"
                autoFocus
                required
                value={currentPin}
                onChange={(e) => {
                  setCurrentPin(e.target.value.replace(/\D/g, "").slice(0, 8));
                  setError(null);
                }}
                placeholder="Enter current PIN"
                className="w-full h-12 rounded-xl border-2 border-slate-300 focus:border-slate-900 focus:outline-none px-4 font-mono text-lg tracking-[0.3em] text-slate-900 bg-slate-50"
              />
            </div>

            <div>
              <label
                htmlFor="change-pin-new"
                className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5"
              >
                New PIN (4–8 digits)
              </label>
              <input
                id="change-pin-new"
                type="password"
                inputMode="numeric"
                required
                value={newPin}
                onChange={(e) => {
                  setNewPin(e.target.value.replace(/\D/g, "").slice(0, 8));
                  setError(null);
                }}
                placeholder="Enter new PIN"
                className="w-full h-12 rounded-xl border-2 border-slate-300 focus:border-slate-900 focus:outline-none px-4 font-mono text-lg tracking-[0.3em] text-slate-900 bg-slate-50"
              />
            </div>

            <div>
              <label
                htmlFor="change-pin-confirm"
                className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5"
              >
                Confirm New PIN
              </label>
              <input
                id="change-pin-confirm"
                type="password"
                inputMode="numeric"
                required
                value={confirmNewPin}
                onChange={(e) => {
                  setConfirmNewPin(e.target.value.replace(/\D/g, "").slice(0, 8));
                  setError(null);
                }}
                placeholder="Re-enter new PIN"
                className="w-full h-12 rounded-xl border-2 border-slate-300 focus:border-slate-900 focus:outline-none px-4 font-mono text-lg tracking-[0.3em] text-slate-900 bg-slate-50"
              />
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm font-semibold px-4 py-2.5 text-center"
              >
                {error}
              </div>
            )}

            <div className="flex flex-col gap-2.5 pt-1">
              <button
                id="btn-submit-change-pin"
                type="submit"
                disabled={
                  submitting ||
                  currentPin.length < 4 ||
                  newPin.length < 4 ||
                  confirmNewPin.length < 4
                }
                className="w-full h-12 rounded-2xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-bold text-sm flex items-center justify-center gap-2"
              >
                <KeyRound className="w-4 h-4 text-teal-300" />
                {submitting ? "Updating PIN..." : "Update PIN & Unlock"}
              </button>
              <button
                id="btn-cancel-change-pin"
                type="button"
                onClick={() => {
                  setMode("unlock");
                  setError(null);
                  setCurrentPin("");
                  setNewPin("");
                  setConfirmNewPin("");
                }}
                className="w-full h-11 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold text-sm"
              >
                Back to PIN Unlock
              </button>
            </div>
          </form>
        )}

        <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-sm">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-slate-600 hover:text-slate-900 font-semibold"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Launchpad
          </Link>
          <Link
            href="/logger"
            className="text-teal-700 hover:text-teal-900 font-semibold"
          >
            Open Logger →
          </Link>
        </div>
      </div>
    </div>
  );
}
