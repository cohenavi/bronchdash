import type { Metadata } from "next";
import { LoggerClient } from "@/components/logger/LoggerClient";

export const metadata: Metadata = {
  title: "Live Room Logger — BronchDash",
  description:
    "Gloved-hand tablet logging interface for bronchoscopy room milestones, timers, safety flags, and same-day cancellations.",
};

export default function LoggerPage() {
  return <LoggerClient />;
}
