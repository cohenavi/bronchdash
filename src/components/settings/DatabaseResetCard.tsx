"use client";

import { useState } from "react";
import { AlertTriangle, Trash2 } from "lucide-react";

interface DatabaseResetCardProps {
  onResetComplete: (result: {
    mode: "CLEAR_RECORDS" | "FACTORY_RESET";
    deletedCases: number;
    deletedCancellations: number;
  }) => Promise<void> | void;
  onError: (msg: string) => void;
}

export function DatabaseResetCard({
  onResetComplete,
  onError,
}: DatabaseResetCardProps) {
  const [pendingMode, setPendingMode] = useState<
    "CLEAR_RECORDS" | "FACTORY_RESET" | null
  >(null);
  const [confirmText, setConfirmText] = useState("");
  const [running, setRunning] = useState(false);

  const executeReset = async () => {
    if (!pendingMode || confirmText.trim().toUpperCase() !== "DELETE" || running) {
      return;
    }
    setRunning(true);
    try {
      const res = await fetch("/api/admin/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: pendingMode,
          confirm: "DELETE_ALL",
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Database reset failed");
      const mode = pendingMode;
      setPendingMode(null);
      setConfirmText("");
      await onResetComplete({
        mode,
        deletedCases: json.deletedCases ?? 0,
        deletedCancellations: json.deletedCancellations ?? 0,
      });
    } catch (err) {
      onError(err instanceof Error ? err.message : "Database reset failed");
    } finally {
      setRunning(false);
    }
  };

  return (
    <div
      id="database-reset-card"
      className="bg-white rounded-3xl border border-rose-200 p-6 shadow-xs space-y-4"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <Trash2 className="w-5 h-5 text-rose-700" />
          <h2 className="text-lg font-extrabold text-slate-900">
            Delete Database &amp; Start Fresh
          </h2>
        </div>
        <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-md bg-rose-100 text-rose-900">
          Destructive
        </span>
      </div>

      <p className="text-xs text-slate-600 leading-relaxed">
        Permanently erase case &amp; cancellation history to start fresh for a
        new go-live period, or factory-reset the entire local SQLite database
        back to clean defaults (0 cases, 0 cancellations).
      </p>

      {!pendingMode ? (
        <div className="flex flex-wrap gap-2.5">
          <button
            id="btn-clear-records-init"
            type="button"
            disabled={running}
            onClick={() => {
              setPendingMode("CLEAR_RECORDS");
              setConfirmText("");
            }}
            className="h-11 px-4 rounded-xl bg-rose-50 hover:bg-rose-100 border-2 border-rose-300 text-rose-950 font-bold text-sm flex items-center gap-2"
          >
            <Trash2 className="w-4 h-4" />
            Clear All Cases &amp; Cancellations
          </button>

          <button
            id="btn-factory-reset-init"
            type="button"
            disabled={running}
            onClick={() => {
              setPendingMode("FACTORY_RESET");
              setConfirmText("");
            }}
            className="h-11 px-4 rounded-xl bg-rose-700 hover:bg-rose-800 text-white font-bold text-sm flex items-center gap-2"
          >
            <AlertTriangle className="w-4 h-4" />
            Factory Reset Entire Database
          </button>
        </div>
      ) : (
        <div className="rounded-2xl bg-rose-50 border-2 border-rose-300 p-4 space-y-3">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 text-rose-700 shrink-0 mt-0.5" />
            <div className="text-xs text-rose-950 space-y-1">
              <p className="font-extrabold text-sm">
                {pendingMode === "CLEAR_RECORDS"
                  ? "Confirm: Clear All Case & Cancellation Records?"
                  : "Confirm: Factory Reset Entire Database?"}
              </p>
              <p>
                {pendingMode === "CLEAR_RECORDS"
                  ? "All logged procedure cases and same-day cancellations will be permanently deleted. Your custom rooms, complexity tiers, cancellation reasons, and metric goals will be kept."
                  : "All cases, cancellations, custom rooms, complexity tiers, cancellation reasons, and suite settings will be permanently deleted and restored to clean defaults (PIN 1234, 0 cases)."}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <label htmlFor="input-confirm-db-reset" className="sr-only">
              Type DELETE to confirm
            </label>
            <input
              id="input-confirm-db-reset"
              type="text"
              placeholder="Type DELETE to confirm"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              className="h-10 w-52 rounded-lg border border-rose-300 bg-white px-3 text-sm font-mono font-bold text-slate-900 focus:border-rose-700 focus:outline-none"
            />
            <button
              id="btn-confirm-db-reset"
              type="button"
              disabled={
                running || confirmText.trim().toUpperCase() !== "DELETE"
              }
              onClick={executeReset}
              className="h-10 px-4 rounded-lg bg-rose-700 hover:bg-rose-800 disabled:opacity-40 text-white font-bold text-xs"
            >
              {running ? "Deleting..." : "Confirm Permanent Delete"}
            </button>
            <button
              id="btn-cancel-db-reset"
              type="button"
              disabled={running}
              onClick={() => {
                setPendingMode(null);
                setConfirmText("");
              }}
              className="h-10 px-4 rounded-lg bg-white border border-slate-300 text-slate-700 font-bold text-xs"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
