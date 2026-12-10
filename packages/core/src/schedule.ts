import type { ResponsibilitySchedule } from "./domain";

type Parts = { year: number; month: number; day: number; hour: number; minute: number; weekday: number };

const WEEKDAYS: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

export function zonedParts(date: Date, timeZone: string): Parts {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    weekday: "short",
    hourCycle: "h23",
  });
  const get = (type: string) => fmt.formatToParts(date).find((p) => p.type === type)?.value ?? "0";
  return {
    year: Number(get("year")),
    month: Number(get("month")),
    day: Number(get("day")),
    hour: Number(get("hour")) % 24,
    minute: Number(get("minute")),
    weekday: WEEKDAYS[get("weekday")] ?? 0,
  };
}

function offsetMinutes(date: Date, timeZone: string) {
  const p = zonedParts(date, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
  return Math.round((asUtc - Math.floor(date.getTime() / 60000) * 60000) / 60000);
}

/** Converts a wall-clock time in `timeZone` to the UTC instant. */
export function zonedTimeToUtc(year: number, month: number, day: number, hour: number, minute: number, timeZone: string): Date {
  const guess = Date.UTC(year, month - 1, day, hour, minute);
  const first = guess - offsetMinutes(new Date(guess), timeZone) * 60000;
  const second = guess - offsetMinutes(new Date(first), timeZone) * 60000;
  return new Date(second);
}

const daysInMonth = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate();

export function isValidTimeZone(timeZone: string) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    return true;
  } catch {
    return false;
  }
}

export function nextRunAt(schedule: ResponsibilitySchedule, timeZone: string, after: Date = new Date()): Date {
  const tz = isValidTimeZone(timeZone) ? timeZone : "UTC";
  const [hh, mm] = schedule.time.split(":").map(Number);
  const start = zonedParts(after, tz);
  const cursor = new Date(Date.UTC(start.year, start.month - 1, start.day));

  for (let i = 0; i < 400; i++) {
    const year = cursor.getUTCFullYear();
    const month = cursor.getUTCMonth() + 1;
    const day = cursor.getUTCDate();
    const weekday = cursor.getUTCDay();
    const matches =
      schedule.frequency === "daily" ||
      (schedule.frequency === "weekly" && (schedule.weekdays.length ? schedule.weekdays : [1]).includes(weekday)) ||
      (schedule.frequency === "monthly" && day === Math.min(schedule.dayOfMonth, daysInMonth(year, month)));

    if (matches) {
      const candidate = zonedTimeToUtc(year, month, day, hh || 0, mm || 0, tz);
      if (candidate.getTime() > after.getTime()) return candidate;
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  throw new Error("Could not compute next run");
}

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function describeSchedule(schedule: ResponsibilitySchedule): string {
  const time = schedule.time;
  if (schedule.frequency === "daily") return `Every day at ${time}`;
  if (schedule.frequency === "weekly") {
    const days = [...schedule.weekdays].sort().map((d) => DAY_NAMES[d]);
    if (days.length === 5 && !schedule.weekdays.includes(0) && !schedule.weekdays.includes(6)) return `Weekdays at ${time}`;
    return `Every ${days.join(", ") || "Mon"} at ${time}`;
  }
  return `Monthly on day ${schedule.dayOfMonth} at ${time}`;
}
