/**
 * Dates as riders read them: "Fri 4 Dec", "07:00", "4h 30m". Departures run on
 * Namibian time, which is the phone's time for riders in Namibia.
 */

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = [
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
const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const pad = (n: number) => String(n).padStart(2, "0");

/** The calendar day of a moment, as "2026-12-04". */
export function dayKey(date: Date = new Date()): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Midnight at the start of a day key, local time. */
export function fromDayKey(key: string): Date {
  const [y = 1970, m = 1, d = 1] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(key: string, days: number): string {
  const date = fromDayKey(key);
  date.setDate(date.getDate() + days);
  return dayKey(date);
}

/** Whole days from today to the day key (0 today, 1 tomorrow). */
export function daysFromToday(key: string, now: Date = new Date()): number {
  const ms = fromDayKey(key).getTime() - fromDayKey(dayKey(now)).getTime();
  return Math.round(ms / 86_400_000);
}

/** "Fri 4 Dec". */
export function formatDay(key: string): string {
  const date = fromDayKey(key);
  return `${DAYS[date.getDay()]} ${date.getDate()} ${MONTHS[date.getMonth()]}`;
}

/** "Fri 4" for the day strip. */
export function formatShortDay(key: string): string {
  const date = fromDayKey(key);
  return `${DAYS[date.getDay()]} ${date.getDate()}`;
}

/** "Today", "Tomorrow" or "Fri 4 Dec". */
export function formatRelativeDay(key: string, now: Date = new Date()): string {
  const days = daysFromToday(key, now);
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  return formatDay(key);
}

/** "December 2026". */
export function formatMonth(year: number, monthIndex: number): string {
  return `${MONTH_NAMES[monthIndex]} ${year}`;
}

/** "07:00". */
export function formatTime(iso: string): string {
  const date = new Date(iso);
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** "Fri 4 Dec · 07:00". */
export function formatDayTime(iso: string): string {
  return `${formatDay(dayKey(new Date(iso)))} · ${formatTime(iso)}`;
}

/** "4h 30m", "4h", "45m". */
export function formatDuration(fromIso: string, toIso: string): string {
  const minutes = Math.round(
    (new Date(toIso).getTime() - new Date(fromIso).getTime()) / 60_000,
  );
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

/** The ISO time a number of minutes after another. */
export function addMinutes(iso: string, minutes: number): string {
  return new Date(new Date(iso).getTime() + minutes * 60_000).toISOString();
}

/** "9:42" for a countdown. */
export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(total / 60)}:${pad(total % 60)}`;
}

/** The weeks of a month for a calendar, Monday first; null pads the edges. */
export function monthGrid(
  year: number,
  monthIndex: number,
): (string | null)[][] {
  const first = new Date(year, monthIndex, 1);
  const lead = (first.getDay() + 6) % 7;
  const days = new Date(year, monthIndex + 1, 0).getDate();
  const cells: (string | null)[] = Array.from({ length: lead }, () => null);
  for (let d = 1; d <= days; d += 1)
    cells.push(dayKey(new Date(year, monthIndex, d)));
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}
