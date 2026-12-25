import type { Metadata } from "next";
import { ReportCardClient } from "@/components/report-card/ReportCardClient";

export const metadata: Metadata = {
  title: "TV Report Card — BronchDash",
  description:
    "Wall-mounted 1080p bronchoscopy suite performance and clinical quality report card showing Last Week metrics vs. goals and 4-week monthly trends.",
};

export default function ReportCardPage() {
  return <ReportCardClient />;
}
