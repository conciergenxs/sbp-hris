/**
 * Overtime as Talenta records it. The admin form books overtime against the
 * employee's shift: on a workday as minutes before the shift starts and/or
 * after it ends (each with its own break); on a day off or holiday as a
 * schedule in and out. Admin requests are approved at once; imported
 * requests go to the approval line. Plans have an employee view next to the
 * plan view.
 */
import { mockRequest } from "@/mocks/runtime";
import { employeeById } from "@/mocks/data/employees";
import {
  calcOvertime,
  limitCheck,
  overtimePlans,
  overtimeRequests,
  type OvertimePlan,
} from "@/mocks/time/overtime";
import { overtimeLeaveDays, OT_LEAVE_RULE } from "@/mocks/time/overtime-extra";
import { fromMin, toMin } from "@/mocks/time/util";
import { createOvertime, previewOvertime, type OvertimeInput } from "@/lib/api/time";
import type { InboxStatus } from "@/mocks/inbox";

export { overtimeLeaveDays, OT_LEAVE_RULE };

export type Compensation = "Paid overtime" | "Overtime leave";

export interface OvertimeForm {
  employeeId: string;
  date: string;
  compensation: Compensation;
  reason: string;
  /** Workday: minutes before the shift starts and after it ends, each with a break. */
  before: number;
  breakBefore: number;
  after: number;
  breakAfter: number;
  /** Day off or holiday: the overtime schedule. */
  scheduleIn: string;
  scheduleOut: string;
  breakMinutes: number;
  attachmentName: string | null;
}

/** The shift that day and whether it is a workday (Talenta reads it from the schedule). */
export function shiftOn(employeeId: string, date: string) {
  const p = employeeId && date ? previewOvertime(employeeId, date, "09:00", "10:00", 0) : null;
  return p ? { shift: p.shift, dayType: p.dayType } : null;
}

/** Turns the form into start, end, break and worked minutes. */
export function resolveOvertime(f: OvertimeForm) {
  const day = shiftOn(f.employeeId, f.date);
  if (!day) return null;
  if (day.dayType === "Workday" && day.shift.kind === "work") {
    const s = toMin(day.shift.start);
    const e = toMin(day.shift.end);
    const before = Math.max(0, f.before);
    const after = Math.max(0, f.after);
    const minutes = Math.max(0, before - f.breakBefore) + Math.max(0, after - f.breakAfter);
    return {
      ...day,
      startTime: before ? fromMin(s - before) : fromMin(e),
      endTime: after ? fromMin(e + after) : fromMin(s),
      breakMinutes: (before ? f.breakBefore : 0) + (after ? f.breakAfter : 0),
      minutes,
    };
  }
  if (!f.scheduleIn || !f.scheduleOut)
    return { ...day, startTime: "", endTime: "", breakMinutes: 0, minutes: 0 };
  let gross = toMin(f.scheduleOut) - toMin(f.scheduleIn);
  if (gross <= 0) gross += 1440;
  return {
    ...day,
    startTime: f.scheduleIn,
    endTime: f.scheduleOut,
    breakMinutes: f.breakMinutes,
    minutes: Math.max(0, gross - f.breakMinutes),
  };
}

/** Live preview for the form: pay (or leave days), limits and the shift. */
export function previewForm(f: OvertimeForm) {
  const r = resolveOvertime(f);
  const e = employeeById(f.employeeId);
  if (!r || !e || !r.minutes) return r ? { ...r, calc: null, limits: null, leaveDays: 0 } : null;
  return {
    ...r,
    calc: calcOvertime(e, f.date, r.minutes, r.dayType),
    limits: limitCheck(e, f.date, r.minutes, r.dayType),
    leaveDays: overtimeLeaveDays(r.minutes),
  };
}

function toInput(f: OvertimeForm, approveNow: boolean): OvertimeInput {
  const r = resolveOvertime(f);
  return {
    employeeId: f.employeeId,
    date: f.date,
    startTime: r?.startTime ?? "",
    endTime: r?.endTime ?? "",
    breakMinutes: r?.breakMinutes ?? 0,
    minutes: r?.minutes,
    reason: f.reason,
    approveNow,
    compensation: f.compensation,
    attachmentName: f.attachmentName,
  };
}

/** Talenta: overtime an admin requests on someone's behalf is approved at once. */
/** Overtime filed in the dashboard. Your own goes to your approver; nobody approves their own. */
export function requestOvertimeAsAdmin(f: OvertimeForm, by: string) {
  return createOvertime(toInput(f, f.employeeId !== by), by);
}

/** Mass overtime from the import template; each row goes to its approval line. */
export async function importOvertime(rows: OvertimeForm[], by: string) {
  const out = [];
  for (const f of rows) out.push(await createOvertime(toInput(f, false), by));
  return out;
}

// ── Planning: employee view ─────────────────────────────────────────────────

export type ClaimView = "Not yet claimed" | "Claimed" | "Approved" | "Rejected" | "Cancelled";

export interface PlanAssignment {
  key: string;
  plan: OvertimePlan;
  employeeId: string;
  minutes: number;
  /** Planning approval (the plan itself). */
  planStatus: InboxStatus;
  /** The overtime claimed against the plan. */
  claim: ClaimView;
  requestId: string | null;
}

export function plannedMinutes(p: OvertimePlan, employeeId: string) {
  return p.minutesByEmployee?.[employeeId] ?? p.minutes;
}

export function listPlanAssignments() {
  return mockRequest(() =>
    overtimePlans.flatMap((p): PlanAssignment[] =>
      p.employeeIds.map((id) => {
        const req = overtimeRequests.find((r) => r.planId === p.id && r.employeeId === id);
        const claim: ClaimView =
          p.status === "cancelled" || p.status === "rejected"
            ? "Cancelled"
            : req?.status === "approved"
              ? "Approved"
              : req?.status === "rejected"
                ? "Rejected"
                : req?.status === "pending"
                  ? "Claimed"
                  : (p.claims[id] ?? "Not yet claimed");
        return {
          key: `${p.id}:${id}`,
          plan: p,
          employeeId: id,
          minutes: plannedMinutes(p, id),
          planStatus: p.status,
          claim,
          requestId: req?.id ?? null,
        };
      }),
    ),
  );
}
