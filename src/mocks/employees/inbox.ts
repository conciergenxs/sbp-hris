import { applyStep, registerInboxSource, type InboxItem, type InboxSource } from "@/mocks/inbox";
import { employeeById } from "@/mocks/data/employees";
import { fmtDate, fmtMonth } from "@/lib/format";
import {
  applyDataChange,
  applyDue,
  applyTransfer,
  dataChanges,
  mppRequests,
  offboardingTasks,
  resignations,
  transfers,
} from "@/mocks/employees/store";
import {
  branchName,
  departmentName,
  entityShort,
  placementDiff,
  positionName,
} from "@/mocks/employees/labels";
import { reasonByKey } from "@/lib/api/employees-severance";
import { day } from "@/mocks/dates";
import { fail } from "@/mocks/runtime";
import "@/mocks/employees/documents";

// ── Transfers ─────────────────────────────────────────────────────────────

registerInboxSource({
  key: "emp-transfer",
  category: "Transfer",
  list: () => {
    applyDue();
    return transfers.map<InboxItem>((t) => {
      const diff = placementDiff(t.from, t.to);
      return {
        id: `emp-transfer:${t.id}`,
        sourceKey: "emp-transfer",
        recordId: t.id,
        category: "Transfer",
        employeeId: t.employeeId,
        title: `${t.type}: ${employeeById(t.employeeId)?.fullName ?? ""}`,
        summary: `${diff[0] ? `${diff[0].from} → ${diff[0].to}` : t.type}, effective ${fmtDate(t.effectiveDate)}`,
        submittedAt: t.createdAt,
        status: t.status,
        details: [
          { label: "Transaction", value: t.number },
          { label: "Transfer type", value: t.type },
          { label: "Effective date", value: fmtDate(t.effectiveDate) },
          ...diff.map((d) => ({ label: d.label, value: `${d.from} → ${d.to}` })),
          { label: "Reason", value: t.reason || "-" },
        ],
        steps: t.steps,
        href: `/employees/transfers?open=${t.id}`,
        attachmentPath: `/docs/transfer-letter/${t.id}`,
      };
    });
  },
  approve: (id, approverId, note) => {
    const t = transfers.find((x) => x.id === id);
    if (!t) fail("Transfer not found.");
    if (t.status !== "pending") fail("This transfer has already been processed.");
    t.status = applyStep(t.steps, approverId, "approved", note);
    if (t.status === "approved" && t.effectiveDate <= day(0)) applyTransfer(t);
  },
  reject: (id, approverId, note) => {
    const t = transfers.find((x) => x.id === id);
    if (!t) fail("Transfer not found.");
    t.status = applyStep(t.steps, approverId, "rejected", note);
  },
});

// ── Resignations ──────────────────────────────────────────────────────────

registerInboxSource({
  key: "emp-resign",
  category: "Resignation",
  list: () =>
    resignations
      .filter((r) => r.offboarding?.status !== "Cancelled")
      .map<InboxItem>((r) => {
        const e = employeeById(r.employeeId);
        return {
          id: `emp-resign:${r.id}`,
          sourceKey: "emp-resign",
          recordId: r.id,
          category: "Resignation",
          employeeId: r.employeeId,
          title: `Resignation: ${e?.fullName ?? ""}`,
          summary: `Last working day ${fmtDate(r.lastDay)}, ${reasonByKey(r.reasonKey).label.toLowerCase()}`,
          submittedAt: r.submittedAt,
          status: r.status,
          details: [
            { label: "Request number", value: r.number },
            {
              label: "Position",
              value: e ? `${positionName(e.positionId)}, ${branchName(e.branchId)}` : "-",
            },
            { label: "Last working day", value: fmtDate(r.lastDay) },
            { label: "Reason", value: reasonByKey(r.reasonKey).label },
            { label: "Employee note", value: r.note || "-" },
            { label: "Submitted via", value: r.source === "ESS" ? "Employee self-service" : "HR" },
          ],
          steps: r.steps,
          href: `/employees/offboarding?open=${r.id}`,
          attachmentPath: `/docs/resignation-letter/${r.id}`,
        };
      }),
  approve: (id, approverId, note) => {
    const r = resignations.find((x) => x.id === id);
    if (!r) fail("Resignation not found.");
    if (r.status !== "pending") fail("This resignation has already been processed.");
    r.status = applyStep(r.steps, approverId, "approved", note);
    if (r.status === "approved") {
      const e = employeeById(r.employeeId);
      if (e) {
        e.resignDate = r.lastDay;
        e.resignReason = r.note || reasonByKey(r.reasonKey).label;
        r.offboarding = {
          status: "Ready to offboard",
          startedAt: null,
          completedAt: null,
          tasks: offboardingTasks(e, r.lastDay, r.id),
        };
      }
    }
  },
  reject: (id, approverId, note) => {
    const r = resignations.find((x) => x.id === id);
    if (!r) fail("Resignation not found.");
    r.status = applyStep(r.steps, approverId, "rejected", note);
  },
});

