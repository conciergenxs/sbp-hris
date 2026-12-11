/**
 * What happens after an overtime decision, following Talenta:
 * - A claim against an overtime plan takes the claim's outcome (Approved or
 *   Rejected), so the plan shows where each assignment stands.
 * - Overtime compensated as leave is converted to leave days and added to
 *   the annual leave balance instead of being paid.
 */
import { balanceAdjustments } from "@/mocks/time/leave";
import {
  dayTypeFor,
  overtimePlans,
  overtimeRequests,
  type OvertimePlan,
  type OvertimeRequest,
} from "@/mocks/time/overtime";
import { employeeById } from "@/mocks/data/employees";
import { day } from "@/mocks/dates";
import { fromMin, toMin } from "@/mocks/time/util";
import { fmtDate } from "@/lib/format";

/** SBP's overtime leave rule: every full 4 hours of approved overtime is half a day. */
export const OT_LEAVE_RULE = { everyMinutes: 240, days: 0.5 } as const;

export function overtimeLeaveDays(minutes: number): number {
  return Math.floor(minutes / OT_LEAVE_RULE.everyMinutes) * OT_LEAVE_RULE.days;
}

export type ClaimStatus = OvertimePlan["claims"][string];

export function afterOvertimeDecision(r: OvertimeRequest, by: string) {
  if (r.planId) {
    const p = overtimePlans.find((x) => x.id === r.planId);
    if (p && r.employeeId in p.claims) {
      if (r.status === "approved") p.claims[r.employeeId] = "Approved";
      else if (r.status === "rejected") p.claims[r.employeeId] = "Rejected";
    }
  }
  if (r.status === "approved" && r.compensation === "Overtime leave") {
    const days = overtimeLeaveDays(r.minutes);
    const already = balanceAdjustments.some((a) => a.reason.includes(`[${r.id}]`));
    if (days > 0 && !already)
      balanceAdjustments.push({
        id: `adj-ot-${r.id}`,
        employeeId: r.employeeId,
        policyId: "lp-annual",
        days,
        reason: `Overtime leave for ${fmtDate(r.date)} [${r.id}]`,
        effectiveDate: r.date,
        by,
        at: new Date().toISOString(),
      });
  }
}

// ── Demo variety (pending items only, so paid payroll history is untouched) ──

(function seedVariety() {
  // Office staff often take long overtime as leave instead of pay.
  const office = new Set(["br-asemka"]);
  overtimeRequests
    .filter(
      (r) =>
        r.status === "pending" &&
        !r.planId &&
        r.minutes >= 240 &&
        office.has(employeeById(r.employeeId)?.branchId ?? ""),
    )
    .slice(0, 2)
    .forEach((r) => (r.compensation = "Overtime leave"));
  const longPending = overtimeRequests.filter(
    (r) =>
      r.status === "pending" && !r.planId && r.minutes >= 240 && r.compensation === "Paid overtime",
  );
  longPending.slice(0, 2).forEach((r) => (r.compensation = "Overtime leave"));

  // A past approved plan with one claim waiting and one turned down, so the
  // plan shows every claim status Talenta has.
  const past = overtimePlans.find(
    (p) =>
      p.status === "approved" &&
      p.date < day(0) &&
      Object.values(p.claims).filter((c) => c === "Not yet claimed").length >= 2,
  );
  if (past) {
    const open = Object.keys(past.claims).filter((id) => past.claims[id] === "Not yet claimed");
    const mins = (id: string) => past.minutesByEmployee?.[id] ?? past.minutes;
    const claim = (id: string, status: "pending" | "rejected", hoursAgo: number) => {
      const e = employeeById(id);
      if (!e) return;
      overtimeRequests.unshift({
        id: `ot-claim-${past.id}-${id}`,
        employeeId: id,
        date: past.date,
        dayType: dayTypeFor(e, past.date),
        startTime: past.startTime,
        endTime: fromMin(toMin(past.startTime) + mins(id)),
        breakMinutes: 0,
        minutes: mins(id),
        reason: past.name,
        compensation: "Paid overtime",
        attachmentName: null,
        planId: past.id,
        submittedAt: new Date(Date.now() - hoursAgo * 3_600_000).toISOString(),
        status,
        steps: [
          status === "pending"
            ? { approverId: past.createdBy, status: "waiting" }
            : {
                approverId: past.createdBy,
                status: "rejected",
                actedAt: new Date(Date.now() - (hoursAgo - 2) * 3_600_000).toISOString(),
                note: "No clock-out after the shift that day. Check with your supervisor.",
              },
        ],
        filedBy: id,
      });
      past.claims[id] = status === "pending" ? "Claimed" : "Rejected";
    };
    claim(open[0]!, "pending", 5);
    claim(open[1]!, "rejected", 30);
  }
})();
