import { zonedParts, zonedTimeToUtc } from "@riavelon/core/schedule";

export type CalendarView = "month" | "week";

const pad = (n: number) => String(n).padStart(2, "0");
const DAY = 86_400_000;

const toUtc = (key: string) => {
  const [y, m, d] = key.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
};
const fromUtc = (ms: number) => {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
};

export const isDayKey = (value: string | undefined): value is string => !!value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(toUtc(value));
export const addDays = (key: string, days: number) => fromUtc(toUtc(key) + days * DAY);
export const weekdayOf = (key: string) => new Date(toUtc(key)).getUTCDay();
export const startOfWeek = (key: string) => addDays(key, -((weekdayOf(key) + 6) % 7));
export const monthOf = (key: string) => key.slice(0, 7);

export function addMonths(key: string, months: number) {
  const [y, m] = key.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + months, 1));
  return fromUtc(d.getTime());
}

export function todayKey(timeZone: string) {
  const p = zonedParts(new Date(), timeZone);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

/** Monday-first 6×7 grid covering the month of `key`. */
export function monthGrid(key: string) {
  const first = startOfWeek(`${monthOf(key)}-01`);
  return Array.from({ length: 42 }, (_, i) => addDays(first, i));
}

export const weekDays = (key: string) => Array.from({ length: 7 }, (_, i) => addDays(startOfWeek(key), i));

export function visibleDays(view: CalendarView, key: string) {
  return view === "month" ? monthGrid(key) : weekDays(key);
}

/** UTC bounds of the visible days in the employee's timezone. */
export function calendarRange(view: CalendarView, key: string, timeZone: string) {
  const days = visibleDays(view, key);
  const start = zonedTimeToUtc(...(days[0].split("-").map(Number) as [number, number, number]), 0, 0, timeZone);
  const end = zonedTimeToUtc(...(addDays(days[days.length - 1], 1).split("-").map(Number) as [number, number, number]), 0, 0, timeZone);
  return { from: start.toISOString(), to: end.toISOString(), days };
}

export function localTime(iso: string, timeZone: string) {
  const p = zonedParts(new Date(iso), timeZone);
  return { key: `${p.year}-${pad(p.month)}-${pad(p.day)}`, hour: p.hour, minute: p.minute, label: `${pad(p.hour)}:${pad(p.minute)}` };
}

export function atLocal(key: string, hour: number, minute: number, timeZone: string) {
  const [y, m, d] = key.split("-").map(Number);
  return zonedTimeToUtc(y, m, d, hour, minute, timeZone).toISOString();
}

export function titleFor(view: CalendarView, key: string) {
  const date = new Date(toUtc(key));
  if (view === "month") return new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" }).format(date);
  const days = weekDays(key);
  const fmt = (k: string, opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-US", { ...opts, timeZone: "UTC" }).format(new Date(toUtc(k)));
  const sameMonth = monthOf(days[0]) === monthOf(days[6]);
  return `${fmt(days[0], { month: "short", day: "numeric" })} – ${fmt(days[6], sameMonth ? { day: "numeric" } : { month: "short", day: "numeric" })}, ${days[6].slice(0, 4)}`;
}

export function dayLabel(key: string, options: Intl.DateTimeFormatOptions = { weekday: "long", month: "long", day: "numeric" }) {
  return new Intl.DateTimeFormat("en-US", { ...options, timeZone: "UTC" }).format(new Date(toUtc(key)));
}
