/**
 * THR (Tunjangan Hari Raya) runs, one per company per religious holiday:
 * each run pays only the employees whose religion celebrates it (Idul Fitri,
 * Natal, Nyepi, Waisak, Imlek; see THR_HOLIDAYS). Amounts follow Permenaker 6/2016 (see statutory.ts): 1× monthly
 * wage after 12 months of service, prorated from 1 month. THR is paid
 * separately, before the holiday, and taxed together with that month's
 * salary (the "tax with salary" method).
 */
import { addDays, parseYmd, today, ymd } from "@/mocks/dates";
import { entities, entityById } from "@/mocks/data/company";
import { employees, people, type Employee } from "@/mocks/data/employees";
import type { InboxStep } from "@/mocks/inbox";
import { fail } from "@/mocks/runtime";
import { THR, THR_HOLIDAYS, thrHoliday, type ThrKind } from "@/mocks/payroll/statutory";
import { POSITION_ALLOWANCE } from "@/mocks/payroll/config";
import { salaryAt } from "@/mocks/payroll/salary";
import type { RunStatus } from "@/mocks/payroll/period";
import { canDecideStep } from "@/mocks/payroll/approval";
// Runtime-only use (submitThr), so the store ↔ thr import cycle is safe.
import { APPROVERS } from "@/mocks/payroll/store";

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
  kind: ThrKind;
  /** The holiday's own year: "1447 H", "2026", Saka "1948", and so on. */
  yearLabel: string;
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

export function computeThrLines(run: Pick<ThrRun, "entityId" | "holiday" | "kind">): ThrLine[] {
  const religions = thrHoliday(run.kind).religions;
  return employees
    .filter(
      (e) =>
        e.entityId === run.entityId &&
        religions.includes(e.religion) &&
        thrEligible(e, run.holiday),
    )
    .map((e) => computeThrLine(e, run.holiday))
    .sort((a, b) => a.employeeId.localeCompare(b.employeeId));
}

/** Demo stages for the THR that's due now (Natal 2026), by company order. */
const NOW_STAGES: RunStatus[] = ["Waiting approval", "Approved", "Paid", "Draft"];

/** Fill a run's approval and history up to a stage, timed back from `end`. */
function advance(run: ThrRun, status: RunStatus, end: Date) {
  const at = (hoursBefore: number) =>
    new Date(end.getTime() - hoursBefore * 3_600_000).toISOString();
  const payroll = people.payroll().id;
  run.status = status;
  if (status === "Draft") return;
  run.lines = computeThrLines(run);
  run.calculatedAt = at(240);
  run.history = [{ at: run.calculatedAt, by: payroll, action: "Calculated" }];
  if (status === "Calculated") return;
  const approvers = [people.payroll().id, people.hcManager().id, people.financeManager().id];
  const decided = status === "Waiting approval" ? 1 : approvers.length;
  run.approval = {
    submittedAt: at(200),
    submittedBy: payroll,
    steps: approvers.map((approverId, k) =>
      k < decided
        ? { approverId, status: "approved" as const, actedAt: at(180 - k * 24) }
        : { approverId, status: "waiting" as const },
    ),
  };
  run.history.push({ at: run.approval.submittedAt, by: payroll, action: "Submitted for approval" });
  for (const st of run.approval.steps)
    if (st.actedAt) run.history.push({ at: st.actedAt, by: st.approverId, action: "Approved" });
  if (status !== "Paid") return;
  run.bankFileGeneratedAt = at(20);
  run.paidAt = at(2);
  run.history.push(
    { at: run.bankFileGeneratedAt, by: payroll, action: "Bank transfer file generated" },
    { at: run.paidAt, by: payroll, action: "Marked as paid" },
  );
}

function seed(): ThrRun[] {
  const t = ymd(today());
  const firstYear = today().getFullYear() - 1;
  const out: ThrRun[] = [];
  for (const h of THR_HOLIDAYS) {
    const past = h.dates.filter((d) => Number(d.date.slice(0, 4)) >= firstYear && d.date <= t);
    const next = h.dates.find((d) => d.date > t);
    for (const d of next ? [...past, next] : past) {
      const upcoming = d.date > t;
      const paymentDate = ymd(addDays(parseYmd(d.date), -(THR.payDaysBefore + 3)));
      // Due within two weeks: the demo shows it part-way through.
      const dueNow = upcoming && daysUntil(paymentDate) <= 14;
      entities.forEach((ent, i) => {
        const run: ThrRun = {
          id: `thr-${h.kind}-${d.year.replace(/\D/g, "")}-${ent.code.toLowerCase()}`,
          entityId: ent.id,
          kind: h.kind,
          yearLabel: d.year,
          holiday: d.date,
          name: `THR ${h.label} ${d.year}`,
          paymentDate,
          status: "Draft",
          lines: null,
          calculatedAt: null,
          approval: null,
          paidAt: null,
          bankFileGeneratedAt: null,
          history: [],
        };
        // A company with no one of this religion has no THR run for it.
        if (!computeThrLines(run).some((l) => l.amount > 0)) return;
        if (!upcoming) advance(run, "Paid", new Date(`${paymentDate}T09:00:00`));
        else if (dueNow) advance(run, NOW_STAGES[i % NOW_STAGES.length]!, new Date());
        else if (h.kind === "idul-fitri" && i < 2) advance(run, "Calculated", new Date());
        out.push(run);
      });
    }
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
    // Same chain as salary runs: the "Payroll" rule in Settings › Approval Rules.
    steps: APPROVERS(run.entityId).map((approverId) => ({
      approverId,
      status: "waiting" as const,
    })),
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
  if (!canDecideStep(steps, approverId))
    fail("Only Super Admin or the approver whose turn it is can decide this run.");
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
  log(run, by, "Marked as paid, slips published");
}
