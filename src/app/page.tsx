import Link from "next/link";
import {
  Activity,
  Monitor,
  Radio,
  Settings,
  ShieldCheck,
  Tablet,
  ArrowRight,
  Clock,
  CheckCircle2,
} from "lucide-react";
import { ensureSuiteBootstrap, prisma } from "@/lib/db";
import { formatOperationalDate } from "@/lib/time";
import pkg from "../../package.json";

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
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5 mt-6"
        >
          <Link
            id="launch-logger"
            href="/logger"
            className="group flex flex-col justify-between rounded-3xl bg-slate-900 text-white p-6 shadow-md hover:bg-slate-800 transition-all border border-slate-800 min-h-[250px]"
          >
            <div>
              <div className="w-12 h-12 rounded-2xl bg-teal-500/20 border border-teal-400/30 flex items-center justify-center mb-4">
                <Tablet className="w-6 h-6 text-teal-300" />
              </div>
              <h2 className="text-xl font-bold tracking-tight">
                Live Room Logger
              </h2>
              <p className="mt-2 text-slate-300 text-sm leading-relaxed">
                Gloved-hand tablet interface with room lock, offline tap queue,
                case context pills, delay tags, and live timers.
              </p>
            </div>
            <div className="mt-5 flex items-center justify-between pt-3.5 border-t border-slate-700/80 text-teal-300 font-semibold text-sm">
              <span>Open Tablet View</span>
              <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            </div>
          </Link>

          <Link
            id="launch-live-board"
            href="/live"
            className="group flex flex-col justify-between rounded-3xl bg-white text-slate-900 p-6 shadow-sm hover:shadow-md transition-all border border-slate-200/90 hover:border-emerald-300 min-h-[250px]"
          >
            <div>
              <div className="w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center mb-4">
                <Radio className="w-6 h-6 text-emerald-700" />
              </div>
              <h2 className="text-xl font-bold tracking-tight">
                Today&apos;s Live Board
              </h2>
              <p className="mt-2 text-slate-600 text-sm leading-relaxed">
                Real-time charge nurse &amp; pre-op wallboard showing each
                room&apos;s live phase, elapsed timers, and turnovers.
              </p>
            </div>
            <div className="mt-5 flex items-center justify-between pt-3.5 border-t border-slate-200 text-emerald-700 font-semibold text-sm">
              <span>Open Live Status</span>
              <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            </div>
          </Link>

          <Link
            id="launch-report-card"
            href="/report-card"
            className="group flex flex-col justify-between rounded-3xl bg-white text-slate-900 p-6 shadow-sm hover:shadow-md transition-all border border-slate-200/90 hover:border-sky-300 min-h-[250px]"
          >
            <div>
              <div className="w-12 h-12 rounded-2xl bg-sky-50 border border-sky-200 flex items-center justify-center mb-4">
                <Monitor className="w-6 h-6 text-sky-700" />
              </div>
              <h2 className="text-xl font-bold tracking-tight">
                TV Report Card
              </h2>
              <p className="mt-2 text-slate-600 text-sm leading-relaxed">
                Customizable 1080p wallboard with weekly KPIs, 4-week trends,
                delay drivers, safety rates, and TV auto-rotation.
              </p>
            </div>
            <div className="mt-5 flex items-center justify-between pt-3.5 border-t border-slate-200 text-sky-700 font-semibold text-sm">
              <span>Open Wallboard</span>
              <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            </div>
          </Link>

          <Link
            id="launch-settings"
            href="/settings"
            className="group flex flex-col justify-between rounded-3xl bg-white text-slate-900 p-6 shadow-sm hover:shadow-md transition-all border border-slate-200/90 hover:border-slate-400 min-h-[250px]"
          >
            <div>
              <div className="w-12 h-12 rounded-2xl bg-slate-100 border border-slate-200 flex items-center justify-center mb-4">
                <Settings className="w-6 h-6 text-slate-700" />
              </div>
              <h2 className="text-xl font-bold tracking-tight">
                Admin Settings
              </h2>
              <p className="mt-2 text-slate-600 text-sm leading-relaxed">
                PIN-protected suite setup, physician monitoring, executive PDF
                reports, CSV exports, and SQLite backup &amp; restore.
              </p>
            </div>
            <div className="mt-5 flex items-center justify-between pt-3.5 border-t border-slate-200 text-slate-800 font-semibold text-sm">
              <span>Configure Suite</span>
              <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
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
          <span>
            100% Local Embedded Persistence · Zero External Network Calls ·{" "}
            <span className="font-mono font-semibold text-slate-600">
              v{pkg.version}
            </span>
          </span>
        </div>
      </footer>
    </main>
  );
}
