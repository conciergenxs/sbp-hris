/**
 * Employee app, money and profile area: payslips and 1721-A1, profile and
 * data-change requests, documents, reprimands, calendar, org chart and the
 * new joiner's onboarding. Reads and writes the owning modules' stores
 * (payroll, employees, time), so a data change sent here shows in the
 * dashboard Inbox under "Employee data" in the same tab.
 */
import { fail, mockRequest, must, newId, sizeLabel } from "@/mocks/runtime";
import "@/mocks/inbox-sources";
import { day, monthEnd, parseYmd, today } from "@/mocks/dates";
import { employeeById, employees, type Employee } from "@/mocks/data/employees";
import {
  branchById,
  departmentById,
  entityById,
  levelById,
  positionById,
} from "@/mocks/data/company";
import { registerMockFile } from "@/mocks/files";
import {
  dataChanges,
  hrFor,
  onboardings,
  reprimands,
  reprimandStatus,
  uploadedDocuments,
  type DataChange,
  type DataChangeKind,
  type DataChangeRequest,
  type EmployeeDocument,
  type Onboarding,
} from "@/mocks/employees/store";
import { ensureSnapshot, runById, runs } from "@/mocks/payroll/store";
import { employeePayslips, type EmployeePayslip } from "@/lib/api/payroll";
import type { PayLine, TaxDetail } from "@/mocks/payroll/engine";
import { a1Employees, computeA1, type A1 } from "@/mocks/payroll/compliance";
import { thrRuns } from "@/mocks/payroll/thr";
import { a1Path, payslipPath } from "@/mocks/payroll/docs";
import { leaveRequests } from "@/mocks/time/leave";
import { eventsBetween, type CalendarEvent } from "@/mocks/time/holidays";
import { checksFor } from "@/mocks/time/geo";
import { photoUploads } from "@/mocks/time/photos";
import {
  companyFiles,
  extraContacts,
  extraContactsOf,
  joinerTasksOf,
  onboardingForms,
  reprimandAcks,
  seededAck,
  type CompanyFile,
  type ExtraContact,
  type JoinerTask,
  type JoinerTaskKind,
  type OnboardingForm,
} from "@/mocks/app/account";
import { approvalChain, listEmployeeDocuments } from "@/lib/api/employees";
import { synced } from "@/lib/sync";
import {
  reprimandTypeByName,
  reprimandTypes,
  type ReprimandEffect,
} from "@/mocks/employees/reprimand-types";

export type { CompanyFile, ExtraContact, JoinerTask, JoinerTaskKind, OnboardingForm };
export type { DataChangeRequest, EmployeeDocument, A1, CalendarEvent };

const me = (id: string) => must(employeeById(id), "Employee");

// ── Payslips ──────────────────────────────────────────────────────────────

export interface PayslipLine {
  code: string;
  label: string;
  amount: number;
}

export interface PayslipDetail {
  runId: string;
  month: string;
  paymentDate: string;
  publishedAt: string | null;
  company: { shortName: string; legalName: string };
  employee: {
    name: string;
    code: string;
    position: string;
    department: string;
    site: string;
    grade: string;
  };
  bank: { name: string; accountNumber: string; accountHolder: string };
  ptkp: string;
  earnings: PayslipLine[];
  /** Deductions other than BPJS and PPh 21 (unpaid absence, loan, cash advance). */
  deductions: PayslipLine[];
  /** The employee's BPJS contributions (JHT, JP, Kesehatan). */
  bpjs: PayslipLine[];
  /** Paid by the company on top of pay; not part of take-home pay. */
  benefits: PayslipLine[];
  /** `thrTaxed`: THR paid this month, taxed together with this salary. */
  tax: Pick<TaxDetail, "method" | "category" | "terRate" | "monthlyGross" | "pph21" | "thrTaxed">;
  totals: { earnings: number; deductions: number; net: number; bpjs: number; benefits: number };
  attendance: {
    scheduledDays: number;
    presentDays: number;
    leaveDays: number;
    absentDays: number;
    lateCount: number;
    overtimeHours: number;
  };
  proration: { daysEmployed: number; daysInMonth: number } | null;
  pdfPath: string;
}

const line = (l: PayLine): PayslipLine => ({ code: l.code, label: l.label, amount: l.amount });

