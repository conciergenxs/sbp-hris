/**
 * Offboarding detail data and actions that Talenta's offboarding page has on
 * top of the resignation itself: company assets to return, loans and cash
 * advances still open, the exit interview form, removing tasks, and starting
 * or completing several offboardings at once.
 */
import { fail, mockRequest, must } from "@/mocks/runtime";
import { employeeById, type Employee } from "@/mocks/data/employees";
import { essStatus, hashId, rankOf, resignations, type Resignation } from "@/mocks/employees/store";
import { cashAdvances, loans, loanSummary } from "@/mocks/finance/store";
import { loanPolicies } from "@/mocks/finance/policies";
import { forms, submissions, type Submission } from "@/mocks/productivity";
import { createRng } from "@/mocks/rng";

export const EXIT_FORM_ID = "frm-exit";

// ── Assets ────────────────────────────────────────────────────────────────

export interface CompanyAsset {
  name: string;
  code: string;
  status: "With employee" | "Returned";
}

/** What the employee was issued, from their job; returned once the asset task is done. */
export function assetsFor(e: Employee, r: Resignation | null): CompanyAsset[] {
  const rng = createRng(hashId(e.id) + 7);
  const desk = rankOf(e) <= 7;
  const n = () => String(rng.int(1000, 9999));
  const issued = desk
    ? [
        {
          name: `Laptop ${rng.pick(["Lenovo ThinkPad E14", "HP ProBook 440", "ASUS ExpertBook B1"])}`,
          code: `LPT-${n()}`,
        },
        { name: "Employee ID card", code: e.employeeId },
        { name: "Building access card", code: `ACC-${n()}` },
      ]
    : [
        { name: "Uniform, 2 sets", code: `UNF-${n()}` },
        { name: "Safety shoes", code: `PPE-${n()}` },
        { name: "Employee ID card", code: e.employeeId },
        ...(rng.next() < 0.4 ? [{ name: "Locker key", code: `LCK-${rng.int(10, 240)}` }] : []),
      ];
  const returned =
    !!r?.offboarding &&
    r.offboarding.tasks.some((t) => t.category === "Assets" && t.status === "Done");
  return issued.map((a) => ({ ...a, status: returned ? "Returned" : "With employee" }));
}

// ── Loans and cash advances ───────────────────────────────────────────────

export interface OpenFinance {
  loans: { code: string; policy: string; remaining: number; monthly: number }[];
  cashAdvances: { code: string; purpose: string; amount: number; overdue: boolean }[];
  total: number;
}

export function openFinanceFor(employeeId: string): OpenFinance {
  const ls = loans
    .filter((l) => l.employeeId === employeeId && l.status === "Active")
    .map((l) => ({ l, s: loanSummary(l) }))
    .filter((x) => x.s.remaining > 0)
    .map(({ l, s }) => ({
      code: l.code,
      policy: loanPolicies.find((p) => p.id === l.policyId)?.name ?? "Company loan",
      remaining: s.remaining,
      monthly: s.monthlyInstallment,
    }));
  const cas = cashAdvances
    .filter((c) => c.employeeId === employeeId && c.status === "Disbursed")
    .map((c) => ({
      code: c.code,
      purpose: c.purpose,
      amount: c.amount,
      overdue: c.dueDate < new Date().toISOString().slice(0, 10),
    }));
  return {
    loans: ls,
    cashAdvances: cas,
    total: ls.reduce((s, x) => s + x.remaining, 0) + cas.reduce((s, x) => s + x.amount, 0),
  };
}

// ── Exit interview ────────────────────────────────────────────────────────

export function exitInterviewFor(employeeId: string) {
  const form = forms.find((f) => f.id === EXIT_FORM_ID);
  const sub = submissions.find((s) => s.formId === EXIT_FORM_ID && s.employeeId === employeeId);
  return form ? { form, submission: sub ?? null } : null;
}

