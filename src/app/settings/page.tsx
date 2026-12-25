import type { Metadata } from "next";
import { SettingsClient } from "@/components/settings/SettingsClient";

export const metadata: Metadata = {
  title: "Admin Settings — BronchDash",
  description:
    "PIN-protected customization for bronchoscopy rooms, operational hours, KPI thresholds, complexity tiers, cancellation reasons, and de-identified CSV exports.",
};

export default function SettingsPage() {
  return <SettingsClient />;
}