/**
 * Lines the app leaves off the payslip: reimbursements are paid on their own
 * transfer, and loan installments stay hidden for now. The totals and the
 * net pay are taken without them, so the slip still adds up.
 */
const OFF_SLIP = new Set(["REIMB", "LOAN"]);
const onSlip = (l: PayLine) => !OFF_SLIP.has(l.code);

type Snapshot = ReturnType<typeof ensureSnapshot>[number];
function slipTotals(p: Snapshot) {
  const sum = (ls: PayLine[]) => ls.filter((l) => !onSlip(l)).reduce((s, l) => s + l.amount, 0);
  const offEarn = sum(p.earnings);
  const offDed = sum(p.deductions);
  return {
    earnings: p.totals.earnings - offEarn,
    deductions: p.totals.deductions - offDed,
    net: p.totals.net - offEarn + offDed,
  };
}

/** My payslips, newest first, with the app's totals (see `OFF_SLIP`). */
export async function myPayslips(employeeId: string): Promise<EmployeePayslip[]> {
  const list = await employeePayslips(employeeId);
  return list.map((s) => {
    const run = runById(s.runId);
    const p = run && ensureSnapshot(run).find((x) => x.employeeId === employeeId);
    return p ? { ...s, ...slipTotals(p) } : s;
  });
}

/** One published payslip of mine, with every component. */
export function getPayslipDetail(runId: string, employeeId: string): Promise<PayslipDetail> {
  return mockRequest(() => {
    const run = must(runById(runId), "Payslip");
    if (!run.publishedAt) fail("This payslip isn't published yet.", 404);
    const p = must(
      ensureSnapshot(run).find((x) => x.employeeId === employeeId),
      "Payslip",
    );
    const e = me(employeeId);
    const ent = entityById(run.entityId);
    const bpjs = p.deductions.filter((d) => /^(JHT|JP|KES)_EE$/.test(d.code));
    const other = p.deductions.filter((d) => !bpjs.includes(d) && d.code !== "PPH21");
    return {
      runId,
      month: run.month,
      paymentDate: run.paymentDate,
      publishedAt: run.publishedAt,
      company: { shortName: ent?.shortName ?? "", legalName: ent?.legalName ?? "" },
      employee: {
        name: e.fullName,
        code: e.employeeId,
        position: positionById(p.positionId)?.name ?? "",
        department: departmentById(p.departmentId)?.name ?? "",
        site: branchById(p.branchId)?.name ?? "",
        grade: levelById(p.levelId)?.grade ?? e.grade,
      },
      bank: p.bank,
      ptkp: p.ptkp,
      earnings: p.earnings.filter((l) => l.amount !== 0 && onSlip(l)).map(line),
      deductions: other.filter((l) => l.amount !== 0 && onSlip(l)).map(line),
      bpjs: bpjs.map(line),
      benefits: p.benefits.filter((l) => l.amount !== 0).map(line),
      tax: {
        method: p.tax.method,
        category: p.tax.category,
        terRate: p.tax.terRate,
        monthlyGross: p.tax.monthlyGross,
        pph21: p.tax.pph21,
        thrTaxed: p.tax.thrTaxed ?? 0,
      },
      totals: {
        ...slipTotals(p),
        bpjs: bpjs.reduce((s, l) => s + l.amount, 0),
        benefits: p.totals.benefits,
      },
      attendance: {
        scheduledDays: p.attendance.scheduledDays,
        presentDays: p.attendance.presentDays,
        leaveDays: p.attendance.leaveDays,
        absentDays: p.attendance.absentDays,
        lateCount: p.attendance.lateCount,
        overtimeHours: p.attendance.overtimeHours,
      },
      proration: p.proration
        ? { daysEmployed: p.proration.daysEmployed, daysInMonth: p.proration.daysInMonth }
        : null,
      pdfPath: payslipPath(run, employeeId),
    };
  });
}

// ── THR ───────────────────────────────────────────────────────────────────

export interface ThrSlip {
  runId: string;
  name: string;
  holiday: string;
  paymentDate: string;
  amount: number;
  /** Monthly wage THR is based on (basic plus fixed allowance). */
  wage: number;
  serviceMonths: number;
  /** 1 for 12+ months of service, months/12 below that. */
  factor: number;
  bank: { name: string; accountNumber: string; accountHolder: string };
  /** The salary month whose PPh 21 includes this THR. */
  taxedInMonth: string;
  /** That month's payslip once it is published, to open from the THR slip. */
  taxedInRunId: string | null;
}

