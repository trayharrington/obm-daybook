import { describe, it, expect } from "vitest";
import {
  todayInChicago,
  addDays,
  calculateDueDates,
  calculateDaysOverdue,
  healthFor,
  healthLabel,
  openTouchpoints,
} from "@/lib/schedule";
import { getAccountById } from "@/lib/accounts";

describe("todayInChicago", () => {
  it("R13 todayInChicago near midnight UTC", () => {
    expect(todayInChicago(new Date("2026-11-19T03:00:00Z"))).toBe("2026-11-18");
  });
});

describe("addDays", () => {
  it("rolls over a month end", () => {
    expect(addDays("2026-11-28", 7)).toBe("2026-12-05");
  });
  it("rolls over a year end", () => {
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
  });
});

describe("dueDates", () => {
  const base = getAccountById("a1b2c3")!;
  const noShow = { ...base, kickoffOutcome: "no_show" as const };
  const futureKickoff = { ...base, kickoffCallOn: "2026-11-30" };
  const waived = {
    ...base,
    kickoffOutcome: "waived" as const,
    kickoffWaivedOn: "2026-11-20",
    kickoffCallOn: null,
  };

  it("R6 due dates follow the chain", () => {
    expect(calculateDueDates(base, "2026-11-25")).toEqual({
      welcome: "2026-11-02",
      plan: "2026-11-11",
      tools: null,
      handoff: null,
    });
  });
  it("R6 no-show leaves plan unscheduled", () => {
    expect(calculateDueDates(noShow, "2026-11-25").plan).toBeNull();
  });
  it("R6 future kickoff leaves plan unscheduled", () => {
    expect(calculateDueDates(futureKickoff, "2026-11-25").plan).toBeNull();
  });
  it("R6 kickoff date itself schedules plan for tomorrow", () => {
    expect(calculateDueDates(futureKickoff, "2026-11-30").plan).toBe(
      "2026-12-01",
    );
  });
  it("R6 waived kickoff schedules plan from the waive date", () => {
    expect(calculateDueDates(waived, "2026-11-25").plan).toBe("2026-11-21");
  });
});

describe("daysOverdue", () => {
  it("14 days late", () => {
    expect(calculateDaysOverdue("2026-11-11", "2026-11-25")).toBe(14);
  });
  it("due today is 0", () => {
    expect(calculateDaysOverdue("2026-11-25", "2026-11-25")).toBe(0);
  });
  it("not due yet is negative", () => {
    expect(calculateDaysOverdue("2026-11-30", "2026-11-25")).toBe(-5);
  });
  it("counts across a month end", () => {
    expect(calculateDaysOverdue("2026-11-28", "2026-12-02")).toBe(4);
  });
});

describe("healthFor", () => {
  it("R9 a negative overdue value is green", () => {
    expect(healthFor(-5)).toBe("green");
  });
  it("R9 due today stays green", () => {
    expect(healthFor(0)).toBe("green");
  });
  it("R9 1 day overdue is yellow", () => {
    expect(healthFor(1)).toBe("yellow");
  });
  it("R9 3 days overdue is still yellow", () => {
    expect(healthFor(3)).toBe("yellow");
  });
  it("R9 4 days overdue is red", () => {
    expect(healthFor(4)).toBe("red");
  });
});

describe("openTouchpoints", () => {
  const base = getAccountById("a1b2c3")!;
  const greenFamily = getAccountById("a2b3c4")!;
  const dueToday = {
    ...base,
    startDate: "2026-11-25",
    welcomeSentOn: null,
    kickoffCallOn: null,
    kickoffOutcome: null,
  };
  const twoRow = { ...base, welcomeSentOn: null };

  it("R8 overdue touchpoint is open", () => {
    expect(openTouchpoints(base, "2026-11-25")).toEqual([
      { name: "T4 Plan and next steps", daysOverdue: 14 },
    ]);
  });
  it("R8 nothing open when done or not yet scheduled", () => {
    expect(openTouchpoints(greenFamily, "2026-11-25")).toEqual([]);
  });
  it("R8 touchpoint due today is open with 0 days overdue", () => {
    expect(openTouchpoints(dueToday, "2026-11-25")).toEqual([
      { name: "T1 Welcome", daysOverdue: 0 },
    ]);
  });
  it("R8 one row per open touchpoint", () => {
    expect(openTouchpoints(twoRow, "2026-11-25")).toEqual([
      { name: "T1 Welcome", daysOverdue: 23 },
      { name: "T4 Plan and next steps", daysOverdue: 14 },
    ]);
  });
});

describe("healthLabel", () => {
  it("R14 red health displays the correct message", () => {
    expect(healthLabel("red", 19)).toBe("Red · 19 days overdue");
  });
  it("R14 yellow health displays the correct message", () => {
    expect(healthLabel("yellow", 2)).toBe("Yellow · 2 days overdue");
  });
  it("R14 yellow health displays the correct message when singular", () => {
    expect(healthLabel("yellow", 1)).toBe("Yellow · 1 day overdue");
  });
  it("R14 green health displays the correct message", () => {
    expect(healthLabel("green", 0)).toBe("Green");
  });
});
