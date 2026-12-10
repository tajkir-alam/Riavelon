import { zonedParts, zonedTimeToUtc } from "@riavelon/core/schedule";

const pad = (n: number) => String(n).padStart(2, "0");

export function formatZoned(iso: string | Date, timeZone: string, options: Intl.DateTimeFormatOptions = { dateStyle: "medium", timeStyle: "short" }) {
  return new Intl.DateTimeFormat("en-US", { ...options, timeZone }).format(typeof iso === "string" ? new Date(iso) : iso);
}

/** "YYYY-MM-DD" of an instant as seen in `timeZone`. */
export function dayKey(date: Date, timeZone: string) {
  const p = zonedParts(date, timeZone);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

export function toLocalInputs(iso: string | null, timeZone: string) {
  if (!iso) return { date: "", time: "" };
  const p = zonedParts(new Date(iso), timeZone);
  return { date: `${p.year}-${pad(p.month)}-${pad(p.day)}`, time: `${pad(p.hour)}:${pad(p.minute)}` };
}

export function fromLocalInputs(date: string, time: string, timeZone: string): string | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const t = /^(\d{2}):(\d{2})$/.exec(time || "10:00");
  if (!d || !t) return null;
  return zonedTimeToUtc(+d[1], +d[2], +d[3], +t[1], +t[2], timeZone).toISOString();
}

export function zoneLabel(timeZone: string) {
  const part = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "short" }).formatToParts(new Date()).find((p) => p.type === "timeZoneName");
  return part?.value ?? timeZone;
}
