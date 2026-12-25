import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "BronchDash — Zero-PHI Bronchoscopy Suite Operations",
  description:
    "Touch-first bronchoscopy suite logging dashboard, 1080p TV quality report card, and customizable clinical admin settings with strict zero-PHI local persistence.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full bg-[#f3f6fa] text-slate-900 font-sans selection:bg-teal-200 selection:text-slate-950">
        {children}
      </body>
    </html>
  );
}
