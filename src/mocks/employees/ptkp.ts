/**
 * PTKP status adjustments (Talenta: Employee directory > PTKP status
 * adjustment). A change is recorded ahead of time for a tax year and takes
 * effect on 1 January of that year, so the year's PPh 21 uses one status.
 */
import { employeeById, employees, people, type Ptkp } from "@/mocks/data/employees";
import { createRng } from "@/mocks/rng";
import { today } from "@/mocks/dates";

export interface PtkpChange {
  employeeId: string;
  from: Ptkp;
  to: Ptkp;
}

export interface PtkpAdjustment {
  id: string;
  number: string;
  taxYear: number;
  createdAt: string;
  createdById: string;
  changes: PtkpChange[];
  /** Set once the tax year has started and the new status is on the employee. */
  appliedAt?: string;
}

export const PTKP_OPTIONS: Ptkp[] = ["TK/0", "TK/1", "TK/2", "TK/3", "K/0", "K/1", "K/2", "K/3"];

/** Plain reading of a change, for lists. */
export function ptkpChangeLabel(from: Ptkp, to: Ptkp): string {
  const [fs, fn] = [from.split("/")[0], Number(from.split("/")[1])];
  const [ts, tn] = [to.split("/")[0], Number(to.split("/")[1])];
  if (fs === "TK" && ts === "K") return tn > fn ? "Married, dependant added" : "Married";
  if (fs === "K" && ts === "TK") return "Divorced or widowed";
  if (tn > fn) return tn - fn === 1 ? "Dependant added" : `${tn - fn} dependants added`;
  if (tn < fn) return "Dependant removed";
  return "No change";
}

export const ptkpAdjustments: PtkpAdjustment[] = [];

const year = today().getFullYear();
const rng = createRng(20270101);
const active = employees.filter((e) => e.active && !e.resignDate);
const pick = (pred: (p: Ptkp) => boolean, n: number, taken: Set<string>) => {
  const pool = active.filter((e) => pred(e.ptkp) && !taken.has(e.id));
  const out = [];
  while (out.length < n && pool.length) {
    const e = pool.splice(rng.int(0, pool.length - 1), 1)[0];
    taken.add(e.id);
    out.push(e);
  }
  return out;
};
const bump = (p: Ptkp): Ptkp => {
  const [s, n] = p.split("/");
  return `${s}/${Math.min(3, Number(n) + 1)}` as Ptkp;
};
const taken = new Set<string>();
const hc = people.hcManager().id;
const payroll = people.payroll().id;

// The life event already happened this year, so the profile shows it; only
// the PTKP waits for 1 January.
const lifeEvent = (c: PtkpChange) => {
  const e = employeeById(c.employeeId);
  if (!e) return;
  if (c.from.startsWith("TK") && c.to.startsWith("K/")) e.maritalStatus = "Married";
  const added = Number(c.to.split("/")[1]) - Number(c.from.split("/")[1]);
  if (added > 0) e.children = Math.max(e.children, Number(c.to.split("/")[1]));
};

// Next tax year: recorded over the last months, not yet in effect.
const married = pick((p) => p === "TK/0", 4, taken).map((e) => ({
  employeeId: e.id,
  from: e.ptkp,
  to: "K/0" as Ptkp,
}));
const births = pick((p) => p.startsWith("K/") && p !== "K/3", 5, taken).map((e) => ({
  employeeId: e.id,
  from: e.ptkp,
  to: bump(e.ptkp),
}));
ptkpAdjustments.push(
  {
    id: "ptkp-adj-3",
    number: `PTKP/${year}/0003`,
    taxYear: year + 1,
    createdAt: `${year}-12-02T09:14:00+07:00`,
    createdById: payroll,
    changes: [...married.slice(0, 2), ...births.slice(0, 3)],
  },
  {
    id: "ptkp-adj-2",
    number: `PTKP/${year}/0002`,
    taxYear: year + 1,
    createdAt: `${year}-10-21T14:02:00+07:00`,
    createdById: hc,
    changes: [...married.slice(2), ...births.slice(3)],
  },
);

ptkpAdjustments.forEach((a) => a.changes.forEach(lifeEvent));

// This tax year: already applied on 1 January, so today's status is the "to".
const applied = pick((p) => p !== "TK/0", 7, taken).map((e) => {
  const [s, n] = e.ptkp.split("/");
  // A dependant added last year, or (for K/0) married last year.
  const from = (Number(n) > 0 ? `${s}/${Number(n) - 1}` : "TK/0") as Ptkp;
  return { employeeId: e.id, from, to: e.ptkp };
});
ptkpAdjustments.push({
  id: "ptkp-adj-1",
  number: `PTKP/${year - 1}/0007`,
  taxYear: year,
  createdAt: `${year - 1}-12-12T10:30:00+07:00`,
  createdById: payroll,
  changes: applied,
  appliedAt: `${year}-01-01T00:00:00+07:00`,
});

/**
 * The PTKP status that applies to an employee in a tax year. The employee
 * record holds this year's status; later years read scheduled changes, earlier
 * years undo the changes that took effect since.
 */
export function ptkpFor(employeeId: string, taxYear: number): Ptkp | undefined {
  const e = employeeById(employeeId);
  if (!e) return undefined;
  const now = today().getFullYear();
  const mine = ptkpAdjustments
    .flatMap((a) =>
      a.changes
        .filter((c) => c.employeeId === employeeId)
        .map((c) => ({ ...c, taxYear: a.taxYear })),
    )
    .sort((a, b) => a.taxYear - b.taxYear);
  if (taxYear >= now) {
    const due = mine.filter((c) => c.taxYear > now && c.taxYear <= taxYear);
    return due.length ? due[due.length - 1]!.to : e.ptkp;
  }
  const since = mine.filter((c) => c.taxYear > taxYear && c.taxYear <= now);
  return since.length ? since[0]!.from : e.ptkp;
}

/** On 1 January the scheduled statuses become the employee's status. */
export function applyDuePtkp() {
  const now = today().getFullYear();
  for (const a of ptkpAdjustments) {
    if (a.appliedAt || a.taxYear > now) continue;
    for (const c of a.changes) {
      const e = employeeById(c.employeeId);
      if (e) e.ptkp = c.to;
    }
    a.appliedAt = new Date().toISOString();
  }
}

/** Records one employee's change for the next tax year (from ESS or a profile change). */
export function schedulePtkp(employeeId: string, to: Ptkp, byId: string): PtkpAdjustment | null {
  const e = employeeById(employeeId);
  if (!e) return null;
  const taxYear = today().getFullYear() + 1;
  for (const a of ptkpAdjustments)
    if (a.taxYear === taxYear) a.changes = a.changes.filter((c) => c.employeeId !== employeeId);
  const from = ptkpFor(employeeId, taxYear - 1) ?? e.ptkp;
  if (from === to) return null;
  const n = ptkpAdjustments.filter((a) => a.createdAt.startsWith(String(taxYear - 1))).length + 1;
  const a: PtkpAdjustment = {
    id: `ptkp-adj-ess-${employeeId}-${Date.now()}`,
    number: `PTKP/${taxYear - 1}/${String(n).padStart(4, "0")}`,
    taxYear,
    createdAt: new Date().toISOString(),
    createdById: byId,
    changes: [{ employeeId, from, to }],
  };
  ptkpAdjustments.unshift(a);
  return a;
}
