"use client";

import { useRef, useState } from "react";
import { Download, HardDrive, Upload, AlertTriangle } from "lucide-react";

interface DatabaseBackupCardProps {
  onRestored: (info: { cases: number; rooms: number; physicians: number }) => Promise<void>;
  onError: (msg: string) => void;
}

export function DatabaseBackupCard({
  onRestored,
  onError,
}: DatabaseBackupCardProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [restoring, setRestoring] = useState(false);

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
    } catch (err) {
      onError(err instanceof Error ? err.message : "Database restore failed");
    } finally {
      setRestoring(false);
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
        (<code className="font-mono">.db</code>) or restore from a previous backup. Docker
        deployments also save rolling startup snapshots automatically in{" "}
        <code className="font-mono">/data/backups</code>.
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
