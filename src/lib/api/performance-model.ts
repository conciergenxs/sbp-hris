/**
 * Performance module: types, rating scales and the scoring model. Pure
 * functions only, shared by the store (src/mocks/performance) and the UI so
 * every screen calculates a score exactly the same way.
 *
 * Scoring model, end to end:
 *   1. KPI achievement %  per goal, direction-aware, measured against pace
 *      for cumulative KPIs while the period is still running.
 *   2. KPI rating         = 3 + (achievement − 100) / 12.5, kept within 1–5.
 *   3. KPI score          = Σ(rating × weight) / Σ weight.
 *   4. 360 group score    = mean of competency averages for each reviewer
 *      group (self, manager, peers, direct reports).
 *   5. 360 score          = Σ(group score × group weight), with the weight of
 *      any group that has no usable responses shared pro rata among the rest.
 *   6. Final score        = KPI score × KPI weight + 360 score × 360 weight.
 *   7. Rating band        = band of the final score, unless calibration moved it.
 */

// ── Goals ────────────────────────────────────────────────────────────────

export type GoalLevel = "company" | "department" | "individual";
export type GoalUnit = "idr" | "percent" | "number";
export type Direction = "higher" | "lower";
export type GoalApproval = "approved" | "pending" | "rejected";
export type GoalState = "active" | "closed";
export type GoalHealth = "On track" | "At risk" | "Off track";
export type GoalCategory = "Financial" | "Customer" | "Internal process" | "People & growth";

export const GOAL_CATEGORIES: GoalCategory[] = [
  "Financial",
  "Customer",
  "Internal process",
  "People & growth",
];
export const GOAL_LEVEL_LABEL: Record<GoalLevel, string> = {
  company: "Company",
  department: "Department",
  individual: "Individual",
};

export interface CheckIn {
  id: string;
  date: string;
  value: number;
  note: string;
  byId: string;
}

export interface Goal {
  id: string;
  level: GoalLevel;
  name: string;
  description: string;
  category: GoalCategory;
  entityId: string;
  departmentId: string | null;
  ownerId: string;
  parentId: string | null;
  unit: GoalUnit;
  /** Shown after numbers, e.g. "pcs", "days". */
  unitLabel: string;
  direction: Direction;
  /** Starting value; null means achievement is measured as a plain ratio to target. */
  baseline: number | null;
  target: number;
  actual: number;
  /** Builds up over the period (sales, output); measured against pace. */
  cumulative: boolean;
  /** Weight in the owner's KPI score; individual goals only. */
  weight: number | null;
  periodStart: string;
  periodEnd: string;
  approval: GoalApproval;
  state: GoalState;
  createdAt: string;
  createdById: string;
  checkIns: CheckIn[];
}

export function fmtGoalValue(unit: GoalUnit, unitLabel: string, v: number): string {
  if (unit === "idr") {
    const abs = Math.abs(v);
    if (abs >= 1e9) return `Rp ${(v / 1e9).toFixed(abs >= 1e11 ? 0 : 1)}B`;
    if (abs >= 1e6) return `Rp ${(v / 1e6).toFixed(abs >= 1e8 ? 0 : 1)}M`;
    if (abs >= 1e4) return `Rp ${Math.round(v / 1e3)}K`;
    return `Rp ${new Intl.NumberFormat("id-ID").format(Math.round(v))}`;
  }
  if (unit === "percent") return `${Number.isInteger(v) ? v : v.toFixed(1)}%`;
  const n = Math.abs(v) >= 100 ? Math.round(v) : Math.round(v * 10) / 10;
  return `${new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 }).format(n)}${unitLabel ? ` ${unitLabel}` : ""}`;
}

/** Raw achievement of target, in % (0–150). */
export function achievementOf(
  g: Pick<Goal, "direction" | "baseline" | "target" | "actual">,
): number {
  const { direction, baseline, target, actual } = g;
  let a: number;
  if (baseline === null) {
    if (direction === "higher") a = target === 0 ? 100 : (actual / target) * 100;
    else a = actual <= 0 ? 150 : (target / actual) * 100;
  } else if (direction === "higher") {
    a = target === baseline ? 100 : ((actual - baseline) / (target - baseline)) * 100;
  } else {
    a = baseline === target ? 100 : ((baseline - actual) / (baseline - target)) * 100;
  }
  return Math.max(0, Math.min(150, a));
}

const MS_DAY = 86_400_000;
function ymdTime(s: string) {
  const [y, m, d] = s.slice(0, 10).split("-").map(Number);
  return new Date(y!, (m ?? 1) - 1, d ?? 1).getTime();
}

