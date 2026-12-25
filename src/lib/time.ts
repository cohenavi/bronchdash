const MONTH_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

export function formatOperationalDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function parseOperationalDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 0, 0, 0, 0);
}

export function addDaysToOperationalDate(dateStr: string, days: number): string {
  const dt = parseOperationalDate(dateStr);
  dt.setDate(dt.getDate() + days);
  return formatOperationalDate(dt);
}

/** ISO weekday: 1 = Monday ... 7 = Sunday */
export function getIsoWeekday(dateStr: string): number {
  const dt = parseOperationalDate(dateStr);
  const day = dt.getDay(); // 0 = Sun, 1 = Mon .. 6 = Sat
  return day === 0 ? 7 : day;
}

export function parseHHMMToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function formatMinutesToHHMM(totalMinutes: number): string {
  const clamped = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function getMinutesSinceMidnight(date: Date): number {
  return date.getHours() * 60 + date.getMinutes() + date.getSeconds() / 60;
}

export function combineDateAndHHMM(dateStr: string, hhmm: string): Date {
  const dt = parseOperationalDate(dateStr);
  const [h, m] = hhmm.split(":").map(Number);
  dt.setHours(h || 0, m || 0, 0, 0);
  return dt;
}

export function diffMinutes(start: Date, end: Date): number {
  return (end.getTime() - start.getTime()) / 60000;
}

export interface WeekWindow {
  startDate: string; // Monday YYYY-MM-DD
  endDate: string;   // Sunday YYYY-MM-DD
  label: string;     // e.g. "Dec 14–20"
  shortLabel: string; // e.g. "12/14"
}

export function formatDateRangeLabel(startDate: string, endDate: string): string {
  const s = parseOperationalDate(startDate);
  const e = parseOperationalDate(endDate);
  const sMonth = MONTH_SHORT[s.getMonth()];
  const eMonth = MONTH_SHORT[e.getMonth()];
  if (s.getMonth() === e.getMonth()) {
    return `${sMonth} ${s.getDate()}–${e.getDate()}`;
  }
  return `${sMonth} ${s.getDate()}–${eMonth} ${e.getDate()}`;
}

/**
 * Returns the `numWeeks` most recently completed Mon–Sun calendar weeks
 * strictly preceding the current week containing `referenceDateStr`,
 * ordered oldest -> newest (last element is "Last Week").
 */
export function getCompletedWeekWindows(
  referenceDateStr: string,
  numWeeks = 4
): WeekWindow[] {
  const weekday = getIsoWeekday(referenceDateStr); // 1=Mon..7=Sun
  const currentMonday = addDaysToOperationalDate(referenceDateStr, -(weekday - 1));
  const windows: WeekWindow[] = [];

  for (let i = numWeeks; i >= 1; i--) {
    const startDate = addDaysToOperationalDate(currentMonday, -7 * i);
    const endDate = addDaysToOperationalDate(startDate, 6);
    const s = parseOperationalDate(startDate);
    windows.push({
      startDate,
      endDate,
      label: formatDateRangeLabel(startDate, endDate),
      shortLabel: `${s.getMonth() + 1}/${s.getDate()}`,
    });
  }

  return windows;
}

export function enumerateDatesInRange(startDate: string, endDate: string): string[] {
  const dates: string[] = [];
  let cursor = startDate;
  while (cursor <= endDate) {
    dates.push(cursor);
    cursor = addDaysToOperationalDate(cursor, 1);
  }
  return dates;
}

export function generateAnonymousCaseCode(
  roomNumber: number,
  sequenceNumber: number
): string {
  return `RM${roomNumber}-${String(sequenceNumber).padStart(3, "0")}`;
}
