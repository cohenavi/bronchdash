import type { Metadata } from "next";
import { CaseManagerClient } from "@/components/settings/CaseManagerClient";

export const metadata: Metadata = {
  title: "Case Log Corrections & Database Reset — BronchDash",
  description:
    "Admin page for modifying or adding forgotten zero-PHI bronchoscopy case logs and resetting the local SQLite database.",
};

export default function AdminCasesPage() {
  return <CaseManagerClient />;
}