/** My THR, one per paid THR run, newest first. Shown once the run is paid. */
export function myThrSlips(employeeId: string): Promise<ThrSlip[]> {
  return mockRequest(() => {
    const e = me(employeeId);
    return thrRuns
      .filter((r) => r.entityId === e.entityId && r.status === "Paid" && r.lines)
      .flatMap((r) => {
        const l = r.lines!.find((x) => x.employeeId === employeeId);
        if (!l || l.amount <= 0) return [];
        const month = r.paymentDate.slice(0, 7);
        const salary = runs.find(
          (x) => x.entityId === r.entityId && x.month === month && x.publishedAt,
        );
        return [
          {
            runId: r.id,
            name: r.name,
            holiday: r.holiday,
            paymentDate: r.paymentDate,
            amount: l.amount,
            wage: l.wage,
            serviceMonths: l.serviceMonths,
            factor: l.factor,
            bank: e.bank,
            taxedInMonth: month,
            taxedInRunId: salary?.id ?? null,
          },
        ];
      })
      .sort((a, b) => b.paymentDate.localeCompare(a.paymentDate));
  }, 200);
}

/** Published payslips by payroll month, so a request can point at the slip it was paid in. */
export function mySlipMonths(employeeId: string): Promise<Record<string, string>> {
  return mockRequest(() => {
    const e = me(employeeId);
    const out: Record<string, string> = {};
    for (const r of runs) if (r.entityId === e.entityId && r.publishedAt) out[r.month] = r.id;
    return out;
  }, 120);
}

export interface TaxSlip {
  year: number;
  /** Issued once the year's December payroll is paid. */
  issued: boolean;
  a1: A1 | null;
  pdfPath: string | null;
  companyName: string;
}

/** My 1721-A1 per tax year with payroll, newest first. */
export function myTaxSlips(employeeId: string): Promise<TaxSlip[]> {
  return mockRequest(() => {
    const e = me(employeeId);
    const years = [
      ...new Set(
        runs
          .filter((r) => r.entityId === e.entityId && r.status !== "Draft")
          .map((r) => Number(r.month.slice(0, 4))),
      ),
    ].sort((a, b) => b - a);
    const company = entityById(e.entityId)?.legalName ?? "";
    return years.map((year) => {
      const dec = runs.find((r) => r.entityId === e.entityId && r.month === `${year}-12`);
      const issued = dec?.status === "Paid" && a1Employees(e.entityId, year).includes(e.id);
      const a1 = issued ? computeA1(e.entityId, e.id, year) : null;
      return {
        year,
        issued: !!a1,
        a1,
        pdfPath: a1 ? a1Path(year, e.entityId, e.id) : null,
        companyName: company,
      };
    });
  }, 200);
}

// ── Data change requests (U8) ─────────────────────────────────────────────

export type ChangeKind = "bank" | "address" | "marital" | "phone" | "personal";

export const CHANGE_KIND: Record<ChangeKind, DataChangeKind> = {
  bank: "Bank account",
  address: "Address",
  marital: "Marital status",
  phone: "Phone number",
  personal: "Personal data",
};

/** Stored as an Employee data change; HR sees "Profile photo change". */
const PHOTO_KIND: DataChangeKind = "Profile photo";

export function kindOf(r: Pick<DataChangeRequest, "kind">): ChangeKind | "photo" | "emergency" {
  if (r.kind === PHOTO_KIND) return "photo";
  if (r.kind === "Emergency contact") return "emergency";
  return (Object.entries(CHANGE_KIND).find(([, v]) => v === r.kind)?.[0] ?? "phone") as ChangeKind;
}

export interface UploadedFile {
  name: string;
  size: number;
  type: string;
  /** blob: URL of the picked file. */
  url: string;
}

function storeUpload(prefix: string, f: UploadedFile): string {
  const path = `/files/ess/${prefix}/${newId("up")}/${encodeURIComponent(f.name)}`;
  registerMockFile(path, {
    kind: "custom",
    build: () => fetch(f.url).then((r) => r.blob()),
  });
  return path;
}

