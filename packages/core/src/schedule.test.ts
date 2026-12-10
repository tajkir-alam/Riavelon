import { describe, expect, it } from "vitest";
import { describeSchedule, nextRunAt, zonedTimeToUtc } from "./schedule";

const weekly = (weekdays: number[], time = "09:00") => ({ frequency: "weekly" as const, weekdays, dayOfMonth: 1, time });

describe("zonedTimeToUtc", () => {
  it("converts New York winter and summer wall time", () => {
    expect(zonedTimeToUtc(2026, 1, 15, 9, 0, "America/New_York").toISOString()).toBe("2026-01-15T14:00:00.000Z");
    expect(zonedTimeToUtc(2026, 7, 15, 9, 0, "America/New_York").toISOString()).toBe("2026-07-15T13:00:00.000Z");
  });

  it("handles half-hour offsets", () => {
    expect(zonedTimeToUtc(2026, 3, 1, 9, 0, "Asia/Kolkata").toISOString()).toBe("2026-03-01T03:30:00.000Z");
  });
});

describe("nextRunAt", () => {
  it("returns later today when the time has not passed", () => {
    const after = new Date("2026-03-02T06:00:00Z");
    const next = nextRunAt({ frequency: "daily", weekdays: [], dayOfMonth: 1, time: "09:00" }, "UTC", after);
    expect(next.toISOString()).toBe("2026-03-02T09:00:00.000Z");
  });

  it("rolls to tomorrow when the time has passed", () => {
    const after = new Date("2026-03-02T10:00:00Z");
    const next = nextRunAt({ frequency: "daily", weekdays: [], dayOfMonth: 1, time: "09:00" }, "UTC", after);
    expect(next.toISOString()).toBe("2026-03-03T09:00:00.000Z");
  });

  it("finds the next matching weekday", () => {
    const friday = new Date("2026-03-06T12:00:00Z");
    expect(nextRunAt(weekly([1]), "UTC", friday).toISOString()).toBe("2026-03-09T09:00:00.000Z");
  });

  it("respects the workspace timezone across the DST change", () => {
    const beforeDst = new Date("2026-03-07T12:00:00Z");
    const next = nextRunAt(weekly([1]), "America/New_York", beforeDst);
    expect(next.toISOString()).toBe("2026-03-09T13:00:00.000Z");
  });

  it("clamps monthly day to the month length", () => {
    const after = new Date("2026-02-01T00:00:00Z");
    const next = nextRunAt({ frequency: "monthly", weekdays: [], dayOfMonth: 31, time: "08:30" }, "UTC", after);
    expect(next.toISOString()).toBe("2026-02-28T08:30:00.000Z");
  });

  it("falls back to UTC for an invalid timezone", () => {
    const after = new Date("2026-03-02T06:00:00Z");
    expect(nextRunAt(weekly([1]), "Mars/Base", after).toISOString()).toBe("2026-03-02T09:00:00.000Z");
  });
});

describe("describeSchedule", () => {
  it("summarises weekday schedules", () => {
    expect(describeSchedule(weekly([1, 2, 3, 4, 5]))).toBe("Weekdays at 09:00");
    expect(describeSchedule(weekly([1, 4], "10:30"))).toBe("Every Mon, Thu at 10:30");
  });
});
