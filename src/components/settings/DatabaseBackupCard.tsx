"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Download,
  HardDrive,
  History,
  RefreshCw,
  RotateCcw,
  Upload,
} from "lucide-react";

interface SnapshotItem {
  filename: string;
  source: "backups" | "safety";
  sizeBytes: number;
  modifiedAt: string;
}

interface DatabaseBackupCardProps {
  onRestored: (info: { cases: number; rooms: number; physicians: number }) => Promise<void>;
  onError: (msg: string) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function DatabaseBackupCard({
  onRestored,
  onError,
}: DatabaseBackupCardProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [restoring, setRestoring] = useState(false);

  const [snapshots, setSnapshots] = useState<SnapshotItem[]>([]);
  const [backupsDir, setBackupsDir] = useState<string>("/data/backups");
  const [loadingSnapshots, setLoadingSnapshots] = useState(false);
  const [confirmingKey, setConfirmingKey] = useState<string | null>(null);
  const [rollingBackKey, setRollingBackKey] = useState<string | null>(null);

  const loadSnapshots = useCallback(async () => {
    setLoadingSnapshots(true);
    try {
      const res = await fetch("/api/admin/backups", { cache: "no-store" });
      if (!res.ok) return;
      const json = await res.json();
      setSnapshots(Array.isArray(json.snapshots) ? json.snapshots : []);
      if (typeof json.backupsDir === "string") {
        setBackupsDir(json.backupsDir);
      }
    } catch {
      // Non-fatal: keep existing list
    } finally {
      setLoadingSnapshots(false);
    }
  }, []);

  useEffect(() => {
    void loadSnapshots();
  }, [loadSnapshots]);

  const handleRestore = async () => {
    if (!selectedFile || restoring) return;
    setRestoring(true);
    try {
      const formData = new FormData();
      formData.append("file", selectedFile);
      const res = await fetch("/api/admin/restore", {
        method: "POST",
        body: formData,
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Database restore failed");
      }
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      await onRestored(json.restored);
      await loadSnapshots();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Database restore failed");
    } finally {
      setRestoring(false);
    }
  };

  const handleRollback = async (snap: SnapshotItem) => {
    const key = `${snap.source}:${snap.filename}`;
    if (rollingBackKey) return;
    setRollingBackKey(key);
    try {
      const res = await fetch("/api/admin/backups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filename: snap.filename, source: snap.source }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Snapshot rollback failed");
      }
      setConfirmingKey(null);
      await onRestored(json.restored);
      await loadSnapshots();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Snapshot rollback failed");
    } finally {
      setRollingBackKey(null);
    }
  };

  return (
    <div
      id="settings-backup-restore-card"
      className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs space-y-4"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <HardDrive className="w-5 h-5 text-sky-700" />
          <h2 className="text-lg font-extrabold text-slate-900">
            SQLite Backup &amp; Restore
          </h2>
        </div>
        <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-md bg-sky-50 text-sky-900 border border-sky-200">
          Zero-PHI Local DB
        </span>
      </div>

      <p className="text-xs text-slate-600 leading-relaxed">
        Download a clean, transactionally consistent snapshot of the local SQLite database
        (<code className="font-mono">.db</code>), restore from an uploaded file, or roll
        back directly to a saved snapshot. Docker deployments save rolling startup
        snapshots automatically in <code className="font-mono">/data/backups</code>.
      </p>

      <div className="flex flex-wrap items-center gap-3">
        <a
          id="btn-download-sqlite-backup"
          href="/api/admin/backup"
          className="h-11 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm inline-flex items-center gap-2"
        >
          <Download className="w-4 h-4 text-teal-300" />
          Download SQLite Backup (.db)
        </a>
      </div>

      {/* Saved Snapshots & 1-Click Rollback */}
      <div className="pt-3 border-t border-slate-200 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
            <History className="w-3.5 h-3.5 text-slate-500" />
            Saved Snapshots &amp; Rollback
          </div>
          <button
            id="btn-refresh-snapshots"
            type="button"
            disabled={loadingSnapshots}
            onClick={() => void loadSnapshots()}
            className="h-8 px-2.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-bold text-slate-700 inline-flex items-center gap-1 disabled:opacity-50"
          >
            <RefreshCw
              className={`w-3 h-3 ${loadingSnapshots ? "animate-spin" : ""}`}
            />
            Refresh
          </button>
        </div>

        {snapshots.length === 0 ? (
          <p className="text-xs text-slate-500 bg-slate-50 border border-dashed border-slate-300 rounded-xl px-3.5 py-3">
            No saved snapshots found in{" "}
            <code className="font-mono text-[11px]">{backupsDir}</code>. Startup
            snapshots appear automatically in Docker deployments, and pre-restore safety
            copies appear after any restore.
          </p>
        ) : (
          <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
            {snapshots.map((snap) => {
              const key = `${snap.source}:${snap.filename}`;
              const isConfirming = confirmingKey === key;
              const isRollingBack = rollingBackKey === key;
              return (
                <div
                  key={key}
                  className="rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`text-[10px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded-md border ${
                          snap.source === "backups"
                            ? "bg-sky-50 text-sky-900 border-sky-200"
                            : "bg-amber-50 text-amber-900 border-amber-200"
                        }`}
                      >
                        {snap.source === "backups" ? "Startup" : "Pre-Restore"}
                      </span>
                      <span className="font-mono text-xs font-bold text-slate-900 truncate">
                        {snap.filename}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 tabular-nums">
                      {formatTimestamp(snap.modifiedAt)} · {formatBytes(snap.sizeBytes)}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {!isConfirming ? (
                      <>
                        <a
                          href={`/api/admin/backups?download=${encodeURIComponent(
                            snap.filename
                          )}&source=${snap.source}`}
                          className="h-8 px-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-[11px] font-bold text-slate-700 inline-flex items-center gap-1"
                        >
                          <Download className="w-3 h-3" />
                          Download
                        </a>
                        <button
                          type="button"
                          disabled={Boolean(rollingBackKey)}
                          onClick={() => setConfirmingKey(key)}
                          className="h-8 px-2.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-[11px] font-bold text-amber-950 inline-flex items-center gap-1 disabled:opacity-50"
                        >
                          <RotateCcw className="w-3 h-3" />
                          Roll Back
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={isRollingBack}
                          onClick={() => setConfirmingKey(null)}
                          className="h-8 px-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-[11px] font-bold text-slate-700"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={isRollingBack}
                          onClick={() => void handleRollback(snap)}
                          className="h-8 px-3 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white text-[11px] font-extrabold inline-flex items-center gap-1"
                        >
                          <RotateCcw className="w-3 h-3" />
                          {isRollingBack ? "Rolling back..." : "Confirm Roll Back"}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
        <p className="text-[11px] text-slate-500">
          Rolling back automatically saves a pre-restore safety copy of the current DB
          first. If a snapshot is from an older app version, restart the container so
          pending migrations run.
        </p>
      </div>

      <div className="pt-3 border-t border-slate-200 space-y-3">
        <label
          htmlFor="input-restore-sqlite"
          className="block text-xs font-bold uppercase tracking-wider text-slate-500"
        >
          Restore from Backup File (.db)
        </label>
        <div className="flex flex-wrap items-center gap-2.5">
          <input
            ref={fileInputRef}
            id="input-restore-sqlite"
            type="file"
            accept=".db,.sqlite,.sqlite3,application/octet-stream"
            onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
            className="text-xs text-slate-700 file:mr-3 file:py-2 file:px-3.5 file:rounded-xl file:border file:border-slate-300 file:bg-slate-50 file:text-xs file:font-bold file:text-slate-800 hover:file:bg-slate-100"
          />
          {selectedFile && (
            <button
              id="btn-confirm-restore-sqlite"
              type="button"
              disabled={restoring}
              onClick={handleRestore}
              className="h-10 px-4 rounded-xl bg-sky-700 hover:bg-sky-600 disabled:opacity-50 text-white font-bold text-xs inline-flex items-center gap-1.5"
            >
              <Upload className="w-4 h-4" />
              {restoring ? "Restoring..." : `Restore "${selectedFile.name}"`}
            </button>
          )}
        </div>
        {selectedFile && (
          <p className="text-[11px] font-semibold text-amber-800 flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            Restoring replaces the active database (a pre-restore safety snapshot is saved automatically).
          </p>
        )}
      </div>
    </div>
  );
}