/** Every data change I sent, newest first. */
export function myDataChanges(employeeId: string): Promise<DataChangeRequest[]> {
  return mockRequest(() =>
    dataChanges
      .filter((d) => d.employeeId === employeeId)
      .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt)),
  );
}

function submitDataChangeAction(input: {
  employeeId: string;
  kind: ChangeKind;
  changes: DataChange[];
  note: string;
  attachment: UploadedFile | null;
}): Promise<{ request: DataChangeRequest; reviewer: Employee }> {
  return mockRequest(() => {
    const e = me(input.employeeId);
    const kind = CHANGE_KIND[input.kind];
    if (!input.changes.length) fail("Nothing changed.");
    const fields = new Set(input.changes.map((c) => c.field));
    if (
      dataChanges.some(
        (d) =>
          d.employeeId === e.id &&
          d.status === "pending" &&
          d.changes.some((c) => fields.has(c.field) && c.field !== "ptkp"),
      )
    )
      fail("A change to this data is already waiting for HR.");
    const hr = hrFor(e);
    const r: DataChangeRequest = {
      id: newId("edc"),
      employeeId: e.id,
      kind,
      changes: input.changes,
      note: input.note.trim(),
      submittedAt: new Date().toISOString(),
      status: "pending",
      steps: [{ approverId: hr.id, status: "waiting" }],
      attachment: input.attachment ? storeUpload(e.id, input.attachment) : null,
    };
    dataChanges.push(r);
    return { request: r, reviewer: hr };
  }, 500);
}

/** A new profile photo, for HR to approve. The clock-in face photo is separate. */
function submitPhotoChangeAction(input: {
  employeeId: string;
  photo: UploadedFile;
  note: string;
}): Promise<{ request: DataChangeRequest; reviewer: Employee }> {
  return mockRequest(() => {
    const e = me(input.employeeId);
    if (
      dataChanges.some(
        (d) => d.employeeId === e.id && d.kind === PHOTO_KIND && d.status === "pending",
      )
    )
      fail("A new photo is already waiting for HR.");
    const hr = hrFor(e);
    const r: DataChangeRequest = {
      id: newId("edc"),
      employeeId: e.id,
      kind: PHOTO_KIND,
      changes: [
        { field: "photo", label: "Profile photo", from: "Current photo", to: input.photo.name },
      ],
      note: input.note.trim() || "New profile photo from the app.",
      submittedAt: new Date().toISOString(),
      status: "pending",
      steps: [{ approverId: hr.id, status: "waiting" }],
      attachment: storeUpload(e.id, input.photo),
    };
    photoUploads.set(r.id, input.photo.url);
    dataChanges.push(r);
    return { request: r, reviewer: hr };
  }, 600);
}

export function reviewerFor(employeeId: string): Employee {
  return hrFor(me(employeeId));
}

// ── Emergency contacts (U5, saved directly, as in Talenta) ───────────────

export interface EmergencyContact extends ExtraContact {
  primary: boolean;
}

function contactsOf(e: Employee): EmergencyContact[] {
  return [
    { id: "primary", primary: true, ...e.emergencyContact },
    ...extraContactsOf(e).map((c) => ({ ...c, primary: false })),
  ];
}

export function myEmergencyContacts(employeeId: string): Promise<EmergencyContact[]> {
  return mockRequest(() => contactsOf(me(employeeId)));
}

function saveEmergencyContactAction(
  employeeId: string,
  c: { id?: string; name: string; relation: string; phone: string },
): Promise<EmergencyContact[]> {
  return mockRequest(() => {
    const e = me(employeeId);
    const name = c.name.trim();
    const phone = c.phone.replace(/[^\d+]/g, "");
    if (!name) fail("Enter the contact's name.");
    if (!c.relation) fail("Choose the relationship.");
    if (phone.length < 9) fail("Enter a valid phone number.");
    if (c.id === "primary") {
      e.emergencyContact = { name, relation: c.relation, phone };
    } else {
      const list = extraContactsOf(e);
      const hit = c.id ? list.find((x) => x.id === c.id) : undefined;
      if (hit) Object.assign(hit, { name, relation: c.relation, phone });
      else list.push({ id: newId("ec"), name, relation: c.relation, phone });
      extraContacts.set(e.id, list);
    }
    return contactsOf(e);
  }, 300);
}

