import {Account} from "@/lib/accounts";

export const defaultRules = {
  welcomeAfterStartDays: 0,       // R6
  reminderIntervalDays: 3,        // R7
  planPostKickoffDays: 1,         // R6
  planPostWaivedKickoffDays: 1,   // R21
  noShowOutreachDays: 1,          // R20
  toolsPostPlanDays: 7,           // R6
  handoffPostToolsDays: 7,        // R6
  quietCheckInDays: 7,            // R22
  escalateAfterReminders: 2,      // R7, R9
  yellowAtDaysOverdue: 1,         // R9
  redAtDaysOverdue: 4             // R9
} as const

export type DueDates = {
  welcome: string;           // T1: always known (start date)
  plan: string | null;       // T4
  tools: string | null;      // T5
  handoff: string | null;    // T6
}

type Health = "green" | "yellow" | "red";

export function todayInChicago(now: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Chicago",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now)
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function parseYMD (formattedDate: string ): [number, number, number] {
  return formattedDate.split("-").map(Number) as [number, number, number];
}
function toUtcMs(date: string): number {
  const [year, month, day] = parseYMD(date);
  return Date.UTC(year, month -1, day);
}
export function addDays(date: string, days: number): string {
  return new Date(toUtcMs(date) + days * MS_PER_DAY).toISOString().slice(0,10);
}

export function dueDates(account: Account, today: string): DueDates {
  let plan: string | null = null;

  // Calculate plan
  if (account.kickoffOutcome === "waived" && account.kickoffWaivedOn) {
    plan = addDays(account.kickoffWaivedOn, defaultRules.planPostWaivedKickoffDays);
  } else if (account.kickoffCallOn && account.kickoffCallOn <= today && account.kickoffOutcome !== "no_show") {
    plan = addDays(account.kickoffCallOn, defaultRules.planPostKickoffDays);
  }

  // Calculate tools
  const tools = account.planSharedOn
    ? addDays(account.planSharedOn, defaultRules.toolsPostPlanDays)
    : null;

  // Calculate handoff
  const handoff = account.toolsSharedOn
    ? addDays(account.toolsSharedOn, defaultRules.handoffPostToolsDays)
    : null;

  return {
    welcome: account.startDate,
    plan: plan,
    tools: tools,
    handoff: handoff
 }
}

export function daysOverdue(dueDate: string, today: string): number {
  return Math.round(((toUtcMs(today) - toUtcMs(dueDate)) / MS_PER_DAY));
}

export function healthFor(daysOverdue: number): Health {
  if (daysOverdue >=4 ) {
    return "red";
  } else if (daysOverdue >=1) {
    return "yellow";
  }else {
    return "green";
  }
}
