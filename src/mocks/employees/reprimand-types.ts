/**
 * Reprimand types (Talenta: Reprimand › Type settings) and what Talenta keeps
 * next to a reprimand: feedback, the attachment and who was notified.
 *
 * The four statutory levels are seeded from REPRIMAND_TYPES. A type HR adds
 * has no level, so it never takes part in the verbal warning → SP1 → SP2 → SP3
 * escalation. PP 35/2021 caps a warning letter's validity at 6 months.
 */
import { createRng } from "@/mocks/rng";
import { at, day, parseYmd, today, ymd } from "@/mocks/dates";
import { employees } from "@/mocks/data/employees";
import { hrFor, REPRIMAND_TYPES, reprimands } from "@/mocks/employees/store";

export const MAX_REPRIMAND_MONTHS = 6;

/**
 * What an active letter changes for the employee, set per type. Named after
 * the payroll components they touch (Bonus and incentives, Attendance
 * incentive), and checked where it matters: a company loan can't be applied
 * for while a "no-loan" letter is active.
 */
export type ReprimandEffect =
  "no-bonus" | "no-raise" | "no-loan" | "no-attendance-incentive" | "refresher-training";

export const REPRIMAND_EFFECTS: { key: ReprimandEffect; label: string; description: string }[] = [
  {
    key: "no-attendance-incentive",
    label: "No attendance incentive that month",
    description:
      "The attendance incentive isn't paid in the payroll of the month the letter is issued.",
  },
  {
    key: "no-bonus",
    label: "No bonus for the period",
    description: "Left out of bonus and incentives for the period the letter falls in.",
  },
  {
    key: "no-raise",
    label: "Salary raise and promotion on hold",
    description: "No salary raise, grade change or promotion until the letter ends.",
  },
  {
    key: "no-loan",
    label: "No new company loan",
    description:
      "Can't apply for a company loan until the letter ends. Loans already running carry on.",
  },
  {
    key: "refresher-training",
    label: "Refresher training",
    description: "Redoes the safety or job training with their supervisor within 2 weeks.",
  },
];

export const effectInfo = (k: ReprimandEffect) => REPRIMAND_EFFECTS.find((x) => x.key === k)!;

/** Said wherever effects are listed, so nobody reads more into a letter than it does. */
export const NEVER_AFFECTED = "Base salary, THR and BPJS are never cut by a reprimand.";

export interface ReprimandTypeDef {
  id: string;
  name: string;
  /** Letter number prefix, e.g. SP1 → SP1/2026/12/0031. */
  code: string;
  description: string;
  months: number;
  /** Escalation order for the statutory levels; null for HR-made types. */
  level: number | null;
  active: boolean;
  /** What changes for the employee while a letter of this type is active. */
  effects: ReprimandEffect[];
}

/** Company policy defaults: each level adds to the one before. */
const DEFAULT_EFFECTS: Record<string, ReprimandEffect[]> = {
  "Verbal warning": [],
  SP1: ["no-attendance-incentive"],
  SP2: ["no-attendance-incentive", "no-bonus", "no-raise"],
  SP3: ["no-attendance-incentive", "no-bonus", "no-raise", "no-loan"],
};

export const reprimandTypes: ReprimandTypeDef[] = REPRIMAND_TYPES.map((t, i) => ({
  id: `rt-${i + 1}`,
  name: t.type,
  code: t.type === "Verbal warning" ? "VW" : t.type,
  description: t.description,
  months: t.months,
  level: i + 1,
  active: true,
  effects: DEFAULT_EFFECTS[t.type] ?? [],
}));

export const reprimandTypeByName = (name: string) => reprimandTypes.find((t) => t.name === name);

/**
 * What happens if they break the rules again while a letter of this type is
 * active: the next level, or for the last level, that employment can end.
 */
export function escalationOf(t: Pick<ReprimandTypeDef, "level">): string | null {
  if (t.level === null) return null;
  const ladder = reprimandTypes
    .filter((x) => x.level !== null && x.active)
    .sort((a, b) => a.level! - b.level!);
  const next = ladder.find((x) => x.level! > t.level!);
  return next
    ? `Another violation while it's active leads to ${next.name}.`
    : "Another violation while it's active can end their employment.";
}