function removeEmergencyContactAction(employeeId: string, id: string): Promise<void> {
  return mockRequest(() => {
    if (id === "primary") fail("The main contact can be changed, not removed.");
    const list = extraContactsOf(me(employeeId));
    extraContacts.set(
      employeeId,
      list.filter((x) => x.id !== id),
    );
  });
}

// ── Documents (U13 / K5) ──────────────────────────────────────────────────

export interface MyDocuments {
  mine: EmployeeDocument[];
  payslips: { runId: string; month: string; pdfPath: string }[];
  company: CompanyFile[];
}

export function myDocuments(employeeId: string): Promise<MyDocuments> {
  return listEmployeeDocuments(employeeId).then((mine) =>
    mockRequest(() => {
      const e = me(employeeId);
      const kind = branchById(e.branchId)?.kind ?? "office";
      const payslips = runs
        .filter((r) => r.entityId === e.entityId && r.publishedAt)
        .filter((r) => ensureSnapshot(r).some((p) => p.employeeId === e.id))
        .sort((a, b) => b.month.localeCompare(a.month))
        .slice(0, 6)
        .map((r) => ({ runId: r.id, month: r.month, pdfPath: payslipPath(r, e.id) }));
      return {
        mine,
        payslips,
        company: companyFiles.filter((f) => !f.siteKinds.length || f.siteKinds.includes(kind)),
      };
    }),
  );
}

function uploadMyDocumentAction(
  employeeId: string,
  input: { name: string; category: EmployeeDocument["category"]; file: UploadedFile },
): Promise<EmployeeDocument> {
  return mockRequest(() => {
    const e = me(employeeId);
    if (!input.name.trim()) fail("Give the document a name.");
    if (input.file.size > 10 * 1024 * 1024) fail("Files can be up to 10 MB.");
    const id = newId("doc");
    const path = storeUpload(e.id, input.file);
    const d: EmployeeDocument = {
      id,
      employeeId: e.id,
      category: input.category,
      name: input.name.trim(),
      fileName: input.file.name,
      uploadedAt: new Date().toISOString(),
      uploadedById: e.id,
      size: sizeLabel(input.file.size),
      path,
      generated: false,
    };
    uploadedDocuments.push(d);
    return d;
  }, 400);
}

// ── Reprimands (U11, U12) ─────────────────────────────────────────────────

export interface MyReprimand {
  id: string;
  number: string;
  /** Seeded types have translations; HR-made types show their name. */
  type: string;
  reason: string;
  notes: string;
  effectiveDate: string;
  endDate: string;
  issuedAt: string;
  issuedById: string;
  status: "Active" | "Expired" | "Cancelled";
  cancelledReason: string | null;
  acknowledgedAt: string | null;
  letterPath: string;
  /** What the letter's type changes while it's active. */
  effects: ReprimandEffect[];
  /** Another violation while active: the next level's name, "end" after the last, or null. */
  next: string | null;
}

function toMine(r: (typeof reprimands)[number]): MyReprimand {
  return {
    id: r.id,
    number: r.number,
    type: r.type,
    reason: r.reason,
    notes: r.notes,
    effectiveDate: r.effectiveDate,
    endDate: r.endDate,
    issuedAt: r.issuedAt,
    issuedById: r.issuedById,
    status: reprimandStatus(r),
    cancelledReason: r.cancelledReason ?? null,
    acknowledgedAt: reprimandAcks.get(r.id) ?? seededAck(r.issuedAt),
    letterPath: `/docs/reprimand-letter/${r.id}`,
    ...effectsOf(r.type),
  };
}

function effectsOf(type: string): Pick<MyReprimand, "effects" | "next"> {
  const t = reprimandTypeByName(type);
  if (!t) return { effects: [], next: null };
  const next =
    t.level === null
      ? null
      : (reprimandTypes
          .filter((x) => x.level !== null && x.active && x.level > t.level!)
          .sort((a, b) => a.level! - b.level!)[0]?.name ?? "end");
  return { effects: [...t.effects], next };
}

export function myReprimands(employeeId: string): Promise<MyReprimand[]> {
  return mockRequest(() =>
    reprimands
      .filter((r) => r.employeeId === employeeId)
      .map(toMine)
      .sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate)),
  );
}