/** Share of the goal period that has elapsed on `asOf` (0–1). */
export function elapsedShare(periodStart: string, periodEnd: string, asOf: string): number {
  const s = ymdTime(periodStart);
  const e = ymdTime(periodEnd) + MS_DAY;
  const t = ymdTime(asOf) + MS_DAY;
  if (t >= e) return 1;
  if (t <= s) return 0.02;
  return Math.max(0.02, (t - s) / (e - s));
}

/**
 * Achievement used for scoring and status: cumulative KPIs are compared
 * with where they should be by now (pace), others with the target itself.
 */
export function paceAchievement(g: Goal, asOf: string): number {
  const raw = achievementOf(g);
  if (!g.cumulative) return raw;
  const share = elapsedShare(g.periodStart, g.periodEnd, asOf);
  return Math.max(0, Math.min(150, raw / share));
}

export const HEALTH_RULE =
  "On track at 95% of target pace or better, at risk from 80% to 95%, off track below 80%.";

export function healthOf(achievementVsPace: number): GoalHealth {
  if (achievementVsPace >= 95) return "On track";
  if (achievementVsPace >= 80) return "At risk";
  return "Off track";
}

/** Goal achievement → KPI rating on the 1–5 scale (continuous). */
export function kpiRating(achievement: number): number {
  return round2(Math.max(1, Math.min(5, 3 + (achievement - 100) / 12.5)));
}

export const KPI_RATING_RULE =
  "100% of target scores 3.00 (meets expectations). Every 12.5 points above or below target moves the rating by 1.00, kept between 1.00 and 5.00: 75% scores 1.00, 87.5% scores 2.00, 112.5% scores 4.00, 125% or more scores 5.00.";

export interface KpiLine {
  goalId: string;
  name: string;
  weight: number;
  achievement: number;
  rating: number;
  /** rating × weight share */
  contribution: number;
  targetText?: string;
  actualText?: string;
}

export function kpiScore(
  lines: {
    goalId: string;
    name: string;
    weight: number;
    achievement: number;
    targetText?: string;
    actualText?: string;
  }[],
): {
  score: number | null;
  lines: KpiLine[];
  totalWeight: number;
} {
  const totalWeight = lines.reduce((s, l) => s + l.weight, 0);
  if (!lines.length || totalWeight <= 0) return { score: null, lines: [], totalWeight: 0 };
  const out = lines.map((l) => {
    const rating = kpiRating(l.achievement);
    return { ...l, rating, contribution: round2((rating * l.weight) / totalWeight) };
  });
  return {
    score: round2(out.reduce((s, l) => s + (l.rating * l.weight) / totalWeight, 0)),
    lines: out,
    totalWeight,
  };
}

// ── Reviews / 360 ────────────────────────────────────────────────────────

export type ReviewerType = "self" | "manager" | "peer" | "report";
export const REVIEWER_TYPES: ReviewerType[] = ["self", "manager", "peer", "report"];
export const REVIEWER_LABEL: Record<ReviewerType, string> = {
  self: "Self",
  manager: "Manager",
  peer: "Peers",
  report: "Direct reports",
};
export const REVIEWER_SINGULAR: Record<ReviewerType, string> = {
  self: "Self review",
  manager: "Manager",
  peer: "Peer",
  report: "Direct report",
};

export type AssignmentStatus = "Not started" | "Draft" | "Submitted" | "Declined";

export interface ScaleLevel {
  value: number;
  label: string;
}

export const DEFAULT_SCALE: ScaleLevel[] = [
  { value: 1, label: "Far below expectations" },
  { value: 2, label: "Below expectations" },
  { value: 3, label: "Meets expectations" },
  { value: 4, label: "Exceeds expectations" },
  { value: 5, label: "Role model" },
];

export interface Competency {
  id: string;
  name: string;
  description: string;
  questions: { id: string; text: string }[];
}

export interface QuestionnaireTemplate {
  id: string;
  name: string;
  description: string;
  competencies: Competency[];
  openQuestions: { id: "strengths" | "improvements"; text: string }[];
}

export interface Assignment {
  id: string;
  cycleId: string;
  revieweeId: string;
  reviewerId: string;
  type: ReviewerType;
  status: AssignmentStatus;
  answers: Record<string, number>;
  comments: { strengths: string; improvements: string };
  submittedAt: string | null;
  lastRemindedAt: string | null;
  remindCount: number;
}

export interface GroupResult {
  type: ReviewerType;
  assigned: number;
  submitted: number;
  /** Whether this group counts towards the 360 score. */
  counted: boolean;
  note: string | null;
  competency: Record<string, number>;
  score: number | null;
  weight: number;
  effectiveWeight: number;
  contribution: number;
}

