/**
 * Time module approvals in the shared Inbox: time off, overtime requests,
 * overtime plans, attendance corrections and change-shift requests.
 */
import {
  applyStep,
  registerInboxSource,
  type InboxItem,
  type InboxStatus,
  type InboxStep,
} from "@/mocks/inbox";
import { notFound } from "@/mocks/runtime";
import { employeeById } from "@/mocks/data/employees";
import { branchById } from "@/mocks/data/company";
import { fmtDate, fmtDuration, idr } from "@/lib/format";
import { leaveRequests, policyById } from "@/mocks/time/leave";
import { calcOvertime, overtimePlans, overtimeRequests } from "@/mocks/time/overtime";
import {
  applyCorrection,
  applyShiftChange,
  correctionRequests,
  shiftChangeRequests,
} from "@/mocks/time/requests";
import { shiftByCode } from "@/mocks/time/shifts";
import { bumpVersion } from "@/mocks/time/util";
import { day } from "@/mocks/dates";
import { bumpInputs } from "@/mocks/payroll/period";

function range(a: string, b: string) {
  return a === b ? fmtDate(a) : `${fmtDate(a)} to ${fmtDate(b)}`;
}

function decide<T extends { status: InboxStatus; steps: InboxStep[] }>(
  list: T[],
  id: string,
  approverId: string,
  decision: "approved" | "rejected",
  note: string | undefined,
  onApproved?: (r: T) => void,
) {
  const r = list.find((x) => (x as unknown as { id: string }).id === id);
  if (!r) notFound("Request");
  if (r.status !== "pending") return;
  r.status = applyStep(r.steps, approverId, decision, note);
  if (r.status === "approved") onApproved?.(r);
  bumpVersion();
}