export function getMyReprimand(employeeId: string, id: string): Promise<MyReprimand> {
  return mockRequest(() => {
    const r = must(
      reprimands.find((x) => x.id === id && x.employeeId === employeeId),
      "Reprimand",
    );
    return toMine(r);
  });
}

function acknowledgeReprimandAction(employeeId: string, id: string): Promise<void> {
  return mockRequest(() => {
    must(
      reprimands.find((x) => x.id === id && x.employeeId === employeeId),
      "Reprimand",
    );
    reprimandAcks.set(id, new Date().toISOString());
  }, 300);
}

// ── Calendar (K1) ─────────────────────────────────────────────────────────

export interface LeaveMark {
  requestId: string;
  employeeId: string;
  policyId: string;
  startDate: string;
  endDate: string;
  status: "pending" | "approved";
}

export interface CalendarMonth {
  month: string;
  holidays: CalendarEvent[];
  events: CalendarEvent[];
  myLeave: LeaveMark[];
  teamLeave: LeaveMark[];
  birthdays: { employeeId: string; date: string }[];
  teamIds: string[];
}

/** Team for the calendar: my manager's other reports, plus my own reports. */
export function teamOf(e: Employee): Employee[] {
  return employees.filter(
    (x) =>
      x.active &&
      x.id !== e.id &&
      ((e.managerId && x.managerId === e.managerId) || x.managerId === e.id),
  );
}

export function myCalendar(employeeId: string, month: string): Promise<CalendarMonth> {
  return mockRequest(() => {
    const e = me(employeeId);
    const from = `${month}-01`;
    const to = monthEnd(month);
    const here = (ev: CalendarEvent) => !ev.branchIds || ev.branchIds.includes(e.branchId);
    const evs = eventsBetween(from, to).filter(here);
    const team = teamOf(e);
    const teamIds = new Set(team.map((x) => x.id));
    const mark = (r: (typeof leaveRequests)[number]): LeaveMark => ({
      requestId: r.id,
      employeeId: r.employeeId,
      policyId: r.policyId,
      startDate: r.startDate,
      endDate: r.endDate,
      status: r.status as "pending" | "approved",
    });
    const overlapping = leaveRequests.filter(
      (r) =>
        (r.status === "approved" || r.status === "pending") &&
        r.endDate >= from &&
        r.startDate <= to,
    );
    const mm = month.slice(5, 7);
    const circle = [...team, ...(employeeById(e.managerId) ? [employeeById(e.managerId)!] : [])];
    const birthdays = circle
      .filter((x) => x.birthDate.slice(5, 7) === mm)
      .map((x) => ({ employeeId: x.id, date: `${month}-${x.birthDate.slice(8, 10)}` }));
    return {
      month,
      holidays: evs.filter((x) => x.kind !== "event"),
      events: evs.filter((x) => x.kind === "event"),
      myLeave: overlapping.filter((r) => r.employeeId === e.id).map(mark),
      teamLeave: overlapping
        .filter((r) => teamIds.has(r.employeeId) && r.status === "approved")
        .map(mark),
      birthdays,
      teamIds: [...teamIds],
    };
  });
}

// ── Org chart (K4) and directory (K3) ─────────────────────────────────────

export interface OrgView {
  focus: Employee;
  /** Bottom-up: the direct manager first. */
  chain: Employee[];
  peers: Employee[];
  reports: Employee[];
  reportCounts: Record<string, number>;
}

const reportsOf = (id: string) =>
  employees
    .filter((x) => x.active && x.managerId === id)
    .sort((a, b) => a.fullName.localeCompare(b.fullName));

export function orgView(employeeId: string): Promise<OrgView> {
  return mockRequest(() => {
    const focus = me(employeeId);
    const chain: Employee[] = [];
    let cur = employeeById(focus.managerId);
    const seen = new Set([focus.id]);
    while (cur && !seen.has(cur.id) && chain.length < 8) {
      chain.push(cur);
      seen.add(cur.id);
      cur = employeeById(cur.managerId);
    }
    const peers = focus.managerId
      ? reportsOf(focus.managerId).filter((x) => x.id !== focus.id)
      : [];
    const reports = reportsOf(focus.id);
    const reportCounts: Record<string, number> = {};
    for (const p of [focus, ...chain, ...peers, ...reports])
      reportCounts[p.id] = reportsOf(p.id).length;
    return { focus, chain, peers, reports, reportCounts };
  });
}

