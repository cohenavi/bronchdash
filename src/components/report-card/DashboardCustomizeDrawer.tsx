"use client";

import { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Delete,
  Eye,
  EyeOff,
  Lock,
  Plus,
  RotateCcw,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from "lucide-react";
import {
  DASHBOARD_WIDGET_CATALOG,
  DashboardConfig,
  DashboardRow,
  DashboardTheme,
  DashboardTimeframe,
  DashboardWidgetConfig,
  DashboardWidgetId,
  DEFAULT_DASHBOARD_CONFIG,
  KpiChartStyle,
  MixDisplayStyle,
  WidgetSize,
} from "@/lib/dashboard-config";

interface DashboardCustomizeDrawerProps {
  open: boolean;
  authorized: boolean;
  config: DashboardConfig;
  saving: boolean;
  onUnlocked: () => Promise<void>;
  onChangeDraft: (next: DashboardConfig) => void;
  onSave: (next: DashboardConfig) => Promise<void>;
  onCancel: () => void;
}

const CATALOG_MAP = new Map(DASHBOARD_WIDGET_CATALOG.map((c) => [c.id, c]));

export function DashboardCustomizeDrawer({
  open,
  authorized,
  config,
  saving,
  onUnlocked,
  onChangeDraft,
  onSave,
  onCancel,
}: DashboardCustomizeDrawerProps) {
  const [pin, setPin] = useState("");
  const [pinError, setPinError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);

  if (!open) return null;

  const submitPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pin || verifying) return;
    setVerifying(true);
    setPinError(null);
    try {
      const res = await fetch("/api/settings/verify-pin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin }),
      });
      if (!res.ok) {
        const body = await res.json();
        setPinError(body.error || "Incorrect PIN");
        setPin("");
        return;
      }
      setPin("");
      await onUnlocked();
    } catch {
      setPinError("Unable to verify PIN");
    } finally {
      setVerifying(false);
    }
  };

  if (!authorized) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="tv-pin-modal-title"
        className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-[2px] flex items-center justify-center p-4"
      >
        <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-sm w-full p-6 space-y-5 text-slate-900">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-slate-900 text-teal-300 flex items-center justify-center">
                <Lock className="w-5 h-5" />
              </div>
              <h2 id="tv-pin-modal-title" className="text-lg font-extrabold">
                TV Settings Locked
              </h2>
            </div>
            <button
              id="btn-tv-pin-close"
              type="button"
              onClick={onCancel}
              className="w-9 h-9 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 flex items-center justify-center text-slate-600"
              aria-label="Close PIN prompt"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={submitPin} className="space-y-3.5">
            <label htmlFor="tv-admin-pin-input" className="sr-only">
              Admin PIN
            </label>
            <input
              id="tv-admin-pin-input"
              type="password"
              inputMode="numeric"
              autoFocus
              value={pin}
              onChange={(e) => {
                setPin(e.target.value.replace(/\D/g, "").slice(0, 8));
                setPinError(null);
              }}
              placeholder="Enter Admin PIN"
              className="w-full h-12 rounded-2xl border-2 border-slate-300 focus:border-slate-900 focus:outline-none text-center font-mono text-xl tracking-[0.35em] bg-slate-50"
            />

            {pinError && (
              <div
                role="alert"
                className="rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold px-3 py-2 text-center"
              >
                {pinError}
              </div>
            )}

            <div className="grid grid-cols-3 gap-2">
              {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() =>
                    setPin((p) => (p.length < 8 ? p + d : p))
                  }
                  className="h-12 rounded-xl bg-slate-100 hover:bg-slate-200 font-mono font-bold text-lg"
                >
                  {d}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setPin("");
                  setPinError(null);
                }}
                className="h-12 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700"
              >
                Clear
              </button>
              <button
                type="button"
                onClick={() =>
                  setPin((p) => (p.length < 8 ? p + "0" : p))
                }
                className="h-12 rounded-xl bg-slate-100 hover:bg-slate-200 font-mono font-bold text-lg"
              >
                0
              </button>
              <button
                type="button"
                onClick={() => setPin((p) => p.slice(0, -1))}
                className="h-12 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-700"
                aria-label="Backspace"
              >
                <Delete className="w-4 h-4" />
              </button>
            </div>

            <button
              id="btn-tv-pin-unlock"
              type="submit"
              disabled={verifying || pin.length < 4}
              className="w-full h-12 rounded-2xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-bold text-sm flex items-center justify-center gap-2"
            >
              <ShieldCheck className="w-4 h-4 text-teal-300" />
              {verifying ? "Verifying..." : "Unlock TV Customization"}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const updateWidget = (
    id: DashboardWidgetId,
    patch: Partial<DashboardWidgetConfig>
  ) => {
    const nextWidgets = config.widgets.map((w) =>
      w.id === id ? { ...w, ...patch } : w
    );
    onChangeDraft({ ...config, widgets: nextWidgets });
  };

  const reorderInRow = (row: DashboardRow, id: DashboardWidgetId, delta: -1 | 1) => {
    const rowItems = config.widgets
      .filter((w) => w.visible && w.row === row)
      .sort((a, b) => a.order - b.order);
    const idx = rowItems.findIndex((w) => w.id === id);
    const targetIdx = idx + delta;
    if (idx < 0 || targetIdx < 0 || targetIdx >= rowItems.length) return;

    const swapped = [...rowItems];
    [swapped[idx], swapped[targetIdx]] = [swapped[targetIdx], swapped[idx]];
    const orderMap = new Map(swapped.map((w, i) => [w.id, i]));

    onChangeDraft({
      ...config,
      widgets: config.widgets.map((w) =>
        orderMap.has(w.id) ? { ...w, order: orderMap.get(w.id)! } : w
      ),
    });
  };

  const moveRow = (id: DashboardWidgetId, nextRow: DashboardRow) => {
    const maxOrder = config.widgets
      .filter((w) => w.visible && w.row === nextRow)
      .reduce((m, w) => Math.max(m, w.order), -1);
    updateWidget(id, { row: nextRow, order: maxOrder + 1 });
  };

  const showWidget = (id: DashboardWidgetId) => {
    const meta = CATALOG_MAP.get(id);
    const targetRow = meta?.defaultRow ?? "bottom";
    const maxOrder = config.widgets
      .filter((w) => w.visible && w.row === targetRow)
      .reduce((m, w) => Math.max(m, w.order), -1);
    updateWidget(id, { visible: true, row: targetRow, order: maxOrder + 1 });
  };

  const visibleTop = config.widgets
    .filter((w) => w.visible && w.row === "top")
    .sort((a, b) => a.order - b.order);
  const visibleBottom = config.widgets
    .filter((w) => w.visible && w.row === "bottom")
    .sort((a, b) => a.order - b.order);
  const hiddenWidgets = config.widgets.filter((w) => !w.visible);

  const renderWidgetRow = (
    w: DashboardWidgetConfig,
    idx: number,
    totalInRow: number
  ) => {
    const meta = CATALOG_MAP.get(w.id);
    if (!meta) return null;

    return (
      <div
        key={w.id}
        id={`customizer-widget-${w.id}`}
        className="rounded-2xl border border-slate-200 bg-slate-50/90 p-3 space-y-2.5"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="font-bold text-sm text-slate-900 truncate">
              {meta.title}
            </div>
            <div className="text-[11px] text-slate-500 truncate">
              {meta.description}
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              id={`btn-move-up-${w.id}`}
              type="button"
              disabled={idx === 0}
              onClick={() => reorderInRow(w.row, w.id, -1)}
              className="w-8 h-8 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-30 flex items-center justify-center text-slate-700"
              aria-label={`Move ${meta.title} earlier`}
            >
              <ArrowUp className="w-4 h-4" />
            </button>
            <button
              id={`btn-move-down-${w.id}`}
              type="button"
              disabled={idx === totalInRow - 1}
              onClick={() => reorderInRow(w.row, w.id, 1)}
              className="w-8 h-8 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-30 flex items-center justify-center text-slate-700"
              aria-label={`Move ${meta.title} later`}
            >
              <ArrowDown className="w-4 h-4" />
            </button>
            <button
              id={`btn-hide-${w.id}`}
              type="button"
              disabled={visibleTop.length + visibleBottom.length <= 1}
              onClick={() => updateWidget(w.id, { visible: false })}
              className="h-8 px-2.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 disabled:opacity-30 text-rose-800 text-xs font-bold inline-flex items-center gap-1"
              title="Hide card from TV Dashboard"
            >
              <EyeOff className="w-3.5 h-3.5" />
              Hide
            </button>
          </div>
        </div>

        {/* Row placement, width, & visualization mode */}
        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-200/70">
          <select
            aria-label={`${meta.title} row placement`}
            value={w.row}
            onChange={(e) => moveRow(w.id, e.target.value as DashboardRow)}
            className="h-8 rounded-lg border border-slate-300 bg-white px-2 text-xs font-bold text-slate-800"
          >
            <option value="top">Top Row</option>
            <option value="bottom">Bottom Row</option>
          </select>

          {w.row === "bottom" && (
            <select
              aria-label={`${meta.title} width`}
              value={w.size}
              onChange={(e) =>
                updateWidget(w.id, { size: e.target.value as WidgetSize })
              }
              className="h-8 rounded-lg border border-slate-300 bg-white px-2 text-xs font-bold text-slate-800"
            >
              <option value="compact">Compact Width</option>
              <option value="standard">Standard Width</option>
              <option value="wide">Wide Width</option>
            </select>
          )}

          {meta.supportsChartStyle && (
            <select
              id={`select-chart-style-${w.id}`}
              aria-label={`${meta.title} chart style`}
              value={w.chartStyle ?? "bar"}
              onChange={(e) =>
                updateWidget(w.id, {
                  chartStyle: e.target.value as KpiChartStyle,
                })
              }
              className="h-8 rounded-lg border border-sky-300 bg-sky-50 px-2 text-xs font-bold text-sky-950"
            >
              <option value="bar">Bar Chart</option>
              <option value="line">Line Chart</option>
              <option value="area">Area Sparkline</option>
              <option value="none">Numbers Only</option>
            </select>
          )}

          {meta.supportsMixStyle && (
            <select
              id={`select-mix-style-${w.id}`}
              aria-label={`${meta.title} mix visualization`}
              value={w.mixStyle ?? "stacked"}
              onChange={(e) =>
                updateWidget(w.id, {
                  mixStyle: e.target.value as MixDisplayStyle,
                })
              }
              className="h-8 rounded-lg border border-sky-300 bg-sky-50 px-2 text-xs font-bold text-sky-950"
            >
              <option value="stacked">Stacked Bar + Table</option>
              <option value="donut">Donut Chart</option>
              <option value="bars">Horizontal Tier Bars</option>
            </select>
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="tv-customizer-title"
      className="fixed inset-0 z-50 bg-slate-950/40 flex justify-end"
    >
      <div className="bg-white text-slate-900 w-full max-w-lg h-full shadow-2xl border-l border-slate-200 flex flex-col">
        {/* Drawer Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-900 text-white">
          <div className="flex items-center gap-2.5">
            <SlidersHorizontal className="w-5 h-5 text-teal-300" />
            <div>
              <h2 id="tv-customizer-title" className="text-base font-extrabold">
                Customize TV Dashboard
              </h2>
              <p className="text-[11px] text-slate-300">
                Live preview updates immediately · Save to sync across wallboards
              </p>
            </div>
          </div>
          <button
            id="btn-close-tv-customizer"
            type="button"
            onClick={onCancel}
            className="w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 flex items-center justify-center text-slate-200"
            aria-label="Close TV customizer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {/* Display & Visualization Preferences */}
          <section className="space-y-3.5">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
              Display Theme &amp; Data View
            </h3>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Wallboard Theme
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: "light", label: "Daylight" },
                    { id: "dark", label: "Dark TV" },
                    { id: "high_contrast", label: "High Contrast" },
                  ] as Array<{ id: DashboardTheme; label: string }>
                ).map((t) => (
                  <button
                    key={t.id}
                    id={`btn-theme-${t.id}`}
                    type="button"
                    onClick={() => onChangeDraft({ ...config, theme: t.id })}
                    className={`h-10 rounded-xl border-2 text-xs font-bold transition-colors ${
                      config.theme === t.id
                        ? "bg-slate-900 border-slate-900 text-white"
                        : "bg-white border-slate-200 text-slate-700 hover:border-slate-400"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Hero Timeframe Focus
                </label>
                <select
                  id="select-tv-timeframe"
                  value={config.primaryTimeframe}
                  onChange={(e) =>
                    onChangeDraft({
                      ...config,
                      primaryTimeframe: e.target.value as DashboardTimeframe,
                    })
                  }
                  className="w-full h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold"
                >
                  <option value="last_week">Last Week (Mon–Sun)</option>
                  <option value="four_week">Rolling 4-Week (Monthly)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Auto-Refresh Interval
                </label>
                <select
                  id="select-tv-refresh"
                  value={config.refreshSeconds}
                  onChange={(e) =>
                    onChangeDraft({
                      ...config,
                      refreshSeconds: Number(e.target.value) as 0 | 15 | 30 | 60,
                    })
                  }
                  className="w-full h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold"
                >
                  <option value={15}>Every 15 seconds</option>
                  <option value={30}>Every 30 seconds</option>
                  <option value={60}>Every 60 seconds</option>
                  <option value={0}>Manual only</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap gap-3 pt-1">
              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.showGoalLines}
                  onChange={(e) =>
                    onChangeDraft({ ...config, showGoalLines: e.target.checked })
                  }
                  className="w-4 h-4 accent-slate-900"
                />
                Goal Lines on Charts
              </label>
              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.showDeltas}
                  onChange={(e) =>
                    onChangeDraft({ ...config, showDeltas: e.target.checked })
                  }
                  className="w-4 h-4 accent-slate-900"
                />
                4-Wk Deltas
              </label>
              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.kioskMode}
                  onChange={(e) =>
                    onChangeDraft({ ...config, kioskMode: e.target.checked })
                  }
                  className="w-4 h-4 accent-slate-900"
                />
                Clean Kiosk Header
              </label>
            </div>
          </section>

          {/* TV Playlist / Auto-Rotation Mode */}
          <section className="space-y-2.5 pt-4 border-t border-slate-200">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                TV Playlist Auto-Rotation
              </h3>
              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                <input
                  id="chk-tv-playlist-enabled"
                  type="checkbox"
                  checked={config.playlist.enabled}
                  onChange={(e) =>
                    onChangeDraft({
                      ...config,
                      playlist: {
                        ...config.playlist,
                        enabled: e.target.checked,
                        slides:
                          config.playlist.slides.length >= 2
                            ? config.playlist.slides
                            : ["report_card", "live_board"],
                      },
                    })
                  }
                  className="w-4 h-4 accent-teal-700"
                />
                Enable Auto-Rotation
              </label>
            </div>
            <p className="text-[11px] text-slate-500">
              Automatically cycle the wallboard between the Weekly Quality Report Card and Today&apos;s Live Suite Status (zero physician info on TV).
            </p>
            {config.playlist.enabled && (
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-700">
                    Rotate Every
                  </span>
                  <div className="flex gap-1.5">
                    {([30, 45, 60, 90] as const).map((sec) => (
                      <button
                        key={sec}
                        id={`btn-playlist-interval-${sec}`}
                        type="button"
                        onClick={() =>
                          onChangeDraft({
                            ...config,
                            playlist: { ...config.playlist, intervalSeconds: sec },
                          })
                        }
                        className={`h-8 px-2.5 rounded-lg border text-xs font-bold ${
                          config.playlist.intervalSeconds === sec
                            ? "bg-slate-900 border-slate-900 text-white"
                            : "bg-white border-slate-200 text-slate-700"
                        }`}
                      >
                        {sec}s
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      { id: "report_card", label: "Slide 1: Weekly Report Card" },
                      { id: "live_board", label: "Slide 2: Today's Live Rooms" },
                    ] as const
                  ).map((slide) => {
                    const checked = config.playlist.slides.includes(slide.id);
                    return (
                      <label
                        key={slide.id}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            const nextSlides = e.target.checked
                              ? Array.from(new Set([...config.playlist.slides, slide.id]))
                              : config.playlist.slides.filter((s) => s !== slide.id);
                            if (nextSlides.length === 0) return;
                            onChangeDraft({
                              ...config,
                              playlist: { ...config.playlist, slides: nextSlides },
                            });
                          }}
                          className="w-3.5 h-3.5 accent-teal-700"
                        />
                        {slide.label}
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
          </section>

          {/* Top Row Active Widgets */}
          <section className="space-y-2.5 pt-4 border-t border-slate-200">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                Top Row Cards ({visibleTop.length})
              </h3>
              <span className="text-[11px] text-slate-400">Left → Right order</span>
            </div>
            {visibleTop.length === 0 ? (
              <p className="text-xs text-slate-400 italic">
                No cards assigned to Top Row (Bottom Row will expand full height)
              </p>
            ) : (
              <div className="space-y-2">
                {visibleTop.map((w, i) => renderWidgetRow(w, i, visibleTop.length))}
              </div>
            )}
          </section>

          {/* Bottom Row Active Widgets */}
          <section className="space-y-2.5 pt-4 border-t border-slate-200">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                Bottom Row Cards ({visibleBottom.length})
              </h3>
              <span className="text-[11px] text-slate-400">Left → Right order</span>
            </div>
            {visibleBottom.length === 0 ? (
              <p className="text-xs text-slate-400 italic">
                No cards assigned to Bottom Row (Top Row will expand full height)
              </p>
            ) : (
              <div className="space-y-2">
                {visibleBottom.map((w, i) =>
                  renderWidgetRow(w, i, visibleBottom.length)
                )}
              </div>
            )}
          </section>

          {/* Hidden / Available Widgets to Add */}
          <section className="space-y-2.5 pt-4 border-t border-slate-200">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Eye className="w-3.5 h-3.5" />
              Hidden / Available Widgets ({hiddenWidgets.length})
            </h3>
            {hiddenWidgets.length === 0 ? (
              <p className="text-xs text-slate-400">
                All available widgets are currently shown on the dashboard.
              </p>
            ) : (
              <div className="space-y-2">
                {hiddenWidgets.map((w) => {
                  const meta = CATALOG_MAP.get(w.id);
                  if (!meta) return null;
                  return (
                    <div
                      key={w.id}
                      className="rounded-xl border border-dashed border-slate-300 bg-white px-3.5 py-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-sm text-slate-800 truncate">
                          {meta.title}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {meta.description}
                        </div>
                      </div>
                      <button
                        id={`btn-add-widget-${w.id}`}
                        type="button"
                        onClick={() => showWidget(w.id)}
                        className="h-9 px-3 rounded-lg bg-teal-700 hover:bg-teal-600 text-white text-xs font-bold inline-flex items-center gap-1 shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Sticky Footer */}
        <div className="px-5 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-2.5">
          <button
            id="btn-reset-tv-defaults"
            type="button"
            disabled={saving}
            onClick={() =>
              onChangeDraft({
                ...DEFAULT_DASHBOARD_CONFIG,
                widgets: DEFAULT_DASHBOARD_CONFIG.widgets.map((w) => ({ ...w })),
              })
            }
            className="h-11 px-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs inline-flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Defaults
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={onCancel}
              className="h-11 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs"
            >
              Cancel
            </button>
            <button
              id="btn-save-tv-layout"
              type="button"
              disabled={saving}
              onClick={() => onSave(config)}
              className="h-11 px-5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-bold text-sm inline-flex items-center gap-2 shadow-xs"
            >
              <Save className="w-4 h-4 text-teal-300" />
              {saving ? "Saving..." : "Save Layout"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