// Anyone whose exit interview task is ticked has answered the form, so the
// detail and the Forms results agree.
(function seedExitAnswers() {
  const form = forms.find((f) => f.id === EXIT_FORM_ID);
  if (!form) return;
  for (const r of resignations) {
    const task = r.offboarding?.tasks.find((t) => t.category === "Interview");
    if (!task || task.status !== "Done") continue;
    if (submissions.some((s) => s.formId === EXIT_FORM_ID && s.employeeId === r.employeeId))
      continue;
    const rng = createRng(hashId(r.id) + 31);
    const reason =
      r.reasonKey === "pkwt-end"
        ? "Other"
        : rng.pick([
            "Better pay elsewhere",
            "Career growth",
            "Relocation",
            "Work schedule",
            "Personal or family",
          ]);
    const rating = rng.int(3, 5);
    const sub: Submission = {
      id: `sub-exit-${r.id}`,
      formId: EXIT_FORM_ID,
      employeeId: r.employeeId,
      submittedAt: task.doneAt ?? new Date().toISOString(),
      status: "Approved",
      answers: {
        q1: reason,
        q2: rating,
        q3: rating >= 4 ? rng.pick(["Yes", "Maybe"]) : rng.pick(["Maybe", "No"]),
        ...(rng.next() < 0.6
          ? {
              q4: rng.pick([
                "Thank you for the support from my team leader.",
                "The night shift rotation was hard to keep up with.",
                "I hope the canteen and locker area get renovated.",
                "Clearer career steps for operators would help people stay.",
                "Overtime planning could be shared earlier in the week.",
              ]),
            }
          : {}),
      },
    };
    submissions.push(sub);
  }
})();

export function sendExitInterview(employeeId: string): Promise<string> {
  return mockRequest(() => {
    const e = must(employeeById(employeeId), "Employee");
    return e.email;
  });
}

// ── Actions ───────────────────────────────────────────────────────────────

const find = (id: string) =>
  must(
    resignations.find((x) => x.id === id),
    "Resignation",
  );

export function removeOffboardingTask(resignationId: string, taskId: string): Promise<void> {
  return mockRequest(() => {
    const o = find(resignationId).offboarding;
    if (!o) fail("Offboarding isn't set up.");
    if (o.status === "Completed" || o.status === "Cancelled") fail("This offboarding is closed.");
    o.tasks = o.tasks.filter((t) => t.id !== taskId);
  });
}

/**
 * Talenta's Complete offboarding: final, and every open task is marked done.
 * The ESS account is closed.
 */
export function finishOffboarding(resignationId: string): Promise<number> {
  return mockRequest(() => {
    const r = find(resignationId);
    const o = r.offboarding;
    if (!o || o.status !== "In progress") fail("Only offboarding in progress can be completed.");
    const now = new Date().toISOString();
    let closed = 0;
    for (const t of o.tasks)
      if (t.status !== "Done") {
        t.status = "Done";
        t.doneAt = now;
        closed += 1;
      }
    o.status = "Completed";
    o.completedAt = now;
    essStatus.set(r.employeeId, "Not invited");
    return closed;
  });
}

export function startOffboardings(ids: string[]): Promise<number> {
  return mockRequest(() => {
    let n = 0;
    for (const id of ids) {
      const o = find(id).offboarding;
      if (o?.status !== "Ready to offboard") continue;
      o.status = "In progress";
      o.startedAt = new Date().toISOString();
      n += 1;
    }
    if (!n) fail("None of these are ready to offboard.");
    return n;
  });
}

export function finishOffboardings(ids: string[]): Promise<number> {
  return mockRequest(() => {
    const now = new Date().toISOString();
    let n = 0;
    for (const id of ids) {
      const r = find(id);
      const o = r.offboarding;
      if (o?.status !== "In progress") continue;
      o.tasks.forEach((t) => {
        if (t.status !== "Done") {
          t.status = "Done";
          t.doneAt = now;
        }
      });
      o.status = "Completed";
      o.completedAt = now;
      essStatus.set(r.employeeId, "Not invited");
      n += 1;
    }
    if (!n) fail("None of these are in progress.");
    return n;
  });
}