export function directoryPeople(): Promise<Employee[]> {
  return mockRequest(() =>
    employees.filter((e) => e.active).sort((a, b) => a.fullName.localeCompare(b.fullName)),
  );
}

/** Who is on approved leave today, for "Libur hari ini" on Rekan kerja. */
export function offToday(): Promise<Employee[]> {
  return mockRequest(() => {
    const d = day(0);
    const ids = new Set(
      leaveRequests
        .filter((r) => r.status === "approved" && r.startDate <= d && r.endDate >= d)
        .map((r) => r.employeeId),
    );
    return employees
      .filter((e) => e.active && ids.has(e.id))
      .sort((a, b) => a.fullName.localeCompare(b.fullName));
  });
}

export function colleague(employeeId: string) {
  return mockRequest(() => {
    const e = me(employeeId);
    return {
      employee: e,
      manager: employeeById(e.managerId) ?? null,
      reports: reportsOf(e.id),
    };
  });
}

/** Work email only: personal emails are never shown to colleagues. */
export function workEmailOf(e: Pick<Employee, "email" | "firstName" | "lastName">): string {
  if (e.email.endsWith("@sbpgroup.id")) return e.email;
  const base = [e.firstName, e.lastName]
    .filter(Boolean)
    .join(".")
    .toLowerCase()
    .replace(/[^a-z.]/g, "");
  return `${base}@sbpgroup.id`;
}

// ── Profile helpers ───────────────────────────────────────────────────────

export function approvalLineOf(employeeId: string): Employee[] {
  return approvalChain(employeeId)
    .map((id) => employeeById(id))
    .filter((x): x is Employee => !!x);
}

export function tenureOf(e: Pick<Employee, "joinDate">): { years: number; months: number } {
  const j = parseYmd(e.joinDate);
  const t = today();
  let m = (t.getFullYear() - j.getFullYear()) * 12 + (t.getMonth() - j.getMonth());
  if (t.getDate() < j.getDate()) m -= 1;
  m = Math.max(0, m);
  return { years: Math.floor(m / 12), months: m % 12 };
}

/** Recent joiner: has an HR onboarding plan that isn't finished, or joined in the last 60 days. */
export function isNewJoiner(e: Employee): boolean {
  const plan = onboardings.find((o) => o.employeeId === e.id);
  if (plan) return plan.status !== "Completed";
  return (today().getTime() - parseYmd(e.joinDate).getTime()) / 86_400_000 <= 60;
}

// ── Onboarding (J1–J3) ────────────────────────────────────────────────────

export interface MyOnboarding {
  plan: Pick<Onboarding, "id" | "status" | "startedAt"> | null;
  /** Things I do in the app. */
  myTasks: JoinerTask[];
  /** HR tasks assigned to me (e.g. signing the contract). */
  assigned: Onboarding["tasks"];
  /** HR, GA and manager tasks, read-only. */
  company: Onboarding["tasks"];
  site: {
    name: string;
    address: string;
    city: string;
    lat?: number;
    lng?: number;
    /** Attendance radius around the site pin, in metres. */
    radius: number;
  };
  teammates: Employee[];
  manager: Employee | null;
  form: OnboardingForm | null;
  joinDate: string;
}

export function myOnboarding(employeeId: string): Promise<MyOnboarding> {
  return mockRequest(() => {
    const e = me(employeeId);
    const plan = onboardings.find((o) => o.employeeId === e.id) ?? null;
    const b = branchById(e.branchId);
    const tasks = plan?.tasks ?? [];
    return {
      plan: plan ? { id: plan.id, status: plan.status, startedAt: plan.startedAt } : null,
      myTasks: joinerTasksOf(e),
      assigned: tasks.filter((t) => t.assigneeId === e.id),
      company: tasks.filter((t) => t.assigneeId !== e.id),
      site: {
        name: b?.name ?? "",
        address: b?.address ?? "",
        city: b?.city ?? "",
        lat: b?.lat,
        lng: b?.lng,
        radius: checksFor(e.branchId).radius,
      },
      teammates: teamOf(e).slice(0, 12),
      manager: employeeById(e.managerId) ?? null,
      form: onboardingForms.get(e.id) ?? null,
      joinDate: e.joinDate,
    };
  });
}

const DOC_FOR: Partial<
  Record<JoinerTaskKind, { cat: EmployeeDocument["category"]; name: string }>
