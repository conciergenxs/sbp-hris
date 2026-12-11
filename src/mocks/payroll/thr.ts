/**
 * THR (Tunjangan Hari Raya) runs for Idul Fitri, one per company per
 * holiday. Amounts follow Permenaker 6/2016 (see statutory.ts): 1× monthly
 * wage after 12 months of service, prorated from 1 month. THR is paid
 * separately, before the holiday, and taxed together with that month's
 * salary (the "tax with salary" method).
 */
import { addDays, parseYmd, today, ymd } from "@/mocks/dates";
import { entities, entityById } from "@/mocks/data/company";
import { employees, people, type Employee } from "@/mocks/data/employees";
import type { InboxStep } from "@/mocks/inbox";
import { fail } from "@/mocks/runtime";
import { IDUL_FITRI, THR } from "@/mocks/payroll/statutory";
import { POSITION_ALLOWANCE } from "@/mocks/payroll/config";
import { salaryAt } from "@/mocks/payroll/salary";
import type { RunStatus } from "@/mocks/payroll/period";

export interface ThrLine {
  employeeId: string;
  joinDate: string;
  serviceMonths: number;
  wage: number;
  basic: number;
  positionAllowance: number;
  /** 1 for 12+ months, months/12 below that, 0 under 1 month. */
  factor: number;
  amount: number;
  note: string;
}

export interface ThrRun {
  id: string;
  entityId: string;
  hijriYear: number;
  holiday: string;
  name: string;
  paymentDate: string;
  status: RunStatus;
  lines: ThrLine[] | null;
  calculatedAt: string | null;
  approval: { submittedAt: string; submittedBy: string; steps: InboxStep[] } | null;
  paidAt: string | null;
  bankFileGeneratedAt: string | null;
  history: { at: string; by: string; action: string; note?: string }[];
}

/** Whole months of service on a date. */
export function serviceMonths(joinDate: string, on: string): number {
  const a = parseYmd(joinDate);
  const b = parseYmd(on);
  let m = (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth());
  if (b.getDate() < a.getDate()) m -= 1;
  return Math.max(0, m);
}

/** THR is for workers on PKWT or PKWTT; apprentices (peserta magang) don't get it. */
export function thrEligible(e: Employee, holiday: string): boolean {
  if (e.status === "Apprentice") return false;
  return e.joinDate <= holiday && (!e.resignDate || e.resignDate >= holiday);
}

export function computeThrLine(e: Employee, holiday: string): ThrLine {
  const months = serviceMonths(e.joinDate, holiday);
  const basic = salaryAt(e.id, holiday.slice(0, 7));
  const pos = POSITION_ALLOWANCE[e.levelId] ?? 0;
  const wage = basic + pos;
  let factor = 0;
  let note = "Less than 1 month of service";
  if (months >= THR.fullAfterMonths) {
    factor = 1;
    note = "12 months or more: 1 × monthly wage";
  } else if (months >= THR.minMonths) {
    factor = months / 12;
    note = `${months} of 12 months, prorated`;
  }
  return {
    employeeId: e.id,
    joinDate: e.joinDate,
    serviceMonths: months,
    wage,
    basic,
    positionAllowance: pos,
    factor,
    amount: Math.floor(wage * factor),
    note,
  };
}

export function computeThrLines(run: Pick<ThrRun, "entityId" | "holiday">): ThrLine[] {
  return employees
    .filter((e) => e.entityId === run.entityId && thrEligible(e, run.holiday))
    .map((e) => computeThrLine(e, run.holiday))
    .sort((a, b) => a.employeeId.localeCompare(b.employeeId));
}

function seed(): ThrRun[] {
  const t = ymd(today());
  const firstYear = today().getFullYear() - 1;
  const past = IDUL_FITRI.filter((h) => Number(h.date.slice(0, 4)) >= firstYear && h.date <= t);
  const next = IDUL_FITRI.find((h) => h.date > t);
  const list = next ? [...past, next] : past;
  const out: ThrRun[] = [];
  for (const h of list) {
    const upcoming = h.date > t;
    const paymentDate = ymd(addDays(parseYmd(h.date), -(THR.payDaysBefore + 3)));
    entities.forEach((ent, i) => {
      const id = `thr-${h.hijriYear}-${ent.code.toLowerCase()}`;
      const status: RunStatus = upcoming ? (i < 2 ? "Calculated" : "Draft") : "Paid";
      const run: ThrRun = {
        id,
        entityId: ent.id,
        hijriYear: h.hijriYear,
        holiday: h.date,
        name: `THR Idul Fitri ${h.hijriYear} H`,
        paymentDate,
        status,
        lines: null,
        calculatedAt: null,
        approval: null,
        paidAt: null,
        bankFileGeneratedAt: null,
        history: [],
      };
      if (status !== "Draft") {
        run.lines = computeThrLines(run);
        run.calculatedAt = upcoming
          ? new Date(Date.now() - (i + 1) * 3_600_000 * 20).toISOString()
          : `${ymd(addDays(parseYmd(paymentDate), -12))}T02:30:00.000Z`;
        if (upcoming)
          run.history = [{ at: run.calculatedAt, by: people.payroll().id, action: "Calculated" }];
      }
      if (status === "Paid") {
        const d = (n: number, hh: string) =>
          `${ymd(addDays(parseYmd(paymentDate), n))}T${hh}:00:00.000Z`;
        const approvers = [people.payroll().id, people.hcManager().id, people.financeManager().id];
        run.approval = {
          submittedAt: d(-10, "03"),
          submittedBy: people.payroll().id,
          steps: approvers.map((approverId, k) => ({
            approverId,
            status: "approved" as const,
            actedAt: d(-9 + k, "04"),
          })),
        };
        run.paidAt = d(0, "02");
        run.bankFileGeneratedAt = d(-1, "08");
        run.history = [
          { at: run.calculatedAt!, by: people.payroll().id, action: "Calculated" },
          {
            at: run.approval.submittedAt,
            by: people.payroll().id,
            action: "Submitted for approval",
          },
          ...run.approval.steps.map((s) => ({
            at: s.actedAt!,
            by: s.approverId,
            action: "Approved",
          })),
          {
            at: run.bankFileGeneratedAt,
            by: people.payroll().id,
            action: "Bank transfer file generated",
          },
          { at: run.paidAt, by: people.payroll().id, action: "Marked as paid" },
        ];
      }
      out.push(run);
    });
  }
  return out;
}

