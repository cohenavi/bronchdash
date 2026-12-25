import Link from "next/link";
import {
  Activity,
  Monitor,
  Settings,
  ShieldCheck,
  Tablet,
  ArrowRight,
  Clock,
  CheckCircle2,
} from "lucide-react";
import { ensureSuiteBootstrap, prisma } from "@/lib/db";
import { formatOperationalDate } from "@/lib/time";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  await ensureSuiteBootstrap();
  const today = formatOperationalDate(new Date());

  const [settings, activeRooms, todayCases, totalCompletedCases] =
    await Promise.all([
      prisma.suiteSettings.findUniqueOrThrow({ where: { id: 1 } }),
      prisma.room.findMany({
        where: { isActive: true },
        orderBy: { sortOrder: "asc" },
      }),
      prisma.procedureCase.findMany({ where: { operationalDate: today } }),
      prisma.procedureCase.count({ where: { status: "COMPLETED" } }),
    ]);

  const activeInProgress = todayCases.filter((c) => c.status !== "COMPLETED").length;
  const completedToday = todayCases.filter((c) => c.status === "COMPLETED").length;

  return (
    <main className="min-h-screen flex flex-col justify-between bg-[#f3f6fa] text-slate-900">
      <div className="max-w-6xl w-full mx-auto px-6 py-10 md:py-14">
        {/* Top Clinical Identity Bar */}
        <header className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-8 border-b border-slate-200/90">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-slate-900 text-white flex items-center justify-center shadow-sm">
              <Activity className="w-7 h-7 text-teal-400" strokeWidth={2.25} />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-teal-700">
                BronchDash Operations Platform
              </p>
              <h1 className="text-3xl md:text-4xl font-bold tracking-tight text-slate-900">
                {settings.suiteName}
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm font-semibold">
              <ShieldCheck className="w-4 h-4 text-emerald-700" />
              Zero-PHI Local SQLite
            </span>
            <span className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 text-sm font-medium tabular-nums">
              <Clock className="w-4 h-4 text-slate-500" />
              Hours {settings.operationalStartTime}–{settings.operationalEndTime}
            </span>
          </div>
        </header>

        {/* Live Suite Status Strip */}
        <section
          aria-label="Suite live status summary"
          className="grid grid-cols-2 md:grid-cols-4 gap-4 my-8"
        >
          <div className="bg-white rounded-2xl border border-slate-200/90 px-5 py-4 shadow-xs">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Active Procedure Rooms
            </p>
            <p className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
              {activeRooms.length}
            </p>
            <p className="text-xs text-slate-500 truncate mt-0.5">
              {activeRooms.map((r) => r.name).join(" · ")}
            </p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200/90 px-5 py-4 shadow-xs">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              In Progress Now
            </p>
            <p className="mt-1 text-2xl font-bold text-sky-700 tabular-nums">
              {activeInProgress}
            </p>
            <p className="text-xs text-slate-500 mt-0.5">Live room cases</p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200/90 px-5 py-4 shadow-xs">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Completed Today
            </p>
            <p className="mt-1 text-2xl font-bold text-emerald-700 tabular-nums">
              {completedToday}
            </p>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">{today}</p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200/90 px-5 py-4 shadow-xs">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Historical Cases Logged
            </p>
            <p className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
              {totalCompletedCases}
            </p>
            <p className="text-xs text-slate-500 mt-0.5">De-identified records</p>
          </div>
        </section>

        {/* Primary Role Launchpad */}
        <section
          aria-label="Primary workspaces"
          className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-6"
        >
          <Link
            id="launch-logger"
            href="/logger"
            className="group flex flex-col justify-between rounded-3xl bg-slate-900 text-white p-7 shadow-md hover:bg-slate-800 transition-all border border-slate-800 min-h-[260px]"
          >
            <div>
              <div className="w-13 h-13 rounded-2xl bg-teal-500/20 border border-teal-400/30 flex items-center justify-center mb-5">
                <Tablet className="w-7 h-7 text-teal-300" />
              </div>
              <h2 className="text-2xl font-bold tracking-tight">
                Live Room Logger
              </h2>
              <p className="mt-2.5 text-slate-300 text-sm leading-relaxed">
                Gloved-hand tablet interface for on-the-fly case milestones,
                live block &amp; turnover timers, Nashville bleeding grades, and
                1-tap cancellations.
              </p>
            </div>
            <div className="mt-6 flex items-center justify-between pt-4 border-t border-slate-700/80 text-teal-300 font-semibold">
              <span>Open Tablet View</span>
              <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
            </div>
          </Link>

          <Link
            id="launch-report-card"
            href="/report-card"
            className="group flex flex-col justify-between rounded-3xl bg-white text-slate-900 p-7 shadow-sm hover:shadow-md transition-all border border-slate-200/90 hover:border-sky-300 min-h-[260px]"
          >
            <div>
              <div className="w-13 h-13 rounded-2xl bg-sky-50 border border-sky-200 flex items-center justify-center mb-5">
                <Monitor className="w-7 h-7 text-sky-700" />
              </div>
              <h2 className="text-2xl font-bold tracking-tight">
                TV Report Card
              </h2>
              <p className="mt-2.5 text-slate-600 text-sm leading-relaxed">
                Zero-scroll 1080p wallboard displaying Last Week KPIs vs. goals,
                rolling 4-week monthly trends, procedure mix, cancellations, and
                safety rates.
              </p>
            </div>
            <div className="mt-6 flex items-center justify-between pt-4 border-t border-slate-200 text-sky-700 font-semibold">
              <span>Open Wallboard</span>
              <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
            </div>
          </Link>

          <Link
            id="launch-settings"
            href="/settings"
            className="group flex flex-col justify-between rounded-3xl bg-white text-slate-900 p-7 shadow-sm hover:shadow-md transition-all border border-slate-200/90 hover:border-slate-400 min-h-[260px]"
          >
            <div>
              <div className="w-13 h-13 rounded-2xl bg-slate-100 border border-slate-200 flex items-center justify-center mb-5">
                <Settings className="w-7 h-7 text-slate-700" />
              </div>
              <h2 className="text-2xl font-bold tracking-tight">
                Admin Settings
              </h2>
              <p className="mt-2.5 text-slate-600 text-sm leading-relaxed">
                PIN-protected customization for suite rooms, operational hours,
                KPI alert thresholds, complexity tiers, cancellation reasons,
                and CSV exports.
              </p>
            </div>
            <div className="mt-6 flex items-center justify-between pt-4 border-t border-slate-200 text-slate-800 font-semibold">
              <span>Configure Suite</span>
              <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
            </div>
          </Link>
        </section>
      </div>

      <footer className="border-t border-slate-200/80 bg-white/70">
        <div className="max-w-6xl mx-auto px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-600">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            Strict Zero-PHI Architecture — No patient names, MRNs, DOBs, staff IDs, or free-text clinical notes
          </span>
          <span>100% Local Embedded Persistence · Zero External Network Calls</span>
        </div>
      </footer>
    </main>
  );
}