> = {
  ktp: { cat: "Identity", name: "KTP" },
  kk: { cat: "Identity", name: "Family card (KK)" },
  npwp: { cat: "Tax", name: "NPWP card" },
  bank: { cat: "Other", name: "Bank book (payroll account)" },
};

/**
 * Completes one of my onboarding tasks. Document tasks file the upload to
 * my documents, so HR sees it on the employee profile.
 */
function completeJoinerTaskAction(
  employeeId: string,
  kind: JoinerTaskKind,
  files: UploadedFile[] = [],
): Promise<JoinerTask> {
  return mockRequest(() => {
    const e = me(employeeId);
    const t = must(
      joinerTasksOf(e).find((x) => x.kind === kind),
      "Task",
    );
    const doc = DOC_FOR[kind];
    if (doc && !files.length && !t.files.length) fail("Upload a photo or scan first.");
    for (const f of files) {
      const path = storeUpload(e.id, f);
      t.files.push({ name: f.name, size: f.size, path });
      if (doc)
        uploadedDocuments.push({
          id: newId("doc"),
          employeeId: e.id,
          category: doc.cat,
          name: doc.name,
          fileName: f.name,
          uploadedAt: new Date().toISOString(),
          uploadedById: e.id,
          size: sizeLabel(f.size),
          path,
          generated: false,
        });
    }
    t.done = true;
    t.doneAt = new Date().toISOString();
    return t;
  }, 450);
}

export function reopenJoinerTask(employeeId: string, kind: JoinerTaskKind): Promise<void> {
  return mockRequest(() => {
    const t = must(
      joinerTasksOf(me(employeeId)).find((x) => x.kind === kind),
      "Task",
    );
    t.done = false;
    t.doneAt = null;
  });
}

function submitOnboardingFormAction(
  employeeId: string,
  input: Omit<OnboardingForm, "submittedAt"> & {
    emergency: { name: string; relation: string; phone: string };
  },
): Promise<void> {
  return mockRequest(() => {
    const e = me(employeeId);
    const phone = input.emergency.phone.replace(/[^\d+]/g, "");
    if (!input.emergency.name.trim() || phone.length < 9) fail("Complete the emergency contact.");
    if (!input.shirtSize) fail("Choose a uniform size.");
    e.emergencyContact = {
      name: input.emergency.name.trim(),
      relation: input.emergency.relation,
      phone,
    };
    if (input.bpjsKesehatan.trim()) e.bpjsKesehatan = input.bpjsKesehatan.trim();
    onboardingForms.set(e.id, {
      shirtSize: input.shirtSize,
      shoeSize: input.shoeSize,
      bpjsKesehatan: input.bpjsKesehatan.trim(),
      faskes: input.faskes.trim(),
      submittedAt: new Date().toISOString(),
    });
    const t = joinerTasksOf(e).find((x) => x.kind === "form");
    if (t) {
      t.done = true;
      t.doneAt = new Date().toISOString();
    }
  }, 500);
}

// ── Settings ─────────────────────────────────────────────────────────────

/** Change password: 8+ characters with upper case, lower case and a digit. */
export function changePassword(current: string, next: string): Promise<void> {
  return mockRequest(() => {
    if (current.length < 6) fail("wrong-current");
    if (next.length < 8 || !/[A-Z]/.test(next) || !/[a-z]/.test(next) || !/\d/.test(next))
      fail("weak");
    if (next === current) fail("same");
  }, 500);
}

// Shared with the other open tabs (see src/lib/sync.ts).
export const submitDataChange = synced("submitDataChange", submitDataChangeAction);
export const submitPhotoChange = synced("submitPhotoChange", submitPhotoChangeAction);
export const saveEmergencyContact = synced("saveEmergencyContact", saveEmergencyContactAction);
export const removeEmergencyContact = synced(
  "removeEmergencyContact",
  removeEmergencyContactAction,
);
export const uploadMyDocument = synced("uploadMyDocument", uploadMyDocumentAction);
export const acknowledgeReprimand = synced("acknowledgeReprimand", acknowledgeReprimandAction);
export const completeJoinerTask = synced("completeJoinerTask", completeJoinerTaskAction);
export const submitOnboardingForm = synced("submitOnboardingForm", submitOnboardingFormAction);