export const thrRuns: ThrRun[] = seed();

export function thrRunById(id: string) {
  return thrRuns.find((r) => r.id === id);
}

/** THR paid to an employee in a payroll month (taxed with that month's salary). */
export function thrTaxedIn(employeeId: string, entityId: string, month: string): number {
  let sum = 0;
  for (const run of thrRuns) {
    if (run.entityId !== entityId || run.paymentDate.slice(0, 7) !== month || !run.lines) continue;
    if (run.status === "Draft" || run.status === "Rejected") continue;
    const line = run.lines.find((l) => l.employeeId === employeeId);
    if (line) sum += line.amount;
  }
  return sum;
}

export function thrTotals(run: ThrRun) {
  const lines = run.lines ?? [];
  const paid = lines.filter((l) => l.amount > 0);
  return {
    headcount: paid.length,
    eligible: lines.length,
    full: lines.filter((l) => l.factor === 1).length,
    prorated: lines.filter((l) => l.factor > 0 && l.factor < 1).length,
    total: lines.reduce((s, l) => s + l.amount, 0),
  };
}

export function daysUntil(date: string): number {
  return Math.round((parseYmd(date).getTime() - today().getTime()) / 86_400_000);
}

export { entityById };

// ── Actions ─────────────────────────────────────────────────────────────

function log(run: ThrRun, by: string, action: string, note?: string) {
  run.history.push({ at: new Date().toISOString(), by, action, note });
}

export function calculateThr(run: ThrRun, by: string) {
  if (!["Draft", "Calculated", "Rejected"].includes(run.status))
    fail("This THR run can't be recalculated after it has been submitted.");
  run.lines = computeThrLines(run);
  run.calculatedAt = new Date().toISOString();
  run.status = "Calculated";
  log(run, by, run.history.some((h) => h.action === "Calculated") ? "Recalculated" : "Calculated");
}

export function setThrAmount(run: ThrRun, employeeId: string, amount: number, by: string) {
  if (run.status !== "Calculated") fail("Amounts can only be changed while the run is calculated.");
  const l = run.lines?.find((x) => x.employeeId === employeeId);
  if (!l) fail("This employee isn't in this THR run.");
  if (amount < 0) fail("Amount can't be negative.");
  const before = l.amount;
  l.amount = Math.round(amount);
  l.note = `Adjusted from Rp ${new Intl.NumberFormat("id-ID").format(before)}`;
  log(run, by, "THR amount adjusted", `${employeeId}: ${before} to ${l.amount}`);
}

export function submitThr(run: ThrRun, by: string) {
  if (run.status !== "Calculated") fail("Calculate the THR run before submitting it.");
  run.status = "Waiting approval";
  run.approval = {
    submittedAt: new Date().toISOString(),
    submittedBy: by,
    steps: [people.payroll().id, people.hcManager().id, people.financeManager().id].map(
      (approverId) => ({ approverId, status: "waiting" as const }),
    ),
  };
  log(run, by, "Submitted for approval");
}

export function decideThr(
  run: ThrRun,
  approverId: string,
  decision: "approved" | "rejected",
  note?: string,
) {
  if (run.status !== "Waiting approval" || !run.approval)
    fail("This THR run isn't waiting for approval.");
  const steps = run.approval.steps;
  const idx = steps.findIndex((s) => s.status === "waiting");
  if (idx === -1) fail("This THR run isn't waiting for approval.");
  steps[idx] = { ...steps[idx]!, status: decision, actedAt: new Date().toISOString(), note };
  log(run, approverId, decision === "approved" ? "Approved" : "Rejected", note);
  if (decision === "rejected") run.status = "Rejected";
  else if (steps.every((s) => s.status === "approved")) run.status = "Approved";
}

export function markThrBankFile(run: ThrRun, by: string) {
  if (run.status !== "Approved" && run.status !== "Paid")
    fail("The THR run must be approved before generating the bank file.");
  run.bankFileGeneratedAt = new Date().toISOString();
  log(run, by, "Bank transfer file generated");
}

export function markThrPaid(run: ThrRun, by: string) {
  if (run.status !== "Approved") fail("Only an approved THR run can be marked as paid.");
  if (!run.bankFileGeneratedAt)
    fail("Generate the bank transfer file before marking the run as paid.");
  run.status = "Paid";
  run.paidAt = new Date().toISOString();
  log(run, by, "Marked as paid");
}
