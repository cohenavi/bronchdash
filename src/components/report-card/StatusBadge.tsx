"use client";

import { GoalStatus } from "@/lib/metrics";

interface StatusBadgeProps {
  status: GoalStatus;
  compact?: boolean;
}

const CONFIG: Record<
  GoalStatus,
  { label: string; dot: string; bg: string; text: string; border: string }
> = {
  MEETING_GOAL: {
    label: "Meeting Goal",
    dot: "bg-emerald-500",
    bg: "bg-emerald-50",
    text: "text-emerald-900",
    border: "border-emerald-300",
  },
  WARNING: {
    label: "Warning",
    dot: "bg-amber-500",
    bg: "bg-amber-50",
    text: "text-amber-900",
    border: "border-amber-300",
  },
  NEEDS_ATTENTION: {
    label: "Needs Attention",
    dot: "bg-rose-600",
    bg: "bg-rose-50",
    text: "text-rose-900",
    border: "border-rose-300",
  },
  NO_DATA: {
    label: "No Data",
    dot: "bg-slate-400",
    bg: "bg-slate-100",
    text: "text-slate-600",
    border: "border-slate-200",
  },
};

export function StatusBadge({ status, compact = false }: StatusBadgeProps) {
  const c = CONFIG[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-bold uppercase tracking-wide shrink-0 ${
        c.bg
      } ${c.text} ${c.border} ${
        compact ? "px-2.5 py-0.5 text-[11px]" : "px-3 py-1 text-xs"
      }`}
    >
      <span className={`w-2 h-2 rounded-full ${c.dot}`} />
      {c.label}
    </span>
  );
}

export function statusAccentColor(status: GoalStatus): string {
  if (status === "MEETING_GOAL") return "#059669";
  if (status === "WARNING") return "#d97706";
  if (status === "NEEDS_ATTENTION") return "#dc2626";
  return "#64748b";
}
