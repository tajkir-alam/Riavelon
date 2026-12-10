import { formatDistanceStrict } from "date-fns";

export function formatInZone(date: Date | string, timezone: string) {
  return new Intl.DateTimeFormat("en-GB", { timeZone: timezone, weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(date));
}

export function relativeTo(date: Date | string, now: Date) {
  const target = new Date(date);
  const distance = formatDistanceStrict(target, now);
  return target > now ? `in ${distance}` : `${distance} ago`;
}
