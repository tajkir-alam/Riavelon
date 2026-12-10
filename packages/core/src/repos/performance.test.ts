import { describe, expect, it } from "vitest";
import { dayKeys, estimateHoursSaved, foldCosts, proratedSalary, purposeFamily, rangeStart, ratio } from "./performance";

describe("performance helpers", () => {
  const now = new Date("2026-03-10T02:30:00Z");

  it("builds local day keys ending today", () => {
    expect(dayKeys(3, "UTC", now)).toEqual(["2026-03-08", "2026-03-09", "2026-03-10"]);
    expect(dayKeys(2, "America/New_York", now)).toEqual(["2026-03-08", "2026-03-09"]);
  });

  it("crosses month boundaries", () => {
    expect(dayKeys(3, "UTC", new Date("2026-03-01T12:00:00Z"))).toEqual(["2026-02-27", "2026-02-28", "2026-03-01"]);
  });

  it("starts the range at local midnight", () => {
    expect(rangeStart(1, "UTC", now).toISOString()).toBe("2026-03-10T00:00:00.000Z");
    expect(rangeStart(7, "Asia/Kolkata", now).toISOString()).toBe("2026-03-03T18:30:00.000Z");
  });

  it("computes ratios safely", () => {
    expect(ratio(1, 4)).toBe(0.25);
    expect(ratio(0, 0)).toBeNull();
  });

  it("estimates hours saved from the employee's time per deliverable", () => {
    const hours = estimateHoursSaved({ posts: 4, designs: 2, videos: 1, documents: 2 }, { minutesPerPost: 25, minutesPerDesign: 45, minutesPerVideo: 90 });
    expect(hours).toBe(5.5);
  });

  it("prorates the salary benchmark", () => {
    expect(proratedSalary(2500, 30)).toBeCloseTo(2464.07, 1);
  });

  it("folds spend by purpose family", () => {
    expect(purposeFamily("assignment:posts")).toBe("assignment");
    expect(foldCosts([{ key: "assignment", cost: 1 }, { key: "report", cost: 0.5 }, { key: "assignment", cost: 2 }])).toEqual([
      { key: "assignment", cost: 3 },
      { key: "report", cost: 0.5 },
    ]);
  });
});