// ── Manpower planning ─────────────────────────────────────────────────────

registerInboxSource({
  key: "emp-mpp",
  category: "Manpower planning",
  list: () =>
    mppRequests.map<InboxItem>((r) => ({
      id: `emp-mpp:${r.id}`,
      sourceKey: "emp-mpp",
      recordId: r.id,
      category: "Manpower planning",
      employeeId: r.requesterId,
      title: `${r.type}: ${r.headcount} × ${positionName(r.positionId)}`,
      summary: `${branchName(r.branchId)}, from ${fmtMonth(r.startMonth)}`,
      submittedAt: r.submittedAt,
      status: r.status,
      details: [
        { label: "Request number", value: r.number },
        { label: "Request type", value: r.type },
        { label: "Job position", value: positionName(r.positionId) },
        { label: "Department", value: departmentName(r.departmentId) },
        {
          label: "Company and site",
          value: `${entityShort(r.entityId)}, ${branchName(r.branchId)}`,
        },
        { label: "Employment status", value: r.employmentStatus },
        { label: "Requested headcount", value: String(r.headcount) },
        { label: "Start month", value: fmtMonth(r.startMonth) },
        ...(r.replacedEmployeeId
          ? [{ label: "Replacing", value: employeeById(r.replacedEmployeeId)?.fullName ?? "-" }]
          : []),
        { label: "Justification", value: r.justification },
      ],
      steps: r.steps,
      href: `/employees/manpower-planning?open=${r.id}`,
    })),
  approve: (id, approverId, note) => {
    const r = mppRequests.find((x) => x.id === id);
    if (!r) fail("Request not found.");
    if (r.status !== "pending") fail("This request has already been processed.");
    r.status = applyStep(r.steps, approverId, "approved", note);
  },
  reject: (id, approverId, note) => {
    const r = mppRequests.find((x) => x.id === id);
    if (!r) fail("Request not found.");
    r.status = applyStep(r.steps, approverId, "rejected", note);
  },
});

// ── Employee data changes from ESS ────────────────────────────────────────

registerInboxSource({
  key: "emp-data",
  category: "Employee data",
  list: () =>
    dataChanges.map<InboxItem>((r) => ({
      id: `emp-data:${r.id}`,
      sourceKey: "emp-data",
      recordId: r.id,
      category: "Employee data",
      employeeId: r.employeeId,
      title: `${r.kind} change`,
      summary: r.changes.map((c) => `${c.label}: ${c.to}`).join(", "),
      submittedAt: r.submittedAt,
      status: r.status,
      details: [
        ...r.changes.map((c) => ({ label: c.label, value: `${c.from || "-"} → ${c.to}` })),
        { label: "Employee note", value: r.note || "-" },
      ],
      steps: r.steps,
      href: `/employees/${r.employeeId}`,
      attachmentPath: r.attachment ?? undefined,
    })),
  approve: (id, approverId, note) => {
    const r = dataChanges.find((x) => x.id === id);
    if (!r) fail("Request not found.");
    if (r.status !== "pending") fail("This request has already been processed.");
    r.status = applyStep(r.steps, approverId, "approved", note);
    if (r.status === "approved") applyDataChange(r);
  },
  reject: (id, approverId, note) => {
    const r = dataChanges.find((x) => x.id === id);
    if (!r) fail("Request not found.");
    r.status = applyStep(r.steps, approverId, "rejected", note);
  },
});
