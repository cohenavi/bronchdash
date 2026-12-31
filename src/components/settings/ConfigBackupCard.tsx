"use client";

import { useRef, useState } from "react";
import { Download, FileJson, Upload, CheckCircle2 } from "lucide-react";

interface ConfigImportSummary {
  rooms: number;
  physicians: number;
  complexityTiers: number;
  cancellationReasons: number;
  delayReasons: number;
}

interface ParsedConfigPreview {
  suiteName: string;
  rooms: number;
  physicians: number;
  complexityTiers: number;
  cancellationReasons: number;
  delayReasons: number;
}

interface ConfigBackupCardProps {
  onLoaded: (summary: ConfigImportSummary) => Promise<void>;
  onError: (msg: string) => void;
}

export function ConfigBackupCard({ onLoaded, onError }: ConfigBackupCardProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const [parsedPayload, setParsedPayload] = useState<unknown | null>(null);
  const [preview, setPreview] = useState<ParsedConfigPreview | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  const handleFileChange = async (file: File | null) => {
    setParseError(null);
    setParsedPayload(null);
    setPreview(null);
    setSelectedFileName(file ? file.name : null);
    if (!file) return;

    try {
      const text = await file.text();
      const obj = JSON.parse(text);
      if (
        !obj ||
        typeof obj !== "object" ||
        obj.schemaVersion !== 1 ||
        !obj.settings ||
        !Array.isArray(obj.rooms) ||
        !Array.isArray(obj.complexityTiers)
      ) {
        throw new Error(
          "Not a valid BronchDash configuration file (expected schemaVersion 1)."
        );
      }
      setParsedPayload(obj);
      setPreview({
        suiteName: String(obj.settings.suiteName ?? "Suite"),
        rooms: obj.rooms.length,
        physicians: Array.isArray(obj.physicians) ? obj.physicians.length : 0,
        complexityTiers: obj.complexityTiers.length,
        cancellationReasons: Array.isArray(obj.cancellationReasons)
          ? obj.cancellationReasons.length
          : 0,
        delayReasons: Array.isArray(obj.delayReasons)
          ? obj.delayReasons.length
          : 0,
      });
    } catch (err) {
      setParseError(
        err instanceof Error ? err.message : "Could not read JSON file"
      );
    }
  };

  const handleImport = async () => {
    if (!parsedPayload || importing) return;
    setImporting(true);
    try {
      const res = await fetch("/api/admin/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsedPayload),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Configuration import failed");
      }
      setSelectedFileName(null);
      setParsedPayload(null);
      setPreview(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      await onLoaded(json.summary);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Configuration import failed");
    } finally {
      setImporting(false);
    }
  };

  return (
    <div
      id="settings-config-backup-card"
      className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs space-y-4"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <FileJson className="w-5 h-5 text-teal-700" />
          <h2 className="text-lg font-extrabold text-slate-900">
            Save &amp; Load Suite Configuration
          </h2>
        </div>
        <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-md bg-teal-50 text-teal-900 border border-teal-200">
          Settings Only (.json)
        </span>
      </div>

      <p className="text-xs text-slate-600 leading-relaxed">
        Export your suite setup—rooms, attending physicians, complexity tiers &amp; default
        sedation, goals, delay/cancellation reasons, and TV layout—to a{" "}
        <code className="font-mono">.json</code> file. Ideal for quickly reloading your setup
        after a Factory Reset (excludes case records and Admin PIN).
      </p>

      <div className="flex flex-wrap items-center gap-3">
        <a
          id="btn-export-suite-config"
          href="/api/admin/config"
          className="h-11 px-4 rounded-xl bg-teal-700 hover:bg-teal-600 text-white font-bold text-sm inline-flex items-center gap-2"
        >
          <Download className="w-4 h-4" />
          Save Configuration (.json)
        </a>
      </div>

      <div className="pt-3 border-t border-slate-200 space-y-3">
        <label
          htmlFor="input-import-suite-config"
          className="block text-xs font-bold uppercase tracking-wider text-slate-500"
        >
          Load Configuration File (.json)
        </label>
        <div className="flex flex-wrap items-center gap-2.5">
          <input
            ref={fileInputRef}
            id="input-import-suite-config"
            type="file"
            accept=".json,application/json"
            onChange={(e) => void handleFileChange(e.target.files?.[0] ?? null)}
            className="text-xs text-slate-700 file:mr-3 file:py-2 file:px-3.5 file:rounded-xl file:border file:border-slate-300 file:bg-slate-50 file:text-xs file:font-bold file:text-slate-800 hover:file:bg-slate-100"
          />
          {preview && selectedFileName && (
            <button
              id="btn-confirm-import-config"
              type="button"
              disabled={importing}
              onClick={handleImport}
              className="h-10 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-bold text-xs inline-flex items-center gap-1.5"
            >
              <Upload className="w-4 h-4 text-teal-300" />
              {importing ? "Loading..." : `Apply "${selectedFileName}"`}
            </button>
          )}
        </div>

        {parseError && (
          <p className="text-xs font-bold text-rose-600">{parseError}</p>
        )}

        {preview && (
          <div
            id="config-import-preview"
            className="rounded-xl bg-teal-50 border border-teal-200 px-3.5 py-2.5 text-[11px] font-semibold text-teal-950 flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0" />
            <span>
              Ready to load <strong>{preview.suiteName}</strong>: {preview.rooms} rooms ·{" "}
              {preview.physicians} physicians · {preview.complexityTiers} tiers ·{" "}
              {preview.cancellationReasons} cancel reasons · {preview.delayReasons} delay
              reasons
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