/** Competency average for one submitted review. */
export function competencyAverages(
  tpl: QuestionnaireTemplate,
  answers: Record<string, number>,
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const c of tpl.competencies) {
    const vals = c.questions
      .map((q) => answers[q.id])
      .filter((v): v is number => typeof v === "number");
    if (vals.length) out[c.id] = vals.reduce((s, v) => s + v, 0) / vals.length;
  }
  return out;
}

export interface Weights360 {
  reviewerWeights: Record<ReviewerType, number>;
  reviewerTypes: ReviewerType[];
  anonymous: { peer: boolean; report: boolean };
  minAnonymous: number;
}

export function compute360(
  tpl: QuestionnaireTemplate,
  cfg: Weights360,
  assignments: Assignment[],
): { score: number | null; groups: GroupResult[] } {
  const groups: GroupResult[] = cfg.reviewerTypes.map((type) => {
    const all = assignments.filter((a) => a.type === type && a.status !== "Declined");
    const done = all.filter((a) => a.status === "Submitted");
    const anon =
      (type === "peer" && cfg.anonymous.peer) || (type === "report" && cfg.anonymous.report);
    const min = anon ? cfg.minAnonymous : 1;
    const competency: Record<string, number> = {};
    for (const c of tpl.competencies) {
      const vals = done
        .map((a) => competencyAverages(tpl, a.answers)[c.id])
        .filter((v): v is number => typeof v === "number");
      if (vals.length) competency[c.id] = round2(vals.reduce((s, v) => s + v, 0) / vals.length);
    }
    const compVals = Object.values(competency);
    const score =
      done.length && compVals.length
        ? round2(compVals.reduce((s, v) => s + v, 0) / compVals.length)
        : null;
    let note: string | null = null;
    if (!all.length) note = type === "report" ? "No direct reports" : "No reviewers assigned";
    else if (done.length < min)
      note = anon
        ? `Fewer than ${min} responses, hidden to protect anonymity`
        : "Awaiting submission";
    return {
      type,
      assigned: all.length,
      submitted: done.length,
      counted: done.length >= min && score !== null,
      note,
      competency: done.length >= min ? competency : {},
      score: done.length >= min ? score : null,
      weight: cfg.reviewerWeights[type] ?? 0,
      effectiveWeight: 0,
      contribution: 0,
    };
  });
  const countedWeight = groups.filter((g) => g.counted).reduce((s, g) => s + g.weight, 0);
  if (countedWeight <= 0) return { score: null, groups };
  let total = 0;
  for (const g of groups) {
    if (!g.counted) continue;
    g.effectiveWeight = round2((g.weight / countedWeight) * 100);
    g.contribution = round2((g.score! * g.weight) / countedWeight);
    total += (g.score! * g.weight) / countedWeight;
  }
  return { score: round2(total), groups };
}

/** Competency average across every counted group, weighted like the 360 score. */
export function blendedCompetencies(
  groups: GroupResult[],
  tpl: QuestionnaireTemplate,
  excludeSelf = false,
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const c of tpl.competencies) {
    let s = 0;
    let w = 0;
    for (const g of groups) {
      if (!g.counted || (excludeSelf && g.type === "self")) continue;
      const v = g.competency[c.id];
      if (v === undefined) continue;
      s += v * g.weight;
      w += g.weight;
    }
    if (w > 0) out[c.id] = round2(s / w);
  }
  return out;
}

// ── Final score and bands ────────────────────────────────────────────────

export type BandKey = 1 | 2 | 3 | 4 | 5;

export interface Band {
  key: BandKey;
  label: string;
  short: string;
  min: number;
  max: number;
  color: string;
  tone: "danger" | "warning" | "info" | "success" | "plum";
}

export const BANDS: Band[] = [
  {
    key: 5,
    label: "Outstanding",
    short: "Outstanding",
    min: 4.2,
    max: 5,
    color: "#12805C",
    tone: "success",
  },
  {
    key: 4,
    label: "Exceeds expectations",
    short: "Exceeds",
    min: 3.4,
    max: 4.19,
    color: "#2A5DB0",
    tone: "info",
  },
  {
    key: 3,
    label: "Meets expectations",
    short: "Meets",
    min: 2.6,
    max: 3.39,
    color: "#652761",
    tone: "plum",
  },
  {
    key: 2,
    label: "Needs improvement",
    short: "Needs improvement",
    min: 1.8,
    max: 2.59,
    color: "#E0A100",
    tone: "warning",
  },
  {
    key: 1,
    label: "Unsatisfactory",
    short: "Unsatisfactory",
    min: 1,
    max: 1.79,
    color: "#C4320A",
    tone: "danger",
  },
];

export const bandByKey = (k: BandKey) => BANDS.find((b) => b.key === k)!;

