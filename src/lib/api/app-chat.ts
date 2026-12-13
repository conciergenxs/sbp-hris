/**
 * What Sabi (the Chat tab's assistant) knows about the person asking: their
 * leave balance, the next payday, today's shift and the late rule, and next
 * week's schedule. Sabi only answers from these and points to the menus.
 */
import { mockRequest, must } from "@/mocks/runtime";
import { addDays, today, ymd } from "@/mocks/dates";
import { employeeById } from "@/mocks/data/employees";
import { shiftFor } from "@/mocks/time/shifts";
import { annualBalance } from "@/mocks/time/leave";
import { todayCardSync } from "@/lib/api/app";
import { nextPayday } from "@/lib/api/payroll";

export interface WeekRun {
  /** First and last date of a run of days with the same hours. */
  from: string;
  to: string;
  off: boolean;
  start: string;
  end: string;
}

export interface SabiFacts {
  leaveLeft: number;
  payday: { date: string; daysUntil: number };
  todayShift: { off: boolean; start: string; end: string };
  graceIn: number;
  lateCut: number | null;
  nextWeek: WeekRun[];
}

export async function sabiFacts(employeeId: string): Promise<SabiFacts> {
  const payday = await nextPayday(employeeById(employeeId)?.entityId);
  return mockRequest(() => {
    const e = must(employeeById(employeeId), "Employee");
    const annual = annualBalance(e.id);
    const card = todayCardSync(e.id);

    // Monday to Sunday of next week, folded into runs with the same hours.
    const now = today();
    const monday = addDays(now, (8 - now.getDay()) % 7 || 7);
    const runs: WeekRun[] = [];
    for (let i = 0; i < 7; i++) {
      const date = ymd(addDays(monday, i));
      const s = shiftFor(e, date);
      const off = s.kind !== "work";
      const last = runs[runs.length - 1];
      if (last && last.off === off && (off || (last.start === s.start && last.end === s.end)))
        last.to = date;
      else runs.push({ from: date, to: date, off, start: s.start, end: s.end });
    }

    return {
      leaveLeft: annual.remaining,
      payday: { date: payday.date, daysUntil: payday.daysUntil },
      todayShift: {
        off: card.shift.kind !== "work",
        start: card.shift.start,
        end: card.shift.end,
      },
      graceIn: card.graceIn,
      lateCut: card.lateCut,
      nextWeek: runs,
    };
  });
}