function registerAll() {
  registerInboxSource({
    key: "time-off",
    category: "Time off",
    list: () =>
      leaveRequests.map((r): InboxItem => {
        const p = policyById(r.policyId);
        return {
          id: `time-off:${r.id}`,
          sourceKey: "time-off",
          recordId: r.id,
          category: "Time off",
          employeeId: r.employeeId,
          title: p?.name ?? "Time off",
          summary: `${range(r.startDate, r.endDate)}, ${r.days} ${r.days === 1 ? "day" : "days"}`,
          submittedAt: r.submittedAt,
          status: r.status,
          details: [
            { label: "Policy", value: `${p?.name ?? ""} (${p?.code ?? ""})` },
            { label: "Dates", value: range(r.startDate, r.endDate) },
            { label: "Days", value: r.halfDay ? `Half day (${r.halfDay})` : String(r.days) },
            { label: "Reason", value: r.reason },
            ...(r.delegateId
              ? [{ label: "Delegate", value: employeeById(r.delegateId)?.fullName ?? "" }]
              : []),
            ...(r.attachmentName ? [{ label: "Attachment", value: r.attachmentName }] : []),
          ],
          steps: r.steps,
          href: `/time/time-off?id=${r.id}`,
        };
      }),
    approve: (id, approverId, note) => decide(leaveRequests, id, approverId, "approved", note),
    reject: (id, approverId, note) => decide(leaveRequests, id, approverId, "rejected", note),
  });

  registerInboxSource({
    key: "overtime",
    category: "Overtime",
    // Waiting requests, plus the last ten days of decisions; older
    // settled overtime lives on the Overtime page.
    list: () =>
      overtimeRequests
        .filter((r) => r.status === "pending" || r.date >= day(-10))
        .map((r): InboxItem => {
          const e = employeeById(r.employeeId)!;
          const calc = calcOvertime(e, r.date, r.minutes, r.dayType);
          return {
            id: `overtime:${r.id}`,
            sourceKey: "overtime",
            recordId: r.id,
            category: "Overtime",
            employeeId: r.employeeId,
            title: `Overtime, ${r.dayType.toLowerCase()}`,
            summary: `${fmtDate(r.date)}, ${r.startTime}–${r.endTime} (${fmtDuration(r.minutes)})`,
            submittedAt: r.submittedAt,
            status: r.status,
            amount: calc.total,
            details: [
              { label: "Date", value: fmtDate(r.date) },
              {
                label: "Time",
                value: `${r.startTime}–${r.endTime}${r.breakMinutes ? `, ${r.breakMinutes} min break` : ""}`,
              },
              { label: "Duration", value: fmtDuration(r.minutes) },
              { label: "Day type", value: r.dayType },
              { label: "Reason", value: r.reason },
              { label: "Estimated pay (PP 35/2021)", value: idr(calc.total) },
            ],
            steps: r.steps,
            href: `/time/overtime?id=${r.id}`,
          };
        }),
    approve: (id, approverId, note) =>
      decide(overtimeRequests, id, approverId, "approved", note, (r) =>
        bumpInputs(employeeById(r.employeeId)!.entityId),
      ),
    reject: (id, approverId, note) => decide(overtimeRequests, id, approverId, "rejected", note),
  });

  registerInboxSource({
    key: "overtime-plan",
    category: "Overtime",
    list: () =>
      overtimePlans.map((p): InboxItem => ({
        id: `overtime-plan:${p.id}`,
        sourceKey: "overtime-plan",
        recordId: p.id,
        category: "Overtime",
        employeeId: p.createdBy,
        title: `Overtime plan: ${p.name}`,
        summary: `${fmtDate(p.date)}, ${p.employeeIds.length} employees, ${fmtDuration(p.minutes)} each`,
        submittedAt: p.submittedAt,
        status: p.status,
        details: [
          { label: "Site", value: branchById(p.branchId)?.name ?? "" },
          { label: "Date", value: fmtDate(p.date) },
          { label: "Start", value: p.startTime },
          { label: "Planned duration", value: fmtDuration(p.minutes) },
          { label: "Employees", value: String(p.employeeIds.length) },
          { label: "Reason", value: p.reason },
        ],
        steps: p.steps,
        href: `/time/overtime?tab=plans&id=${p.id}`,
      })),
    approve: (id, approverId, note) => decide(overtimePlans, id, approverId, "approved", note),
    reject: (id, approverId, note) => decide(overtimePlans, id, approverId, "rejected", note),
  });

  registerInboxSource({
    key: "attendance",
    category: "Attendance",
    list: () =>
      correctionRequests.map((r): InboxItem => ({
        id: `attendance:${r.id}`,
        sourceKey: "attendance",
        recordId: r.id,
        category: "Attendance",
        employeeId: r.employeeId,
        title: `Attendance correction: ${r.category.toLowerCase()}`,
        summary: `${fmtDate(r.date)}, clock in ${r.clockIn ?? "-"}, clock out ${r.clockOut ?? "-"}`,
        submittedAt: r.submittedAt,
        status: r.status,
        details: [
          { label: "Date", value: fmtDate(r.date) },
          { label: "Recorded", value: `${r.originalIn ?? "-"} to ${r.originalOut ?? "-"}` },
          { label: "Requested", value: `${r.clockIn ?? "-"} to ${r.clockOut ?? "-"}` },
          { label: "Reason", value: r.reason },
          ...(r.attachmentName ? [{ label: "Attachment", value: r.attachmentName }] : []),
        ],
        steps: r.steps,
        href: `/time/attendance?tab=corrections&id=${r.id}`,
      })),
    approve: (id, approverId, note) =>
      decide(correctionRequests, id, approverId, "approved", note, (r) =>
        applyCorrection(r, approverId),
      ),
    reject: (id, approverId, note) => decide(correctionRequests, id, approverId, "rejected", note),
  });

  registerInboxSource({
    key: "change-shift",
    category: "Change shift",
    list: () =>
      shiftChangeRequests.map((r): InboxItem => {
        const from = shiftByCode(r.fromShift);
        const to = shiftByCode(r.toShift);
        return {
          id: `change-shift:${r.id}`,
          sourceKey: "change-shift",
          recordId: r.id,
          category: "Change shift",
          employeeId: r.employeeId,
          title: `Change shift to ${to?.name ?? r.toShift}`,
          summary: `${fmtDate(r.date)}, ${from?.name ?? r.fromShift} to ${to?.name ?? r.toShift}`,
          submittedAt: r.submittedAt,
          status: r.status,
          details: [
            { label: "Date", value: fmtDate(r.date) },
            {
              label: "Current shift",
              value: from ? `${from.name}, ${from.start}–${from.end}` : r.fromShift,
            },
            {
              label: "Requested shift",
              value: to ? `${to.name}, ${to.start}–${to.end}` : r.toShift,
            },
            ...(r.swapWithId
              ? [{ label: "Swap with", value: employeeById(r.swapWithId)?.fullName ?? "" }]
              : []),
            { label: "Reason", value: r.reason },
          ],
          steps: r.steps,
          href: `/time/schedules?tab=requests&id=${r.id}`,
        };
      }),
    approve: (id, approverId, note) =>
      decide(shiftChangeRequests, id, approverId, "approved", note, (r) =>
        applyShiftChange(r, approverId),
      ),
    reject: (id, approverId, note) => decide(shiftChangeRequests, id, approverId, "rejected", note),
  });
}

registerAll();