/** The active letter, if any, that puts this effect on the employee right now. */
export function activeEffect(employeeId: string, effect: ReprimandEffect) {
  const today0 = day(0);
  for (const r of reprimands) {
    if (r.employeeId !== employeeId || r.cancelled || r.endDate < today0) continue;
    if (r.effectiveDate > today0) continue;
    if (reprimandTypeByName(r.type)?.effects.includes(effect)) return r;
  }
  return null;
}

export interface ReprimandExtras {
  feedback?: { text: string; byId: string; at: string };
  attachmentName?: string;
  notifyManager?: boolean;
  notifyApprovers?: boolean;
  editedAt?: string;
  editedById?: string;
}

export const reprimandExtras = new Map<string, ReprimandExtras>();

// ── Seed ──────────────────────────────────────────────────────────────────

const rng = createRng(31_12_2026);

// A company-specific type: workplace safety (K3) breaches at the factories.
reprimandTypes.push({
  id: "rt-5",
  name: "Safety warning (K3)",
  code: "K3",
  description: "Breach of workplace safety rules, such as missing PPE or an unsafe machine setup",
  months: 3,
  level: null,
  active: true,
  effects: ["refresher-training", "no-attendance-incentive"],
});
// An older type kept for history, no longer used for new letters.
reprimandTypes.push({
  id: "rt-6",
  name: "Coaching note",
  code: "CN",
  description: "Informal coaching record used before the 2025 policy update",
  months: 1,
  level: null,
  active: false,
  effects: [],
});

const plus = (d: string, months: number) => {
  const x = parseYmd(d);
  x.setMonth(x.getMonth() + months);
  return ymd(x);
};

const taken = new Set(reprimands.map((r) => r.employeeId));
const factory = employees.filter(
  (e) =>
    e.active &&
    !e.resignDate &&
    !taken.has(e.id) &&
    ["br-cikupa", "br-cikarang"].includes(e.branchId),
);
const k3 = rng.shuffle([...factory]).slice(0, 2);
k3.forEach((e, i) => {
  const eff = day(i === 0 ? -18 : -110);
  reprimands.push({
    id: `sp-k3-${i + 1}`,
    number: `K3/${eff.slice(0, 4)}/${eff.slice(5, 7)}/${String(41 + i).padStart(4, "0")}`,
    employeeId: e.id,
    type: "Safety warning (K3)",
    reason:
      i === 0
        ? "Operated the plating line without gloves and face shield"
        : "Left the forklift running unattended in the loading bay",
    notes: "Retrained on the K3 checklist with the line supervisor.",
    effectiveDate: eff,
    endDate: plus(eff, 3),
    issuedById: hrFor(e).id,
    issuedAt: at(i === 0 ? -18 : -110, 9, 30),
    cancelled: false,
  });
});

// Feedback, attachments and notifications on the existing letters.
for (const r of reprimands) {
  const e = employees.find((x) => x.id === r.employeeId);
  if (!e) continue;
  const x: ReprimandExtras = {
    notifyManager: true,
    notifyApprovers: r.type === "SP2" || r.type === "SP3",
    attachmentName: r.type.startsWith("SP")
      ? `Berita_acara_${r.number.replace(/\//g, "-")}.pdf`
      : undefined,
  };
  if (!r.cancelled && r.effectiveDate < day(-30) && rng.chance(0.6)) {
    x.feedback = {
      text: rng.pick([
        "Followed up with the supervisor: no repeat so far, attendance back on track.",
        "Employee acknowledged the letter and agreed to the improvement plan.",
        "Improvement seen on the line; keep monitoring until the letter ends.",
      ]),
      byId: hrFor(e).id,
      at: at(
        Math.round((parseYmd(r.effectiveDate).getTime() - today().getTime()) / 86_400_000) + 21,
        14,
        0,
      ),
    };
  }
  reprimandExtras.set(r.id, x);
}
