/**
 * Finance store: reimbursement claims, cash advances and employee loans.
 * Approved reimbursements, loan installments and cash advance settlements
 * flow into the payroll month they're scheduled for (see `financeInputsFor`).
 */
import { createRng } from "@/mocks/rng";
import { addDays, at, day, monthDiff, monthKey, parseYmd, today, ymd } from "@/mocks/dates";
import {
  activeEmployees,
  employeeById,
  employees,
  people,
  type Employee,
} from "@/mocks/data/employees";
import { levelById } from "@/mocks/data/company";
import { docPath } from "@/mocks/files";
import type { InboxStep } from "@/mocks/inbox";
import { bumpInputs, openPayrollMonth, runStatusFor } from "@/mocks/payroll/period";
import {
  CASH_ADVANCE_CATEGORIES,
  SETTLEMENT_DUE_DAYS,
  loanPolicies,
  loanPolicyById,
  policyLimit,
  reimbursementPolicies,
  reimbursementPolicyById,
  type CashAdvanceCategory,
  type ReimbursementPolicy,
} from "@/mocks/finance/policies";

const rng = createRng(77120626);

export function addMonths(key: string, n: number): string {
  const [y, m] = key.split("-").map(Number);
  const d = new Date(y!, m! - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

const rank = (e: Employee) => levelById(e.levelId)?.rank ?? 9;

/** The approval chain: direct manager first (if any), then the given approvers. */
function chain(e: Employee, ...after: string[]): InboxStep[] {
  const ids = [e.managerId, ...after].filter(
    (x, i, a): x is string => !!x && x !== e.id && a.indexOf(x) === i,
  );
  return ids.map((approverId) => ({ approverId, status: "waiting" as const }));
}

function approveAll(steps: InboxStep[], actedOn: string): InboxStep[] {
  return steps.map((s, i) => ({
    ...s,
    status: "approved" as const,
    actedAt: at(0, 9 + i, 15).replace(/^.{10}/, actedOn),
  }));
}

/** Payroll month a claim approved on `date` lands in: same month up to the 20th, else next. */
function payrollMonthForDate(date: string): string {
  const d = parseYmd(date);
  const key = date.slice(0, 7);
  return d.getDate() <= 20 ? key : addMonths(key, 1);
}

// ═══ Reimbursement ═══════════════════════════════════════════════════════

export type ReimbursementStatus = "Pending" | "Approved" | "Paid" | "Rejected" | "Cancelled";

export interface Receipt {
  name: string;
  path: string;
  merchant: string;
  date: string;
  amount: number;
}

export interface ReimbursementRequest {
  id: string;
  code: string;
  employeeId: string;
  policyId: string;
  requestDate: string;
  expenseDate: string;
  amount: number;
  description: string;
  receipts: Receipt[];
  status: Exclude<ReimbursementStatus, "Paid">;
  steps: InboxStep[];
  decidedAt: string | null;
  payrollMonth: string | null;
  submittedAt: string;
}

const DESCRIPTIONS: Record<string, string[]> = {
  "rp-medical": [
    "General practitioner visit and medicine",
    "Pediatric visit for my child",
    "Lab test (blood panel)",
    "Follow-up consultation, internal medicine",
    "Physiotherapy session",
    "Prescription refill",
  ],
  "rp-optical": [
    "New prescription lenses",
    "Frame and lenses replacement",
    "Contact lenses, 6 months supply",
  ],
  "rp-dental": [
    "Scaling and polishing",
    "Tooth filling (2 teeth)",
    "Wisdom tooth extraction",
    "Dental check-up and X-ray",
  ],
  "rp-transport": [
    "Fuel for customer visits",
    "Toll and parking, supplier visits",
    "Fuel and toll, visit to Gudang Dadap",
    "Fuel for weekly store audits",
  ],
  "rp-phone": [
    "Monthly mobile data package",
    "Postpaid phone bill",
    "Home internet for remote work days",
  ],
  "rp-trip": [
    "Flight to Surabaya for supplier audit",
    "Hotel, 2 nights, Semarang trade visit",
    "Train to Bandung for customer meeting",
    "Flight and hotel, Medan distributor visit",
  ],
};

const AMOUNTS: Record<string, [number, number, number]> = {
  "rp-medical": [150_000, 1_800_000, 5_000],
  "rp-optical": [650_000, 1_500_000, 50_000],
  "rp-dental": [250_000, 1_600_000, 25_000],
  "rp-transport": [180_000, 900_000, 5_000],
  "rp-phone": [100_000, 300_000, 5_000],
  "rp-trip": [850_000, 4_500_000, 25_000],
};

export const reimbursements: ReimbursementRequest[] = [];
let reqSeq = 0;

function receiptsFor(id: string, policyId: string, date: string, amount: number): Receipt[] {
  const p = reimbursementPolicyById(policyId)!;
  const two = amount > 600_000 && rng.chance(0.4);
  const first = two ? Math.round((amount * rng.int(45, 70)) / 100 / 1000) * 1000 : amount;
  const parts = two ? [first, amount - first] : [amount];
  return parts.map((amt, i) => ({
    name: `receipt-${id.slice(-4)}-${i + 1}.pdf`,
    path: docPath("receipt", `${id}~${i + 1}`),
    merchant: rng.pick(p.merchants),
    date,
    amount: amt,
  }));
}

function eligiblePolicies(e: Employee) {
  return reimbursementPolicies.filter((p) => policyLimit(p, e.levelId) !== null);
}

/** Whether a seeded claim stays within the employee's yearly limit (approved plus waiting). */
function withinLimit(e: Employee, p: ReimbursementPolicy, expense: string, amount: number) {
  const limit = policyLimit(p, e.levelId);
  if (limit === null) return false;
  if (!Number.isFinite(limit)) return true;
  const year = expense.slice(0, 4);
  const taken = reimbursements
    .filter(
      (r) =>
        r.employeeId === e.id &&
        r.policyId === p.id &&
        r.expenseDate.startsWith(year) &&
        (r.status === "Approved" || r.status === "Pending"),
    )
    .reduce((sum, r) => sum + r.amount, 0);
  return taken + amount <= limit;
}

function seedReimbursements() {
  const pool = activeEmployees().filter((e) => rank(e) >= 2);
  const hc = people.hcManager().id;
  // Past claims across the last 11 months.
  for (let i = 0; i < 190; i++) {
    const e = rng.pick(pool);
    const policies = eligiblePolicies(e);
    const p = rng.weighted(
      policies.map(
        (x) =>
          [
            x,
            x.id === "rp-medical"
              ? 6
              : x.id === "rp-trip"
                ? rank(e) <= 7
                  ? 2
                  : 0
                : x.id === "rp-transport"
                  ? 3
                  : 2,
          ] as const,
      ),
    );
    const expense = day(-rng.int(22, 330));
    if (expense < e.joinDate) continue;
    const [lo, hi, step] = AMOUNTS[p.id]!;
    const amount = Math.min(rng.step(lo, hi, step), p.maxPerRequest ?? Infinity);
    if (!withinLimit(e, p, expense, amount)) continue;
    const requestDate = ymd(addDays(parseYmd(expense), rng.int(1, 6)));
    const decided = ymd(addDays(parseYmd(requestDate), rng.int(1, 4)));
    const id = `rmb-${String(++reqSeq).padStart(4, "0")}`;
    const rejected = rng.chance(0.07);
    const steps = approveAll(chain(e, hc), decided);
    if (rejected) {
      steps[steps.length - 1] = {
        ...steps[steps.length - 1]!,
        status: "rejected",
        note: rng.pick([
          "Receipt is not legible. Please resubmit with a clear copy.",
          "Cosmetic treatment isn't covered by the dental policy.",
          "Duplicate of an earlier claim.",
        ]),
      };
    }
    reimbursements.push({
      id,
      code: `RMB/${requestDate.slice(2, 4)}${requestDate.slice(5, 7)}/${String(reqSeq).padStart(4, "0")}`,
      employeeId: e.id,
      policyId: p.id,
      requestDate,
      expenseDate: expense,
      amount,
      description: rng.pick(DESCRIPTIONS[p.id]!),
      receipts: receiptsFor(id, p.id, expense, amount),
      status: rejected ? "Rejected" : "Approved",
      steps,
      decidedAt: `${decided}T10:30:00.000Z`,
      payrollMonth: rejected ? null : payrollMonthForDate(decided),
      submittedAt: `${requestDate}T08:${String(rng.int(10, 59))}:00.000Z`,
    });
  }
  // Waiting for approval: recent claims, a few already past the manager.
  for (let i = 0; i < 16; i++) {
    const e = rng.pick(pool);
    const p = rng.pick(eligiblePolicies(e).filter((x) => x.id !== "rp-trip" || rank(e) <= 7));
    const [lo, hi, step] = AMOUNTS[p.id]!;
    const amount = Math.min(rng.step(lo, hi, step), p.maxPerRequest ?? Infinity);
    const requestDate = day(-rng.int(0, 9));
    const expense = ymd(addDays(parseYmd(requestDate), -rng.int(1, 8)));
    if (!withinLimit(e, p, expense, amount)) continue;
    const id = `rmb-${String(++reqSeq).padStart(4, "0")}`;
    const steps = chain(e, hc);
    if (steps.length > 1 && rng.chance(0.45))
      steps[0] = { ...steps[0]!, status: "approved", actedAt: at(-rng.int(0, 2), 10, 5) };
    reimbursements.push({
      id,
      code: `RMB/${requestDate.slice(2, 4)}${requestDate.slice(5, 7)}/${String(reqSeq).padStart(4, "0")}`,
      employeeId: e.id,
      policyId: p.id,
      requestDate,
      expenseDate: expense,
      amount,
      description: rng.pick(DESCRIPTIONS[p.id]!),
      receipts: receiptsFor(id, p.id, expense, amount),
      status: "Pending",
      steps,
      decidedAt: null,
      payrollMonth: null,
      submittedAt: at(
        -Math.max(
          0,
          Math.round((today().getTime() - parseYmd(requestDate).getTime()) / 86_400_000),
        ),
        rng.int(7, 17),
        rng.int(0, 59),
      ),
    });
  }
  // Approved this month and waiting for the current payroll (own stream so older seeds stay put).
  const r2 = createRng(77120627);
  const openPool = pool.filter((e) => e.entityId !== "ent-bdn");
  for (let i = 0; i < 9; i++) {
    const e = r2.pick(openPool);
    const p = r2.pick(eligiblePolicies(e).filter((x) => x.id !== "rp-trip"));
    const [lo, hi, step] = AMOUNTS[p.id]!;
    const amount = Math.min(r2.step(lo, hi, step), p.maxPerRequest ?? Infinity);
    const decided = day(-r2.int(1, Math.min(6, today().getDate() - 1)));
    if (decided.slice(0, 7) !== monthKey(0)) continue;
    const requestDate = ymd(addDays(parseYmd(decided), -r2.int(1, 3)));
    const expense = ymd(addDays(parseYmd(requestDate), -r2.int(1, 6)));
    if (!withinLimit(e, p, expense, amount)) continue;
    const id = `rmb-${String(++reqSeq).padStart(4, "0")}`;
    reimbursements.push({
      id,
      code: `RMB/${requestDate.slice(2, 4)}${requestDate.slice(5, 7)}/${String(reqSeq).padStart(4, "0")}`,
      employeeId: e.id,
      policyId: p.id,
      requestDate,
      expenseDate: expense,
      amount,
      description: r2.pick(DESCRIPTIONS[p.id]!),
      receipts: receiptsFor(id, p.id, expense, amount),
      status: "Approved",
      steps: approveAll(chain(e, hc), decided),
      decidedAt: `${decided}T10:30:00.000Z`,
      payrollMonth: payrollMonthForDate(decided),
      submittedAt: `${requestDate}T09:${String(r2.int(10, 59))}:00.000Z`,
    });
  }
  reimbursements.sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
}

export function reimbursementStatus(r: ReimbursementRequest): ReimbursementStatus {
  if (r.status === "Approved" && r.payrollMonth) {
    const e = employeeById(r.employeeId);
    if (e && runStatusFor(e.entityId, r.payrollMonth) === "Paid") return "Paid";
  }
  return r.status;
}

export interface ReimbursementBalance {
  policyId: string;
  limit: number | null;
  used: number;
  pending: number;
  remaining: number | null;
}

export function balancesFor(
  employeeId: string,
  year = today().getFullYear(),
): ReimbursementBalance[] {
  const e = employeeById(employeeId);
  if (!e) return [];
  return reimbursementPolicies.map((p) => {
    const limit = policyLimit(p, e.levelId);
    const mine = reimbursements.filter(
      (r) =>
        r.employeeId === employeeId &&
        r.policyId === p.id &&
        r.expenseDate.startsWith(String(year)),
    );
    const used = mine.filter((r) => r.status === "Approved").reduce((s, r) => s + r.amount, 0);
    const pending = mine.filter((r) => r.status === "Pending").reduce((s, r) => s + r.amount, 0);
    return {
      policyId: p.id,
      limit: limit === null ? null : Number.isFinite(limit) ? limit : null,
      used,
      pending,
      remaining:
        limit === null ? null : Number.isFinite(limit) ? Math.max(0, limit - used - pending) : null,
    };
  });
}

export function createReimbursement(input: {
  employeeId: string;
  policyId: string;
  expenseDate: string;
  amount: number;
  description: string;
  merchant: string;
  receiptCount: number;
}): ReimbursementRequest {
  const e = employeeById(input.employeeId)!;
  const id = `rmb-${Date.now().toString(36)}`;
  reqSeq += 1;
  const date = day(0);
  const parts = Math.max(1, input.receiptCount);
  const each = Math.floor(input.amount / parts);
  const receipts: Receipt[] = Array.from({ length: parts }, (_, i) => ({
    name: `receipt-${i + 1}.pdf`,
    path: docPath("receipt", `${id}~${i + 1}`),
    merchant: input.merchant,
    date: input.expenseDate,
    amount: i === parts - 1 ? input.amount - each * (parts - 1) : each,
  }));
  const row: ReimbursementRequest = {
    id,
    code: `RMB/${date.slice(2, 4)}${date.slice(5, 7)}/${String(reqSeq).padStart(4, "0")}`,
    employeeId: e.id,
    policyId: input.policyId,
    requestDate: date,
    expenseDate: input.expenseDate,
    amount: input.amount,
    description: input.description,
    receipts,
    status: "Pending",
    steps: chain(e, people.hcManager().id),
    decidedAt: null,
    payrollMonth: null,
    submittedAt: new Date().toISOString(),
  };
  reimbursements.unshift(row);
  return row;
}

export function finalizeReimbursement(r: ReimbursementRequest, status: "Approved" | "Rejected") {
  r.status = status;
  r.decidedAt = new Date().toISOString();
  if (status === "Approved") {
    const e = employeeById(r.employeeId)!;
    r.payrollMonth = openPayrollMonth(e.entityId);
    bumpInputs(e.entityId);
  }
}

// ═══ Cash advance ════════════════════════════════════════════════════════

export type CashAdvanceStatus =
  "Pending" | "Approved" | "Disbursed" | "Settled" | "Rejected" | "Cancelled";

export interface ExpenseLine {
  type: string;
  description: string;
  amount: number;
}

export type SettlementResolution =
  "Balanced" | "Returned to company" | "Deduct from payroll" | "Pay through payroll";

export interface CashAdvance {
  id: string;
  code: string;
  employeeId: string;
  category: CashAdvanceCategory;
  purpose: string;
  destination: string;
  useDate: string;
  dueDate: string;
  lines: ExpenseLine[];
  amount: number;
  status: CashAdvanceStatus;
  steps: InboxStep[];
  submittedAt: string;
  disbursedAt: string | null;
  disbursedBy: string | null;
  settlement: {
    submittedAt: string;
    lines: ExpenseLine[];
    actual: number;
    variance: number;
    resolution: SettlementResolution;
    payrollMonth: string | null;
    receiptPath: string;
  } | null;
}

const CA_PURPOSES: {
  category: CashAdvanceCategory;
  purpose: string;
  destination: string;
  lines: [string, string, number, number][];
}[] = [
  {
    category: "Business trip",
    purpose: "Supplier audit, metal findings vendor",
    destination: "Surabaya",
    lines: [
      ["Transport", "Return flight CGK–SUB", 1_600_000, 2_400_000],
      ["Accommodation", "Hotel, 2 nights", 900_000, 1_400_000],
      ["Meals", "Meals and local transport", 400_000, 700_000],
    ],
  },
  {
    category: "Trade show",
    purpose: "Inacraft booth and logistics",
    destination: "JICC Senayan, Jakarta",
    lines: [
      ["Booth and exhibition", "Booth decoration and fixtures", 4_000_000, 7_500_000],
      ["Transport", "Truck rental for display stock", 900_000, 1_500_000],
      ["Meals", "Meals for booth staff, 5 days", 1_200_000, 2_000_000],
    ],
  },
  {
    category: "Material sourcing",
    purpose: "Fabric and trims for the next collection",
    destination: "Pasar Mayestik and Tanah Abang",
    lines: [
      ["Materials and supplies", "Fabric and lace swatches", 1_200_000, 2_600_000],
      ["Materials and supplies", "Beads and hair clip findings", 500_000, 1_200_000],
      ["Transport", "Taxi and parking", 150_000, 300_000],
    ],
  },
  {
    category: "Customer visit",
    purpose: "Key account visit and store audit",
    destination: "Bandung",
    lines: [
      ["Transport", "Train and taxi", 450_000, 800_000],
      ["Accommodation", "Hotel, 1 night", 650_000, 950_000],
      ["Entertainment", "Client lunch", 500_000, 1_200_000],
    ],
  },
  {
    category: "Business trip",
    purpose: "Batik supplier sourcing",
    destination: "Pekalongan",
    lines: [
      ["Transport", "Return train", 600_000, 900_000],
      ["Accommodation", "Hotel, 2 nights", 700_000, 1_100_000],
      ["Materials and supplies", "Batik swatches", 800_000, 1_800_000],
    ],
  },
  {
    category: "Operational",
    purpose: "Urgent spare parts for the plating line",
    destination: "Glodok, Jakarta",
    lines: [
      ["Materials and supplies", "Pump seals and rectifier fuses", 1_500_000, 3_200_000],
      ["Transport", "Courier and parking", 150_000, 350_000],
    ],
  },
  {
    category: "Trade show",
    purpose: "Indonesia Fashion Week display stock",
    destination: "JCC Senayan, Jakarta",
    lines: [
      ["Booth and exhibition", "Mannequins and props rental", 2_500_000, 4_500_000],
      ["Meals", "Meals for booth staff", 800_000, 1_500_000],
    ],
  },
];

export const cashAdvances: CashAdvance[] = [];

function seedCashAdvances() {
  const pool = activeEmployees().filter(
    (e) =>
      ["dep-sales", "dep-md", "dep-pur", "dep-mkt", "dep-ecom", "dep-mnt", "dep-ga"].includes(
        e.departmentId,
      ) && rank(e) <= 7,
  );
  const fin = people.financeManager().id;
  const plan: CashAdvanceStatus[] = [
    ...Array(13).fill("Settled"),
    ...Array(6).fill("Disbursed"),
    ...Array(3).fill("Approved"),
    ...Array(5).fill("Pending"),
    ...Array(3).fill("Rejected"),
  ];
  plan.forEach((status, i) => {
    const e = pool[(i * 7 + 3) % pool.length]!;
    const t = CA_PURPOSES[i % CA_PURPOSES.length]!;
    const lines = t.lines.map(([type, description, lo, hi]) => ({
      type,
      description,
      amount: rng.step(lo, hi, 50_000),
    }));
    const amount = lines.reduce((s, l) => s + l.amount, 0);
    const useOffset =
      status === "Settled"
        ? -rng.int(20, 300)
        : status === "Disbursed"
          ? -rng.int(2, 16)
          : status === "Approved"
            ? rng.int(2, 10)
            : status === "Pending"
              ? rng.int(3, 18)
              : -rng.int(10, 120);
    const useDate = day(useOffset);
    const submitted = ymd(addDays(parseYmd(useDate), -rng.int(3, 8)));
    const submittedDay = submitted > day(0) ? day(-rng.int(0, 3)) : submitted;
    const dueDate = ymd(addDays(parseYmd(useDate), SETTLEMENT_DUE_DAYS[t.category]));
    const steps = chain(e, fin);
    let st = steps;
    if (status !== "Pending") st = approveAll(steps, ymd(addDays(parseYmd(submittedDay), 1)));
    if (status === "Rejected")
      st[st.length - 1] = {
        ...st[st.length - 1]!,
        status: "rejected",
        note: "Please combine with the existing trip budget for this month.",
      };
    if (status === "Pending" && st.length > 1 && i % 2 === 0)
      st[0] = { ...st[0]!, status: "approved", actedAt: at(-1, 14, 20) };
    const id = `ca-${String(i + 1).padStart(3, "0")}`;
    let settlement: CashAdvance["settlement"] = null;
    if (status === "Settled") {
      const actualLines = lines.map((l) => ({
        ...l,
        amount: Math.max(
          0,
          l.amount + rng.pick([-1, -1, 0, 0, 1]) * rng.step(50_000, 400_000, 25_000),
        ),
      }));
      const actual = actualLines.reduce((s, l) => s + l.amount, 0);
      const variance = amount - actual;
      const settledOn = ymd(addDays(parseYmd(useDate), rng.int(2, 6)));
      const resolution: SettlementResolution =
        variance === 0
          ? "Balanced"
          : variance > 0
            ? rng.chance(0.5)
              ? "Returned to company"
              : "Deduct from payroll"
            : "Pay through payroll";
      settlement = {
        submittedAt: `${settledOn}T09:40:00.000Z`,
        lines: actualLines,
        actual,
        variance,
        resolution,
        payrollMonth:
          resolution === "Deduct from payroll" || resolution === "Pay through payroll"
            ? payrollMonthForDate(settledOn)
            : null,
        receiptPath: docPath("ca-settlement", id),
      };
    }
    cashAdvances.push({
      id,
      code: `CA/${useDate.slice(2, 4)}${useDate.slice(5, 7)}/${String(i + 1).padStart(3, "0")}`,
      employeeId: e.id,
      category: t.category,
      purpose: t.purpose,
      destination: t.destination,
      useDate,
      dueDate,
      lines,
      amount,
      status,
      steps: st,
      submittedAt: `${submittedDay}T08:15:00.000Z`,
      disbursedAt:
        status === "Settled" || status === "Disbursed"
          ? `${ymd(addDays(parseYmd(useDate), -1))}T13:00:00.000Z`
          : null,
      disbursedBy: status === "Settled" || status === "Disbursed" ? people.payroll().id : null,
      settlement,
    });
  });
  cashAdvances.sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
}

export function cashAdvanceOverdue(c: CashAdvance): boolean {
  return c.status === "Disbursed" && c.dueDate < day(0);
}

export function createCashAdvance(input: {
  employeeId: string;
  category: CashAdvanceCategory;
  purpose: string;
  destination: string;
  useDate: string;
  lines: ExpenseLine[];
}): CashAdvance {
  const e = employeeById(input.employeeId)!;
  const id = `ca-${Date.now().toString(36)}`;
  const amount = input.lines.reduce((s, l) => s + l.amount, 0);
  const row: CashAdvance = {
    id,
    code: `CA/${day(0).slice(2, 4)}${day(0).slice(5, 7)}/${String(cashAdvances.length + 1).padStart(3, "0")}`,
    employeeId: e.id,
    category: input.category,
    purpose: input.purpose,
    destination: input.destination,
    useDate: input.useDate,
    dueDate: ymd(addDays(parseYmd(input.useDate), SETTLEMENT_DUE_DAYS[input.category])),
    lines: input.lines,
    amount,
    status: "Pending",
    steps: chain(e, people.financeManager().id),
    submittedAt: new Date().toISOString(),
    disbursedAt: null,
    disbursedBy: null,
    settlement: null,
  };
  cashAdvances.unshift(row);
  return row;
}

export function settleCashAdvance(c: CashAdvance, lines: ExpenseLine[], returned: boolean) {
  const actual = lines.reduce((s, l) => s + l.amount, 0);
  const variance = c.amount - actual;
  const e = employeeById(c.employeeId)!;
  const resolution: SettlementResolution =
    variance === 0
      ? "Balanced"
      : variance > 0
        ? returned
          ? "Returned to company"
          : "Deduct from payroll"
        : "Pay through payroll";
  c.settlement = {
    submittedAt: new Date().toISOString(),
    lines,
    actual,
    variance,
    resolution,
    payrollMonth:
      resolution === "Deduct from payroll" || resolution === "Pay through payroll"
        ? openPayrollMonth(e.entityId)
        : null,
    receiptPath: docPath("ca-settlement", c.id),
  };
  c.status = "Settled";
  if (c.settlement.payrollMonth) bumpInputs(e.entityId);
}

// ═══ Loans ═══════════════════════════════════════════════════════════════

export type LoanStatus = "Pending" | "Active" | "Paid off" | "Rejected" | "Terminated";

export interface Loan {
  id: string;
  code: string;
  employeeId: string;
  policyId: string;
  principal: number;
  tenor: number;
  annualRate: number;
  interestType: "None" | "Flat";
  purpose: string;
  startMonth: string | null;
  status: Exclude<LoanStatus, "Paid off">;
  steps: InboxStep[];
  submittedAt: string;
  /** Month from which payroll no longer deducts (early settlement or termination). */
  closedFrom: string | null;
  closedNote: string | null;
}

export interface Installment {
  no: number;
  month: string;
  principal: number;
  interest: number;
  total: number;
  balanceAfter: number;
  status: "Deducted" | "In current run" | "Scheduled" | "Settled early" | "Cancelled";
}

export function scheduleFor(
  l: Pick<Loan, "principal" | "tenor" | "annualRate" | "interestType">,
  startMonth: string,
): Omit<Installment, "status">[] {
  // Installments in whole thousands; the last one takes what is left.
  const base = Math.round(l.principal / l.tenor / 1000) * 1000;
  const interest =
    l.interestType === "Flat" ? Math.round((l.principal * l.annualRate) / 100 / 12) : 0;
  let balance = l.principal;
  return Array.from({ length: l.tenor }, (_, i) => {
    const principal = i === l.tenor - 1 ? balance : base;
    balance -= principal;
    return {
      no: i + 1,
      month: addMonths(startMonth, i),
      principal,
      interest,
      total: principal + interest,
      balanceAfter: balance,
    };
  });
}

export function installmentsOf(l: Loan): Installment[] {
  if (!l.startMonth) return [];
  const e = employeeById(l.employeeId)!;
  return scheduleFor(l, l.startMonth).map((row) => {
    let status: Installment["status"];
    if (l.closedFrom && row.month >= l.closedFrom)
      status = l.status === "Terminated" ? "Cancelled" : "Settled early";
    else {
      const rs = runStatusFor(e.entityId, row.month);
      status = rs === "Paid" ? "Deducted" : rs ? "In current run" : "Scheduled";
    }
    return { ...row, status };
  });
}

export function loanSummary(l: Loan) {
  const rows = installmentsOf(l);
  const deducted = rows.filter((r) => r.status === "Deducted");
  const paidPrincipal = deducted.reduce((s, r) => s + r.principal, 0);
  const settledEarly = rows.some((r) => r.status === "Settled early");
  const remaining = l.status === "Active" && !settledEarly ? l.principal - paidPrincipal : 0;
  const status: LoanStatus =
    l.status === "Active" && (settledEarly || (rows.length > 0 && deducted.length === rows.length))
      ? "Paid off"
      : l.status;
  const next = rows.find((r) => r.status === "In current run" || r.status === "Scheduled");
  return {
    status,
    paidCount: deducted.length,
    paidPrincipal,
    remaining,
    monthlyInstallment: rows[0]?.total ?? scheduleFor(l, monthKey(0))[0]?.total ?? 0,
    nextInstallment: l.status === "Active" && !settledEarly ? (next ?? null) : null,
    endMonth: rows[rows.length - 1]?.month ?? null,
  };
}

export const loans: Loan[] = [];

const LOAN_PURPOSES: Record<string, string[]> = {
  "lp-employee": [
    "School fees for my children",
    "House renovation",
    "Wedding expenses",
    "Family event in hometown",
    "Buying a laptop for my child",
  ],
  "lp-emergency": [
    "Hospital bill for my parent",
    "Emergency home repair after flooding",
    "Medical treatment for my child",
  ],
  "lp-vehicle": ["Motorcycle down payment", "Car down payment"],
};

function seedLoans() {
  const pool = activeEmployees().filter(
    (e) => rank(e) >= 5 && monthDiff(e.joinDate.slice(0, 7), monthKey(0)) >= 8,
  );
  const hc = people.hcManager().id;
  const fin = people.financeManager().id;
  const specs: { status: Loan["status"] | "Paid off"; policy: string }[] = [
    ...Array(11)
      .fill(0)
      .map(() => ({ status: "Active" as const, policy: "lp-employee" })),
    ...Array(4)
      .fill(0)
      .map(() => ({ status: "Active" as const, policy: "lp-emergency" })),
    ...Array(3)
      .fill(0)
      .map(() => ({ status: "Active" as const, policy: "lp-vehicle" })),
    ...Array(6)
      .fill(0)
      .map(() => ({
        status: "Paid off" as const,
        policy: rng.pick(["lp-employee", "lp-emergency"]),
      })),
    { status: "Pending", policy: "lp-employee" },
    { status: "Pending", policy: "lp-emergency" },
    { status: "Pending", policy: "lp-vehicle" },
    { status: "Rejected", policy: "lp-employee" },
  ];
  const used = new Set<string>();
  specs.forEach((s, i) => {
    const p = loanPolicyById(s.policy)!;
    let e = rng.pick(pool);
    for (
      let t = 0;
      t < 20 &&
      (used.has(e.id) ||
        (p.id === "lp-vehicle" &&
          (monthDiff(e.joinDate.slice(0, 7), monthKey(0)) < 24 || rank(e) > 7)));
      t++
    )
      e = rng.pick(pool);
    used.add(e.id);
    const tenor =
      p.id === "lp-vehicle"
        ? rng.pick([12, 24, 36])
        : p.id === "lp-emergency"
          ? rng.pick([3, 4, 6])
          : rng.pick([6, 10, 12, 12, 18, 24]);
    const principal =
      p.id === "lp-vehicle"
        ? rng.step(8_000_000, 24_000_000, 1_000_000)
        : p.id === "lp-emergency"
          ? rng.step(1_000_000, 3_000_000, 500_000)
          : Math.min(
              p.maxAmount,
              Math.round((e.basicSalary * rng.pick([0.8, 1, 1.2, 1.5])) / 500_000) * 500_000,
            );
    let startMonth: string | null = null;
    if (s.status === "Active") startMonth = monthKey(-rng.int(1, Math.min(tenor - 1, 14)));
    if (s.status === "Paid off") startMonth = monthKey(-(tenor + rng.int(1, 6)));
    const submittedOffset = startMonth
      ? monthDiff(monthKey(0), startMonth) * 30 - rng.int(8, 20)
      : -rng.int(0, 4);
    const submitted = day(Math.min(0, submittedOffset));
    let steps = chain(e, hc, fin);
    if (s.status !== "Pending") steps = approveAll(steps, ymd(addDays(parseYmd(submitted), 2)));
    if (s.status === "Rejected")
      steps[steps.length - 1] = {
        ...steps[steps.length - 1]!,
        status: "rejected",
        note: "Installment would exceed 30% of basic salary with the existing loan.",
      };
    if (s.status === "Pending" && i % 2 === 1 && steps.length > 1)
      steps[0] = { ...steps[0]!, status: "approved", actedAt: at(-1, 11, 0) };
    loans.push({
      id: `ln-${String(i + 1).padStart(3, "0")}`,
      code: `LN/${submitted.slice(2, 4)}${submitted.slice(5, 7)}/${String(i + 1).padStart(3, "0")}`,
      employeeId: e.id,
      policyId: p.id,
      principal,
      tenor,
      annualRate: p.annualRate,
      interestType: p.interestType,
      purpose: rng.pick(LOAN_PURPOSES[p.id]!),
      startMonth,
      status: s.status === "Paid off" ? "Active" : s.status,
      steps,
      submittedAt: `${submitted}T09:20:00.000Z`,
      closedFrom: null,
      closedNote: null,
    });
  });
  loans.sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
}

export function createLoan(input: {
  employeeId: string;
  policyId: string;
  principal: number;
  tenor: number;
  purpose: string;
}): Loan {
  const e = employeeById(input.employeeId)!;
  const p = loanPolicyById(input.policyId)!;
  const row: Loan = {
    id: `ln-${Date.now().toString(36)}`,
    code: `LN/${day(0).slice(2, 4)}${day(0).slice(5, 7)}/${String(loans.length + 1).padStart(3, "0")}`,
    employeeId: e.id,
    policyId: p.id,
    principal: input.principal,
    tenor: input.tenor,
    annualRate: p.annualRate,
    interestType: p.interestType,
    purpose: input.purpose,
    startMonth: null,
    status: "Pending",
    steps: chain(e, people.hcManager().id, people.financeManager().id),
    submittedAt: new Date().toISOString(),
    closedFrom: null,
    closedNote: null,
  };
  loans.unshift(row);
  return row;
}

export function activateLoan(l: Loan) {
  const e = employeeById(l.employeeId)!;
  l.status = "Active";
  l.startMonth = openPayrollMonth(e.entityId);
  bumpInputs(e.entityId);
}

// ═══ Feed into payroll ═══════════════════════════════════════════════════

export interface FinanceLine {
  ref: string;
  label: string;
  amount: number;
}

export interface FinanceInputs {
  reimbursements: FinanceLine[];
  loanInstallments: FinanceLine[];
  /** Positive = deducted from pay; negative = paid to the employee. */
  cashAdvance: FinanceLine[];
}

/** What Finance adds to or deducts from an employee's pay in a payroll month. */
export function financeInputsFor(employeeId: string, month: string): FinanceInputs {
  const reimb = reimbursements
    .filter(
      (r) => r.employeeId === employeeId && r.status === "Approved" && r.payrollMonth === month,
    )
    .map((r) => ({
      ref: r.code,
      label: reimbursementPolicyById(r.policyId)?.name ?? "Reimbursement",
      amount: r.amount,
    }));
  const loanLines: FinanceLine[] = [];
  for (const l of loans) {
    if (
      l.employeeId !== employeeId ||
      l.status === "Pending" ||
      l.status === "Rejected" ||
      !l.startMonth
    )
      continue;
    if (l.closedFrom && month >= l.closedFrom) continue;
    const row = scheduleFor(l, l.startMonth).find((r) => r.month === month);
    if (row)
      loanLines.push({
        ref: l.code,
        label: `${loanPolicyById(l.policyId)?.name ?? "Loan"} ${row.no}/${l.tenor}`,
        amount: row.total,
      });
  }
  const ca: FinanceLine[] = [];
  for (const c of cashAdvances) {
    if (
      c.employeeId !== employeeId ||
      !c.settlement?.payrollMonth ||
      c.settlement.payrollMonth !== month
    )
      continue;
    ca.push({
      ref: c.code,
      label: c.settlement.variance > 0 ? "Cash advance not spent" : "Cash advance overspend",
      amount: c.settlement.variance,
    });
  }
  return { reimbursements: reimb, loanInstallments: loanLines, cashAdvance: ca };
}

seedReimbursements();
// Cash advance is out of scope for SBP (not in the employee app), so none are seeded.
seedLoans();

export { employees, CASH_ADVANCE_CATEGORIES, loanPolicies };