export function bandOf(score: number): Band {
  return BANDS.find((b) => score >= b.min) ?? BANDS[BANDS.length - 1]!;
}

/** Target share of people per band, a forced bell curve used in calibration. */
export const DEFAULT_TARGET_DISTRIBUTION: Record<BandKey, number> = {
  5: 10,
  4: 20,
  3: 50,
  2: 15,
  1: 5,
};

export function finalScore(
  kpi: number | null,
  comp: number | null,
  weights: { kpi: number; competency: number },
): {
  score: number | null;
  kpiWeight: number;
  compWeight: number;
} {
  if (kpi === null && comp === null) return { score: null, kpiWeight: 0, compWeight: 0 };
  if (kpi === null) return { score: comp, kpiWeight: 0, compWeight: 100 };
  if (comp === null) return { score: null, kpiWeight: weights.kpi, compWeight: weights.competency };
  return {
    score: round2(
      (kpi * weights.kpi + comp * weights.competency) / (weights.kpi + weights.competency),
    ),
    kpiWeight: weights.kpi,
    compWeight: weights.competency,
  };
}

// ── Talent ───────────────────────────────────────────────────────────────

export type Level3 = 1 | 2 | 3;

export interface NineBox {
  id: string;
  /** performance column: 1 low … 3 high */
  perf: Level3;
  /** potential row: 1 low … 3 high */
  pot: Level3;
  name: string;
  description: string;
  action: string;
  tone: "success" | "info" | "plum" | "warning" | "danger" | "neutral";
}

export const NINE_BOXES: NineBox[] = [
  {
    id: "b-3-3",
    perf: 3,
    pot: 3,
    name: "Star",
    description: "High performance and high potential.",
    action: "Promote or give a stretch role; name as a successor.",
    tone: "success",
  },
  {
    id: "b-2-3",
    perf: 2,
    pot: 3,
    name: "High potential",
    description: "Solid results with room to grow fast.",
    action: "Accelerate with a development plan and new scope.",
    tone: "info",
  },
  {
    id: "b-1-3",
    perf: 1,
    pot: 3,
    name: "Rough diamond",
    description: "High potential that isn't showing in results yet.",
    action: "Check role fit, coach closely, review in 6 months.",
    tone: "warning",
  },
  {
    id: "b-3-2",
    perf: 3,
    pot: 2,
    name: "High performer",
    description: "Exceeds targets in the current role.",
    action: "Recognise and retain; broaden experience.",
    tone: "info",
  },
  {
    id: "b-2-2",
    perf: 2,
    pot: 2,
    name: "Core player",
    description: "Reliable contributor meeting expectations.",
    action: "Keep engaged; develop in role.",
    tone: "plum",
  },
  {
    id: "b-1-2",
    perf: 1,
    pot: 2,
    name: "Inconsistent performer",
    description: "Moderate potential, results below expectations.",
    action: "Set clear goals and coach; consider a PIP.",
    tone: "warning",
  },
  {
    id: "b-3-1",
    perf: 3,
    pot: 1,
    name: "Trusted professional",
    description: "Strong results; expert in the current role.",
    action: "Retain and use as a mentor for others.",
    tone: "plum",
  },
  {
    id: "b-2-1",
    perf: 2,
    pot: 1,
    name: "Effective employee",
    description: "Meets expectations with limited growth ambition.",
    action: "Maintain; keep skills current.",
    tone: "neutral",
  },
  {
    id: "b-1-1",
    perf: 1,
    pot: 1,
    name: "Under-performer",
    description: "Low performance and low potential.",
    action: "Start a performance improvement plan.",
    tone: "danger",
  },
];

export const boxOf = (perf: Level3, pot: Level3) =>
  NINE_BOXES.find((b) => b.perf === perf && b.pot === pot)!;
export const boxById = (id: string) => NINE_BOXES.find((b) => b.id === id);

/** Final score → 9-box performance column. */
export function perfLevel(score: number): Level3 {
  if (score >= 3.4) return 3;
  if (score >= 2.6) return 2;
  return 1;
}

export const PERF_AXIS_RULE =
  "Performance comes from the latest published final score: low below 2.60, moderate 2.60–3.39, high 3.40 and above.";
export const POTENTIAL_AXIS_RULE =
  "Potential is the manager's talent-review rating (learning agility, aspiration and ability to take on a bigger role), from 1 low to 3 high.";

export type Readiness = "Ready now" | "Ready in 1–2 years" | "Ready in 3+ years";
export const READINESS: Readiness[] = ["Ready now", "Ready in 1–2 years", "Ready in 3+ years"];

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function fmtScore(n: number | null | undefined): string {
  return n === null || n === undefined ? "-" : n.toFixed(2);
}
