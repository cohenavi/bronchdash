"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, Delete, Lock, ShieldCheck } from "lucide-react";

interface PinGateProps {
  suiteName: string;
  onUnlocked: () => Promise<void>;
}

export function PinGate({ suiteName, onUnlocked }: PinGateProps) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const submitPin = async (value: string) => {
    if (!value || submitting) return;
    setSubmitting(true);
    setError(null);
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
            <Lock className="w-7 h-7" />
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            Admin Settings Locked
          </h1>
          <p className="text-sm text-slate-600">
            Enter local suite PIN for <strong>{suiteName}</strong> to customize
            goals, rooms, tiers, and exports.
          </p>
          <p className="text-xs text-slate-500 font-medium">
            Default local PIN: <span className="font-mono font-bold text-slate-700">1234</span>
          </p>
        </div>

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
        </form>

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
