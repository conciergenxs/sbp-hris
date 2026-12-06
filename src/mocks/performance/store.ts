/**
 * In-memory store for Performance: goals and check-ins, goal approval
 * requests, review cycles with their reviewer assignments, calibration,
 * 9-box placements, succession plans and development plans. Seeded
 * deterministically; mutations persist for the session.
 */
import { createRng, type Rng } from "@/mocks/rng";
import { addDays, at, day, parseYmd, today, ymd } from "@/mocks/dates";
import { employees, employeeById, people, type Employee } from "@/mocks/data/employees";
import { entities, levelById } from "@/mocks/data/company";
import type { InboxStatus, InboxStep } from "@/mocks/inbox";
import {
  achievementOf,
  bandOf,
  compute360,
  DEFAULT_SCALE,
  DEFAULT_TARGET_DISTRIBUTION,
  finalScore,
  fmtGoalValue,
  kpiScore,
  paceAchievement,
  round2,
  type Assignment,
  type AssignmentStatus,
  type BandKey,
  type Goal,
  type GoalLevel,
  type Level3,
  type QuestionnaireTemplate,
  type Readiness,
  type ReviewerType,
  type ScaleLevel,
} from "@/lib/api/performance-model";
import {
  CHECKIN_NOTES,
  COMPANY_GOALS,
  DEPT_GOALS,
  IMPROVEMENTS,
  POSITION_KPIS,
  SELF_IMPROVEMENTS,
  SELF_STRENGTHS,
  STRENGTHS,
  TEMPLATES,
  type KpiTpl,
} from "@/mocks/performance/catalog";

// ── Types ─────────────────────────────────────────────────────────────────

export type CycleStatus = "Draft" | "Scheduled" | "In progress" | "Calibration" | "Published";

export interface Participant {
  employeeId: string;
  /** Frozen KPI results when the cycle's period has closed. */
  kpiSnapshot:
    | {
        goalId: string;
        name: string;
        weight: number;
        achievement: number;
        targetText: string;
        actualText: string;
      }[]
    | null;
  calibration: {
    fromBand: BandKey;
    toBand: BandKey;
    reason: string;
    byId: string;
    at: string;
  } | null;
  acknowledgement: {
    status: "Pending" | "Acknowledged";
    at: string | null;
    comment: string | null;
  } | null;
  dueDate: string | null;
  recommendation: string | null;
}

export interface Cycle {
  id: string;
  name: string;
  purpose: "Performance review" | "Probation review";
  description: string;
  status: CycleStatus;
  rolling: boolean;
  periodStart: string;
  periodEnd: string;
  reviewStart: string;
  reviewEnd: string;
  timeline: { key: string; label: string; date: string }[];
  entityIds: string[];
  departmentIds: string[];
  templateId: string;
  scale: ScaleLevel[];
  weights: { kpi: number; competency: number };
  reviewerWeights: Record<ReviewerType, number>;
  reviewerTypes: ReviewerType[];
  anonymous: { peer: boolean; report: boolean };
  minAnonymous: number;
  maxPeers: number;
  reminders: { enabled: boolean; everyDays: number; beforeDueDays: number };
  targetDistribution: Record<BandKey, number>;
  participants: Participant[];
  createdAt: string;
  createdById: string;
  launchedAt: string | null;
  closedAt: string | null;
  publishedAt: string | null;
  activity: { at: string; text: string; byId: string }[];
}

export interface GoalRequest {
  id: string;
  goalId: string;
  kind: "New goal" | "Target change";
  requesterId: string;
  submittedAt: string;
  status: InboxStatus;
  steps: InboxStep[];
  fromTarget: number | null;
  toTarget: number | null;
  reason: string;
}

export interface NineBoxMove {
  employeeId: string;
  fromBoxId: string;
  toBoxId: string;
  reason: string;
  byId: string;
  at: string;
}

export interface SuccessionPlan {
  id: string;
  positionId: string;
  entityId: string;
  incumbentId: string | null;
  criticality: "High" | "Medium";
  vacancyRisk: "High" | "Medium" | "Low";
  candidates: { employeeId: string; readiness: Readiness; note: string; addedAt: string }[];
}

export type IdpActionStatus = "To do" | "In progress" | "Completed";

export interface Idp {
  id: string;
  employeeId: string;
  kind: "Development plan" | "Performance improvement plan";
  title: string;
  objective: string;
  focus: "Current role" | "Next role";
  startDate: string;
  endDate: string;
  ownerId: string;
  createdAt: string;
  actions: {
    id: string;
    category: "Training" | "Coaching" | "On-the-job" | "Self-learning" | "Mentoring";
    title: string;
    due: string;
    status: IdpActionStatus;
  }[];
}

// ── Helpers ───────────────────────────────────────────────────────────────

const Y = today().getFullYear();
const YS = `${Y}-01-01`;
const YE = `${Y}-12-31`;
const TODAY = day(0);
const rankOf = (e: Employee) => levelById(e.levelId)!.rank;
const entityCode = (entityId: string) => entityId.replace("ent-", "");
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
function gauss(r: Rng) {
  return (r.next() + r.next() + r.next() + r.next() - 2) * 1.73;
}

interface Latent {
  p: number;
  comp: number[];
  pot: Level3;
}
const latentCache = new Map<string, Latent>();
/** Each person's underlying performance level, strengths and potential. */
export function latent(id: string): Latent {
  const hit = latentCache.get(id);
  if (hit) return hit;
  const r = createRng(hash(id) ^ 0x5eed);
  const e = employeeById(id);
  const p = clamp(3.12 + gauss(r) * 0.55, 1.35, 4.85);
  const comp = Array.from({ length: 6 }, () => (r.next() - 0.5) * 1.1);
  const rank = e ? rankOf(e) : 7;
  const potRaw = 0.38 * (p - 3) + (rank <= 5 ? 0.3 : rank <= 7 ? 0.05 : -0.3) + gauss(r) * 0.55;
  const pot: Level3 = potRaw >= 0.45 ? 3 : potRaw >= -0.35 ? 2 : 1;
  const out = { p, comp, pot };
  latentCache.set(id, out);
  return out;
}

const active = () => employees.filter((e) => e.active);
const topOf = (list: Employee[]) =>
  [...list].sort((a, b) => rankOf(a) - rankOf(b) || a.id.localeCompare(b.id))[0];

// ── Goals ─────────────────────────────────────────────────────────────────

const rng = createRng(50_2026);
let gseq = 0;
const gid = () => `g-${String(++gseq).padStart(4, "0")}`;
let cseq = 0;
const cid = () => `ci-${String(++cseq).padStart(5, "0")}`;

function resolveTarget(t: KpiTpl, entityId: string, r: Rng): number {
  const by = t.targetBy?.[entityCode(entityId)];
  if (by !== undefined) return by;
  if (Array.isArray(t.target)) return r.step(t.target[0], t.target[1], t.target[2]);
  return t.target;
}

function roundActual(
  g: Pick<Goal, "unit" | "unitLabel" | "target" | "baseline">,
  v: number,
): number {
  if (g.unit === "idr") {
    const mag = Math.abs(g.target) >= 1e9 ? 1e7 : Math.abs(g.target) >= 1e6 ? 1e4 : 10;
    return Math.round(v / mag) * mag;
  }
  if (g.unit === "percent") return Math.round(v * 10) / 10;
  const intish =
    Number.isInteger(g.target) &&
    Number.isInteger(g.baseline ?? 0) &&
    g.unitLabel !== "x" &&
    Math.abs(g.target - (g.baseline ?? 0)) >= 3;
  return intish ? Math.round(v) : Math.round(v * 10) / 10;
}

/** The value that produces achievement `a` (raw, not pace-adjusted). */
function valueFor(g: Pick<Goal, "direction" | "baseline" | "target" | "unit">, a: number): number {
  const f = a / 100;
  let v: number;
  if (g.baseline === null)
    v = g.direction === "higher" ? g.target * f : g.target / Math.max(0.35, f);
  else if (g.direction === "higher") v = g.baseline + (g.target - g.baseline) * f;
  else v = g.baseline - (g.baseline - g.target) * f;
  if (g.unit === "percent" && g.direction === "higher") v = Math.min(100, v);
  return Math.max(0, v);
}

function shareOn(date: string) {
  const s = parseYmd(YS).getTime();
  const e = parseYmd(YE).getTime() + 86_400_000;
  return clamp((parseYmd(date).getTime() + 86_400_000 - s) / (e - s), 0.02, 1);
}

function makeGoal(
  t: KpiTpl,
  o: {
    level: GoalLevel;
    entityId: string;
    departmentId: string | null;
    ownerId: string;
    parentId: string | null;
    weight: number | null;
    p: number;
    r: Rng;
    managerId?: string | null;
  },
): Goal {
  const target = resolveTarget(t, o.entityId, o.r);
  const base = {
    unit: t.unit,
    unitLabel: t.unitLabel ?? "",
    direction: t.direction,
    baseline: t.baseline,
    target,
  };
  // Achievement against pace, driven by the owner's performance level.
  const a = clamp(98 + (o.p - 3.12) * 14 + gauss(o.r) * 11, 45, 140);
  const nowShare = shareOn(TODAY);
  const rawA = t.cumulative ? a * nowShare : a;
  const actual = roundActual(base as Goal, valueFor(base, rawA));
  const g: Goal = {
    id: gid(),
    level: o.level,
    name: t.name,
    description: t.description ?? "",
    category: t.category,
    entityId: o.entityId,
    departmentId: o.departmentId,
    ownerId: o.ownerId,
    parentId: o.parentId,
    ...base,
    actual,
    cumulative: !!t.cumulative,
    weight: o.weight,
    periodStart: YS,
    periodEnd: YE,
    approval: "approved",
    state: "active",
    createdAt: at(-330 + o.r.int(0, 25), 10, o.r.int(0, 59)),
    createdById: o.level === "individual" ? (o.managerId ?? o.ownerId) : people.hcManager().id,
    checkIns: [],
  };
  // Monthly check-ins over the last few months, converging on today's actual.
  const months = today().getMonth();
  const startM = Math.max(0, months - 4);
  const start = g.baseline ?? (g.direction === "higher" ? actual * 0.9 : actual * 1.15);
  const points: { date: string; value: number }[] = [];
  for (let m = startM; m < months; m++) {
    const date = ymd(new Date(Y, m + 1, 0));
    const share = shareOn(date);
    const frac = (m - startM + 1) / (months - startM + 1);
    let v = t.cumulative
      ? actual * (share / nowShare) * (1 + gauss(o.r) * 0.03)
      : start +
        (actual - start) * Math.pow(frac, 0.7) +
        gauss(o.r) * Math.abs(actual - start) * 0.08;
    v = roundActual(g, Math.max(0, g.unit === "percent" ? Math.min(100, v) : v));
    points.push({ date, value: v });
  }
  points.push({ date: day(-o.r.int(1, 12)), value: actual });
  g.checkIns = points.map((pt, i) => {
    const prog = achievementOf({ ...g, actual: pt.value }) / (t.cumulative ? shareOn(pt.date) : 1);
    const tone = prog >= 95 ? "good" : prog >= 80 ? "watch" : "bad";
    return {
      id: cid(),
      date: pt.date,
      value: pt.value,
      note: i === points.length - 1 || o.r.chance(0.7) ? o.r.pick(CHECKIN_NOTES[tone]) : "",
      byId: o.level === "individual" && o.managerId && o.r.chance(0.15) ? o.managerId : o.ownerId,
    };
  });
  return g;
}

function seedGoals(): Goal[] {
  const out: Goal[] = [];
  const list = active();
  const companyByKey = new Map<string, Goal>();
  // Company goals: the holding's goals are group-wide; subsidiaries cascade from them.
  for (const t of COMPANY_GOALS) {
    const ent = entities.find((x) => entityCode(x.id) === t.entityCode)!;
    const owner =
      t.entityCode === "sbp" ? people.ceo() : topOf(list.filter((e) => e.entityId === ent.id))!;
    const parent = t.parentKey ? companyByKey.get(t.parentKey) : undefined;
    const g = makeGoal(t, {
      level: "company",
      entityId: ent.id,
      departmentId: null,
      ownerId: owner.id,
      parentId: parent?.id ?? null,
      weight: null,
      p: 3.05 + rng.next() * 0.4,
      r: rng,
    });
    out.push(g);
    companyByKey.set(t.key, g);
  }
  // Department goals per company that has the department.
  const deptByKey = new Map<string, Goal>(); // `${entityId}|${key}`
  for (const [depId, tpls] of Object.entries(DEPT_GOALS)) {
    for (const ent of entities) {
      const members = list.filter((e) => e.entityId === ent.id && e.departmentId === depId);
      if (!members.length) continue;
      const head = topOf(members)!;
      for (const t of tpls) {
        const pk = t.parentBy?.[entityCode(ent.id)];
        if (!pk) continue;
        const parent = companyByKey.get(pk);
        const g = makeGoal(t, {
          level: "department",
          entityId: ent.id,
          departmentId: depId,
          ownerId: head.id,
          parentId: parent?.id ?? null,
          weight: null,
          p: latent(head.id).p * 0.5 + 1.6,
          r: rng,
        });
        out.push(g);
        deptByKey.set(`${ent.id}|${t.key}`, g);
      }
    }
  }
  // Individual KPIs.
  for (const e of list) {
    if (e.positionId === "pos-ceo") continue;
    const tpls = POSITION_KPIS[e.positionId];
    if (!tpls) continue;
    const L = latent(e.id);
    for (const t of tpls) {
      const parent = t.parent ? deptByKey.get(`${e.entityId}|${t.parent}`) : undefined;
      const g = makeGoal(t, {
        level: "individual",
        entityId: e.entityId,
        departmentId: e.departmentId,
        ownerId: e.id,
        parentId: parent?.id ?? null,
        weight: t.weight ?? 0,
        p: L.p,
        r: rng,
        managerId: e.managerId,
      });
      if (rng.chance(0.025)) g.state = "closed";
      out.push(g);
    }
  }
  return out;
}

// ── Templates and cycles ──────────────────────────────────────────────────

const tplById = (id: string) => TEMPLATES.find((t) => t.id === id)!;

let aseq = 0;
const aid = () => `as-${String(++aseq).padStart(5, "0")}`;

/** Suggested reviewers for one employee: self, line manager, peers, direct reports. */
export function suggestReviewers(
  e: Employee,
  types: ReviewerType[],
  maxPeers: number,
  r: Rng,
): { type: ReviewerType; reviewerId: string }[] {
  const out: { type: ReviewerType; reviewerId: string }[] = [];
  const list = active();
  if (types.includes("self")) out.push({ type: "self", reviewerId: e.id });
  const mgr = e.managerId ? employeeById(e.managerId) : undefined;
  if (types.includes("manager") && mgr?.active) out.push({ type: "manager", reviewerId: mgr.id });
  if (types.includes("peer") && maxPeers > 0) {
    const rank = rankOf(e);
    const ok = (x: Employee) =>
      x.id !== e.id &&
      x.id !== e.managerId &&
      x.managerId !== e.id &&
      Math.abs(rankOf(x) - rank) <= 1 &&
      rankOf(x) < 9;
    const sameTeam = list.filter(
      (x) => ok(x) && x.managerId === e.managerId && x.departmentId === e.departmentId,
    );
    const sameDept = list.filter(
      (x) =>
        ok(x) &&
        x.departmentId === e.departmentId &&
        x.entityId === e.entityId &&
        !sameTeam.includes(x),
    );
    const otherCo = list.filter(
      (x) => ok(x) && x.departmentId === e.departmentId && x.entityId !== e.entityId,
    );
    const sameSite = list.filter(
      (x) =>
        ok(x) &&
        x.branchId === e.branchId &&
        x.departmentId !== e.departmentId &&
        rankOf(x) === rank,
    );
    const pool = [
      ...r.shuffle(sameTeam),
      ...r.shuffle(sameDept),
      ...r.shuffle(otherCo).slice(0, 2),
      ...r.shuffle(sameSite),
    ];
    const seen = new Set<string>();
    for (const x of pool) {
      if (seen.size >= maxPeers) break;
      if (seen.has(x.id)) continue;
      seen.add(x.id);
      out.push({ type: "peer", reviewerId: x.id });
    }
  }
  if (types.includes("report")) {
    const reports = r.shuffle(list.filter((x) => x.managerId === e.id)).slice(0, 4);
    for (const x of reports) out.push({ type: "report", reviewerId: x.id });
  }
  return out;
}

const BIAS: Record<ReviewerType, number> = { self: 0.38, manager: 0, peer: 0.12, report: 0.22 };

function fillAnswers(a: Assignment, tpl: QuestionnaireTemplate, r: Rng, fraction = 1) {
  const L = latent(a.revieweeId);
  const reviewee = employeeById(a.revieweeId)!;
  const answers: Record<string, number> = {};
  const scored: { id: string; v: number }[] = [];
  tpl.competencies.forEach((c, ci) => {
    const base = L.p + (L.comp[ci] ?? 0) + BIAS[a.type];
    let sum = 0;
    c.questions.forEach((q, qi) => {
      if (fraction < 1 && (ci * 2 + qi) / (tpl.competencies.length * 2) >= fraction) return;
      const v = clamp(Math.round(base + gauss(r) * 0.42), 1, 5);
      answers[q.id] = v;
      sum += v;
    });
    scored.push({ id: c.id, v: sum });
  });
  a.answers = answers;
  if (fraction >= 1) {
    const sorted = [...scored].sort((x, y) => y.v - x.v);
    const first = reviewee.firstName;
    const fill = (s: string) => s.replace(/\{first\}/g, first);
    if (a.type === "self") {
      a.comments = { strengths: r.pick(SELF_STRENGTHS), improvements: r.pick(SELF_IMPROVEMENTS) };
    } else {
      a.comments = {
        strengths: fill(r.pick(STRENGTHS[sorted[0]!.id] ?? STRENGTHS.ownership!)),
        improvements: fill(
          r.pick(IMPROVEMENTS[sorted[sorted.length - 1]!.id] ?? IMPROVEMENTS.ownership!),
        ),
      };
    }
  }
}

export function newAssignment(
  cycleId: string,
  revieweeId: string,
  reviewerId: string,
  type: ReviewerType,
): Assignment {
  return {
    id: aid(),
    cycleId,
    revieweeId,
    reviewerId,
    type,
    status: "Not started",
    answers: {},
    comments: { strengths: "", improvements: "" },
    submittedAt: null,
    lastRemindedAt: null,
    remindCount: 0,
  };
}

function baseCycle(
  partial: Partial<Cycle> &
    Pick<
      Cycle,
      | "id"
      | "name"
      | "status"
      | "periodStart"
      | "periodEnd"
      | "reviewStart"
      | "reviewEnd"
      | "templateId"
    >,
): Cycle {
  return {
    purpose: "Performance review",
    description: "",
    rolling: false,
    timeline: [],
    entityIds: entities.map((e) => e.id),
    departmentIds: [],
    scale: DEFAULT_SCALE,
    weights: { kpi: 60, competency: 40 },
    reviewerWeights: { self: 10, manager: 50, peer: 20, report: 20 },
    reviewerTypes: ["self", "manager", "peer", "report"],
    anonymous: { peer: true, report: true },
    minAnonymous: 2,
    maxPeers: 3,
    reminders: { enabled: true, everyDays: 3, beforeDueDays: 2 },
    targetDistribution: { ...DEFAULT_TARGET_DISTRIBUTION },
    participants: [],
    createdAt: at(-60),
    createdById: people.hcManager().id,
    launchedAt: null,
    closedAt: null,
    publishedAt: null,
    activity: [],
    ...partial,
  };
}

export const participantOf = (employeeId: string, dueDate: string | null = null): Participant => ({
  employeeId,
  kpiSnapshot: null,
  calibration: null,
  acknowledgement: null,
  dueDate,
  recommendation: null,
});

// ── Engine ────────────────────────────────────────────────────────────────

export function goalsByOwner(): Map<string, Goal[]> {
  const m = new Map<string, Goal[]>();
  for (const g of store.goals) {
    if (g.level !== "individual") continue;
    const arr = m.get(g.ownerId);
    if (arr) arr.push(g);
    else m.set(g.ownerId, [g]);
  }
  return m;
}

export function kpiLinesFor(cycle: Cycle, p: Participant, ownerGoals?: Goal[]) {
  if (p.kpiSnapshot) return p.kpiSnapshot;
  const asOf = cycle.periodEnd < TODAY ? cycle.periodEnd : TODAY;
  const list = (
    ownerGoals ?? store.goals.filter((g) => g.level === "individual" && g.ownerId === p.employeeId)
  ).filter(
    (g) =>
      g.approval === "approved" &&
      (g.weight ?? 0) > 0 &&
      g.periodStart <= cycle.periodEnd &&
      g.periodEnd >= cycle.periodStart,
  );
  return list.map((g) => ({
    goalId: g.id,
    name: g.name,
    weight: g.weight ?? 0,
    achievement: round2(paceAchievement(g, asOf)),
    targetText: fmtGoalValue(g.unit, g.unitLabel, g.target),
    actualText: fmtGoalValue(g.unit, g.unitLabel, g.actual),
  }));
}

export function assignmentsByReviewee(cycleId: string): Map<string, Assignment[]> {
  const m = new Map<string, Assignment[]>();
  for (const a of store.assignments) {
    if (a.cycleId !== cycleId) continue;
    const arr = m.get(a.revieweeId);
    if (arr) arr.push(a);
    else m.set(a.revieweeId, [a]);
  }
  return m;
}

export function participantResult(
  cycle: Cycle,
  p: Participant,
  asg: Assignment[],
  ownerGoals?: Goal[],
) {
  const tpl = tplById(cycle.templateId);
  const kpi =
    cycle.weights.kpi > 0
      ? kpiScore(kpiLinesFor(cycle, p, ownerGoals))
      : { score: null, lines: [], totalWeight: 0 };
  const r360 = compute360(tpl, cycle, asg);
  const fin = finalScore(kpi.score, r360.score, cycle.weights);
  const band = fin.score !== null ? bandOf(fin.score) : null;
  const finalBand: BandKey | null = p.calibration ? p.calibration.toBand : band ? band.key : null;
  return { tpl, kpi, r360, fin, band, finalBand };
}

// ── Seed cycles ───────────────────────────────────────────────────────────

const crng = createRng(36_0_2026);

function reviewable(e: Employee, joinedBy: string) {
  const rank = rankOf(e);
  return (
    e.active &&
    e.positionId !== "pos-ceo" &&
    rank <= 8 &&
    (e.status === "Permanent" || e.status === "Contract") &&
    e.joinDate <= joinedBy
  );
}

function seedCycles(goals: Goal[]): { cycles: Cycle[]; assignments: Assignment[] } {
  const cycles: Cycle[] = [];
  const assignments: Assignment[] = [];
  const hc = people.hcManager().id;
  const tpl360 = tplById("tpl-360");

  // Mid-year: published and calibrated.
  const mid = baseCycle({
    id: "cyc-midyear",
    name: `Mid-year review ${Y}`,
    description:
      "Half-year check on KPI progress and SBP core competencies, with 360 feedback for staff and above.",
    status: "Published",
    periodStart: YS,
    periodEnd: `${Y}-06-30`,
    reviewStart: `${Y}-07-01`,
    reviewEnd: `${Y}-07-21`,
    templateId: "tpl-360",
    timeline: [
      { key: "nominate", label: "Peer nominations close", date: `${Y}-06-26` },
      { key: "self", label: "Self reviews due", date: `${Y}-07-07` },
      { key: "reviews", label: "Manager, peer and direct-report reviews due", date: `${Y}-07-21` },
      { key: "calibration", label: "Calibration meeting", date: `${Y}-07-28` },
      { key: "publish", label: "Results published", date: `${Y}-08-04` },
    ],
    createdAt: `${Y}-06-10T03:00:00.000Z`,
    launchedAt: `${Y}-07-01T01:00:00.000Z`,
    closedAt: `${Y}-07-22T09:00:00.000Z`,
    publishedAt: `${Y}-08-04T03:00:00.000Z`,
  });
  // Annual: reviews open now.
  const annual = baseCycle({
    id: "cyc-annual",
    name: `Annual review ${Y}`,
    description:
      "Year-end performance review: KPI results plus 360 competency feedback. Drives merit increase and bonus.",
    status: "In progress",
    periodStart: YS,
    periodEnd: YE,
    reviewStart: day(-12),
    reviewEnd: day(16),
    templateId: "tpl-360",
    timeline: [
      { key: "nominate", label: "Peer nominations close", date: day(-14) },
      { key: "self", label: "Self reviews due", date: day(2) },
      { key: "reviews", label: "Manager, peer and direct-report reviews due", date: day(16) },
      { key: "calibration", label: "Calibration meeting", date: day(23) },
      { key: "publish", label: "Results published", date: day(30) },
    ],
    createdAt: at(-28, 10),
    launchedAt: at(-12, 8),
  });
  const probation = baseCycle({
    id: "cyc-probation",
    name: "Probation review",
    purpose: "Probation review",
    description:
      "Rolling review for every new hire, due 7 days before the probation period ends. Manager decides on confirmation.",
    status: "In progress",
    rolling: true,
    periodStart: day(-120),
    periodEnd: day(120),
    reviewStart: day(-120),
    reviewEnd: day(120),
    templateId: "tpl-prob",
    weights: { kpi: 30, competency: 70 },
    reviewerWeights: { self: 20, manager: 80, peer: 0, report: 0 },
    reviewerTypes: ["self", "manager"],
    anonymous: { peer: false, report: false },
    maxPeers: 0,
    timeline: [
      { key: "self", label: "Self review due", date: "14 days before probation end" },
      { key: "reviews", label: "Manager review due", date: "7 days before probation end" },
      { key: "publish", label: "Decision shared with employee", date: "On probation end date" },
    ],
    createdAt: at(-200, 9),
    launchedAt: at(-200, 9),
  });
  const ops = baseCycle({
    id: "cyc-q4-ops",
    name: `Q4 ${Y} operator KPI review`,
    description:
      "Quarterly KPI review for production and warehouse operators, scored by the line leader.",
    status: "Scheduled",
    periodStart: `${Y}-10-01`,
    periodEnd: YE,
    reviewStart: `${Y + 1}-01-04`,
    reviewEnd: `${Y + 1}-01-15`,
    templateId: "tpl-ops",
    weights: { kpi: 70, competency: 30 },
    reviewerWeights: { self: 0, manager: 100, peer: 0, report: 0 },
    reviewerTypes: ["manager"],
    anonymous: { peer: false, report: false },
    maxPeers: 0,
    entityIds: ["ent-bka", "ent-bdn", "ent-btg", "ent-sbp"],
    departmentIds: ["dep-prod", "dep-wh"],
    timeline: [
      { key: "reviews", label: "Line leader reviews due", date: `${Y + 1}-01-15` },
      { key: "calibration", label: "Plant calibration", date: `${Y + 1}-01-20` },
      { key: "publish", label: "Results published", date: `${Y + 1}-01-25` },
    ],
    createdAt: at(-5, 14),
  });

  const midPeople = employees.filter((e) => reviewable(e, `${Y}-01-01`));
  const annualPeople = employees.filter((e) => reviewable(e, day(-90)));
  const probPeople = employees.filter(
    (e) => e.active && e.status === "Probation" && e.probationEnd,
  );
  const opsPeople = employees.filter(
    (e) => e.active && rankOf(e) === 9 && ["dep-prod", "dep-wh"].includes(e.departmentId),
  );

  const ownerGoals = new Map<string, Goal[]>();
  for (const g of goals)
    if (g.level === "individual")
      ownerGoals.set(g.ownerId, [...(ownerGoals.get(g.ownerId) ?? []), g]);

  // Mid-year participants with frozen KPI snapshot.
  for (const e of midPeople) {
    const L = latent(e.id);
    const p = participantOf(e.id);
    p.kpiSnapshot = (ownerGoals.get(e.id) ?? [])
      .filter((g) => (g.weight ?? 0) > 0 && g.approval === "approved")
      .map((g) => {
        const a = round2(clamp(100 + (L.p - 3) * 11 + gauss(crng) * 8, 50, 140));
        const share = g.cumulative ? 0.5 : 1;
        const tgt = g.cumulative ? g.target * 0.5 : g.target;
        return {
          goalId: g.id,
          name: g.name,
          weight: g.weight ?? 0,
          achievement: a,
          targetText: fmtGoalValue(
            g.unit,
            g.unitLabel,
            g.cumulative ? roundActual(g, tgt) : g.target,
          ),
          actualText: fmtGoalValue(g.unit, g.unitLabel, roundActual(g, valueFor(g, a * share))),
        };
      });
    mid.participants.push(p);
    for (const s of suggestReviewers(e, mid.reviewerTypes, mid.maxPeers, crng)) {
      const a = newAssignment(mid.id, e.id, s.reviewerId, s.type);
      if (crng.chance(0.965)) {
        fillAnswers(a, tpl360, crng);
        a.status = "Submitted";
        a.submittedAt = `${Y}-07-${String(crng.int(s.type === "self" ? 2 : 6, s.type === "self" ? 7 : 21)).padStart(2, "0")}T0${crng.int(1, 9)}:${crng.int(10, 59)}:00.000Z`;
      }
      assignments.push(a);
    }
  }

  // Annual participants: reviews in flight.
  const STATUS_MIX: Record<ReviewerType, [AssignmentStatus, number][]> = {
    self: [
      ["Submitted", 76],
      ["Draft", 10],
      ["Not started", 14],
    ],
    manager: [
      ["Submitted", 44],
      ["Draft", 18],
      ["Not started", 38],
    ],
    peer: [
      ["Submitted", 57],
      ["Draft", 12],
      ["Not started", 28],
      ["Declined", 3],
    ],
    report: [
      ["Submitted", 52],
      ["Draft", 10],
      ["Not started", 38],
    ],
  };
  for (const e of annualPeople) {
    annual.participants.push(participantOf(e.id));
    for (const s of suggestReviewers(e, annual.reviewerTypes, annual.maxPeers, crng)) {
      const a = newAssignment(annual.id, e.id, s.reviewerId, s.type);
      a.status = crng.weighted(STATUS_MIX[s.type]);
      if (a.status === "Submitted") {
        fillAnswers(a, tpl360, crng);
        a.submittedAt = at(-crng.int(0, 11), crng.int(8, 20), crng.int(0, 59));
      } else if (a.status === "Draft") {
        fillAnswers(a, tpl360, crng, 0.3 + crng.next() * 0.5);
      }
      if (a.status !== "Submitted" && a.status !== "Declined" && crng.chance(0.35)) {
        a.lastRemindedAt = at(-crng.int(1, 4), 9, 0);
        a.remindCount = crng.int(1, 2);
      }
      assignments.push(a);
    }
  }

  // Probation: rolling, due 7 days before probation end.
  const tplProb = tplById("tpl-prob");
  for (const e of probPeople) {
    const due = ymd(addDays(parseYmd(e.probationEnd!), -7));
    const p = participantOf(e.id, due);
    probation.participants.push(p);
    const closeToDue = due <= day(6);
    for (const s of suggestReviewers(e, probation.reviewerTypes, 0, crng)) {
      const a = newAssignment(probation.id, e.id, s.reviewerId, s.type);
      if (closeToDue && (s.type === "self" || crng.chance(0.75))) {
        fillAnswers(a, tplProb, crng);
        a.status = "Submitted";
        a.submittedAt = at(-crng.int(0, 6), crng.int(9, 17), crng.int(0, 59));
      } else if (due <= day(20) && crng.chance(0.4)) {
        fillAnswers(a, tplProb, crng, 0.5);
        a.status = "Draft";
      }
      assignments.push(a);
    }
  }

  // Q4 operators: scheduled; line leaders already assigned.
  for (const e of opsPeople) {
    ops.participants.push(participantOf(e.id));
    for (const s of suggestReviewers(e, ops.reviewerTypes, 0, crng))
      assignments.push(newAssignment(ops.id, e.id, s.reviewerId, s.type));
  }

  cycles.push(annual, mid, probation, ops);

  // Calibration on the mid-year cycle, and acknowledgements.
  const tmpStore = { goals, assignments };
  const byReviewee = new Map<string, Assignment[]>();
  for (const a of tmpStore.assignments)
    if (a.cycleId === mid.id)
      byReviewee.set(a.revieweeId, [...(byReviewee.get(a.revieweeId) ?? []), a]);
  const scored = mid.participants
    .map((p) => {
      const kpi = kpiScore(p.kpiSnapshot ?? []);
      const r = compute360(tpl360, mid, byReviewee.get(p.employeeId) ?? []);
      const f = finalScore(kpi.score, r.score, mid.weights);
      return { p, score: f.score };
    })
    .filter((x): x is { p: Participant; score: number } => x.score !== null);
  const at4 = scored.filter((x) => bandOf(x.score).key === 4).sort((a, b) => a.score - b.score);
  const at5 = scored.filter((x) => bandOf(x.score).key === 5).sort((a, b) => a.score - b.score);
  const at3 = scored.filter((x) => bandOf(x.score).key === 3).sort((a, b) => b.score - a.score);
  const at2 = scored.filter((x) => bandOf(x.score).key === 2).sort((a, b) => b.score - a.score);
  const calAt = `${Y}-07-28T07:30:00.000Z`;
  const down = [
    "Peer ratings were notably lenient; KPI achievement alone supports Meets expectations.",
    "Two of four KPIs were behind pace at the end of June. Aligned with other supervisors at this level.",
    "Strong 360 but output-vs-plan target missed in May and June. Moved to keep the curve consistent across sites.",
    "Rating inflated by self and peer scores; manager and KPI evidence point to Meets expectations.",
  ];
  const up = [
    "Led the Kapuk WMS go-live in May, which is not captured in the KPI set.",
    "Covered the QC supervisor role for three months on top of own targets.",
  ];
  at4
    .slice(0, 4)
    .forEach(
      (x, i) =>
        (x.p.calibration = { fromBand: 4, toBand: 3, reason: down[i]!, byId: hc, at: calAt }),
    );
  at5.slice(0, 1).forEach(
    (x) =>
      (x.p.calibration = {
        fromBand: 5,
        toBand: 4,
        reason:
          "Outstanding is reserved for the top 10% group-wide; ranked just below the cut-off in the calibration panel.",
        byId: people.dirOps().id,
        at: calAt,
      }),
  );
  at3
    .slice(0, 2)
    .forEach(
      (x, i) => (x.p.calibration = { fromBand: 3, toBand: 4, reason: up[i]!, byId: hc, at: calAt }),
    );
  at2.slice(0, 1).forEach(
    (x) =>
      (x.p.calibration = {
        fromBand: 2,
        toBand: 3,
        reason:
          "KPI miss driven by a supplier stoppage outside the employee's control (documented by PPIC).",
        byId: hc,
        at: calAt,
      }),
  );
  const ackComments = [
    "Thank you for the feedback. I agree with the development points.",
    "Agreed. I'd like support on the training plan for H2.",
    "I accept the result but think the June output numbers were affected by the machine breakdown.",
  ];
  for (const p of mid.participants) {
    const ok = crng.chance(0.88);
    p.acknowledgement = ok
      ? {
          status: "Acknowledged",
          at: `${Y}-08-${String(crng.int(4, 24)).padStart(2, "0")}T0${crng.int(1, 9)}:15:00.000Z`,
          comment: crng.chance(0.15) ? crng.pick(ackComments) : null,
        }
      : { status: "Pending", at: null, comment: null };
  }

  // Probation recommendations for submitted manager reviews.
  const probByReviewee = new Map<string, Assignment[]>();
  for (const a of assignments)
    if (a.cycleId === probation.id)
      probByReviewee.set(a.revieweeId, [...(probByReviewee.get(a.revieweeId) ?? []), a]);
  for (const p of probation.participants) {
    const asg = probByReviewee.get(p.employeeId) ?? [];
    if (!asg.some((a) => a.type === "manager" && a.status === "Submitted")) continue;
    const r = compute360(tplProb, probation, asg);
    p.recommendation =
      r.score === null
        ? null
        : r.score >= 2.6
          ? "Confirm employment"
          : r.score >= 2
            ? "Extend probation"
            : "End employment";
  }

  // Activity logs.
  mid.activity = [
    { at: mid.createdAt, text: "Cycle created", byId: hc },
    {
      at: mid.launchedAt!,
      text: `Reviews opened for ${mid.participants.length} employees`,
      byId: hc,
    },
    {
      at: `${Y}-07-15T02:00:00.000Z`,
      text: "Reminder sent to 64 reviewers with pending reviews",
      byId: hc,
    },
    { at: mid.closedAt!, text: "Reviews closed, calibration started", byId: hc },
    { at: calAt, text: "Calibration completed: 8 ratings adjusted", byId: hc },
    { at: mid.publishedAt!, text: "Results published to employees and managers", byId: hc },
  ];
  annual.activity = [
    { at: annual.createdAt, text: "Cycle created", byId: hc },
    {
      at: at(-20, 10),
      text: "Reviewer assignments confirmed (peers nominated by managers)",
      byId: hc,
    },
    {
      at: annual.launchedAt!,
      text: `Reviews opened for ${annual.participants.length} employees`,
      byId: hc,
    },
    { at: at(-4, 9), text: "Automatic reminder sent to reviewers with pending reviews", byId: hc },
  ];
  probation.activity = [
    {
      at: probation.createdAt,
      text: "Rolling cycle created: new hires join automatically",
      byId: hc,
    },
  ];
  ops.activity = [
    { at: ops.createdAt, text: "Cycle created", byId: hc },
    {
      at: at(-5, 14, 20),
      text: `Line leaders assigned for ${ops.participants.length} operators`,
      byId: hc,
    },
  ];

  return { cycles, assignments };
}

// ── Goal approval requests ────────────────────────────────────────────────

function seedRequests(goals: Goal[]): GoalRequest[] {
  const out: GoalRequest[] = [];
  const r = createRng(77_2026);
  const hc = people.hcManager().id;
  const list = active();
  const firstWith = (pos: string, n = 0, entityId?: string) =>
    list.filter(
      (e) => e.positionId === pos && (!entityId || e.entityId === entityId) && e.managerId,
    )[n];
  let rq = 0;
  const rid = () => `gr-${String(++rq).padStart(3, "0")}`;
  const goalOf = (ownerId: string, name: string) =>
    goals.find((g) => g.ownerId === ownerId && g.name === name && g.level === "individual");

  const newGoal = (e: Employee, t: KpiTpl, weight: number, approval: Goal["approval"]) => {
    // Make room for the new goal in the owner's weights.
    const mine = goals.filter(
      (g) => g.level === "individual" && g.ownerId === e.id && g.approval === "approved",
    );
    const biggest = [...mine].sort((a, b) => (b.weight ?? 0) - (a.weight ?? 0))[0];
    if (biggest && approval === "pending") biggest.weight = (biggest.weight ?? 0) - weight;
    const parentGoal = mine.find((g) => g.parentId)?.parentId ?? null;
    const g = makeGoal(t, {
      level: "individual",
      entityId: e.entityId,
      departmentId: e.departmentId,
      ownerId: e.id,
      parentId: parentGoal,
      weight,
      p: 3,
      r,
      managerId: e.managerId,
    });
    g.approval = approval;
    g.actual = g.baseline ?? 0;
    g.checkIns = [];
    g.createdById = e.id;
    goals.push(g);
    return g;
  };
  const steps = (
    e: Employee,
    s1: InboxStep["status"],
    s2: InboxStep["status"],
    when = 0,
    notes: [string?, string?] = [],
  ): InboxStep[] => [
    {
      approverId: e.managerId!,
      status: s1,
      actedAt: s1 === "waiting" ? undefined : at(when + 1, 10, 12),
      note: notes[0],
    },
    {
      approverId: hc,
      status: s2,
      actedAt: s2 === "waiting" ? undefined : at(when + 2, 14, 40),
      note: notes[1],
    },
  ];

  const pending: [Employee | undefined, KpiTpl, string, number, boolean][] = [
    [
      firstWith("pos-sales-exec", 1),
      {
        key: "x1",
        name: "Reactivate dormant wholesale accounts",
        unit: "number",
        unitLabel: "accounts",
        direction: "higher",
        baseline: null,
        target: 12,
        cumulative: true,
        category: "Customer",
      },
      "Asemka wholesale customers with no order in 6 months; agreed in the Q4 sales meeting.",
      -1,
      false,
    ],
    [
      firstWith("pos-ecom-spec", 0),
      {
        key: "x2",
        name: "TikTok Shop GMV",
        unit: "idr",
        direction: "higher",
        baseline: null,
        target: 4_800_000_000,
        cumulative: true,
        category: "Financial",
      },
      "New channel opened in September; adds a dedicated KPI for the TikTok Shop store.",
      0,
      true,
    ],
    [
      firstWith("pos-qc", 0, "ent-bka"),
      {
        key: "x3",
        name: "Inbound inspection coverage, plating chemicals",
        unit: "percent",
        direction: "higher",
        baseline: 60,
        target: 100,
        category: "Internal process",
      },
      "After the October nickel batch issue, every inbound chemical lot must be inspected.",
      -2,
      false,
    ],
    [
      firstWith("pos-merch", 0),
      {
        key: "x4",
        name: "Sell-through, Lebaran capsule collection",
        unit: "percent",
        direction: "higher",
        baseline: null,
        target: 70,
        category: "Financial",
      },
      "Capsule collection launches in February; tracks the first 8 weeks.",
      0,
      false,
    ],
  ];
  for (const [e, t, reason, when, firstApproved] of pending) {
    if (!e) continue;
    const g = newGoal(e, t, 10, "pending");
    out.push({
      id: rid(),
      goalId: g.id,
      kind: "New goal",
      requesterId: e.id,
      submittedAt: at(when - 1, 9 + r.int(0, 7), r.int(0, 59)),
      status: "pending",
      steps: steps(e, firstApproved ? "approved" : "waiting", "waiting", when - 1, [
        firstApproved ? "Agreed, aligned to the e-commerce GMV goal." : undefined,
      ]),
      fromTarget: null,
      toTarget: null,
      reason,
    });
    g.createdAt = out[out.length - 1]!.submittedAt;
  }
  const tc: [Employee | undefined, string, number, string][] = [
    [
      firstWith("pos-ecom-spec", 1),
      "Marketplace GMV",
      0.88,
      "Shopee fee change from August cut the campaign budget by 20%; target revised with the E-commerce Manager.",
    ],
    [
      firstWith("pos-line-lead", 0, "ent-bka"),
      "Line output vs plan",
      1.05,
      "Line 2 received a new stamping machine in October; raising the output plan accordingly.",
    ],
  ];
  for (const [e, name, factor, reason] of tc) {
    if (!e) continue;
    const g = goalOf(e.id, name);
    if (!g) continue;
    out.push({
      id: rid(),
      goalId: g.id,
      kind: "Target change",
      requesterId: e.id,
      submittedAt: at(-r.int(0, 2), 11, r.int(0, 59)),
      status: "pending",
      steps: steps(e, "waiting", "waiting"),
      fromTarget: g.target,
      toTarget: roundActual(g, g.target * factor),
      reason,
    });
  }
  // History: approved and rejected.
  const approvedNew = [
    firstWith("pos-designer", 0),
    firstWith("pos-wh-spv", 0),
    firstWith("pos-recruiter", 0),
    firstWith("pos-ppic", 0, "ent-btg"),
    firstWith("pos-ar", 0),
  ];
  approvedNew.forEach((e, i) => {
    if (!e) return;
    const g = goals.filter((x) => x.ownerId === e.id && x.level === "individual")[i % 2];
    if (!g) return;
    const when = -r.int(18, 45);
    out.push({
      id: rid(),
      goalId: g.id,
      kind: "New goal",
      requesterId: e.id,
      submittedAt: at(when, 9, 30),
      status: "approved",
      steps: steps(e, "approved", "approved", when, [
        "Aligned with the department KPI.",
        "Weights total 100%. Approved.",
      ]),
      fromTarget: null,
      toTarget: null,
      reason: "Annual KPI setting.",
    });
  });
  const content = firstWith("pos-content", 0);
  if (content) {
    const g = newGoal(
      content,
      {
        key: "x5",
        name: "Instagram followers",
        unit: "number",
        unitLabel: "followers",
        direction: "higher",
        baseline: 48_000,
        target: 80_000,
        category: "Customer",
      },
      10,
      "rejected",
    );
    out.push({
      id: rid(),
      goalId: g.id,
      kind: "New goal",
      requesterId: content.id,
      submittedAt: at(-21, 15, 5),
      status: "rejected",
      steps: steps(content, "rejected", "waiting", -21, [
        "Followers is a vanity metric. Engagement rate is already in your KPIs; let's keep the set focused.",
      ]),
      fromTarget: null,
      toTarget: null,
      reason: "Grow the brand account ahead of the Lebaran campaign.",
    });
  }
  const exec = firstWith("pos-sales-exec", 2);
  const execGoal = exec && goalOf(exec.id, "Net sales");
  if (exec && execGoal) {
    out.push({
      id: rid(),
      goalId: execGoal.id,
      kind: "Target change",
      requesterId: exec.id,
      submittedAt: at(-33, 10, 20),
      status: "rejected",
      steps: steps(exec, "approved", "rejected", -33, [
        "OK from my side given the lost account.",
        "Mid-year target reductions aren't accepted; the context will be considered in calibration.",
      ]),
      fromTarget: execGoal.target,
      toTarget: roundActual(execGoal, execGoal.target * 0.85),
      reason: "Lost the Mangga Dua key account in May.",
    });
  }
  return out;
}

// ── Talent ────────────────────────────────────────────────────────────────

function seedSuccession(): SuccessionPlan[] {
  const r = createRng(9_2026);
  const list = active();
  const defs: [
    string,
    string,
    SuccessionPlan["criticality"],
    SuccessionPlan["vacancyRisk"],
    string[],
  ][] = [
    ["pos-gm-plant", "ent-bka", "High", "Medium", ["dep-prod", "dep-ppic", "dep-qc"]],
    ["pos-prod-mgr", "ent-bka", "High", "High", ["dep-prod", "dep-ppic", "dep-qc"]],
    ["pos-wh-mgr", "ent-sbp", "High", "Medium", ["dep-wh", "dep-log"]],
    ["pos-sales-mgr", "ent-sbp", "High", "Low", ["dep-sales", "dep-ecom"]],
    ["pos-fin-mgr", "ent-sbp", "Medium", "Low", ["dep-fin"]],
    ["pos-hc-mgr", "ent-sbp", "Medium", "Low", ["dep-hc"]],
    ["pos-ecom-mgr", "ent-sbp", "Medium", "High", ["dep-ecom", "dep-mkt"]],
  ];
  const notes: Record<Readiness, string[]> = {
    "Ready now": [
      "Covered the role during the incumbent's leave this year.",
      "Already runs most of the team day to day.",
    ],
    "Ready in 1–2 years": [
      "Strong technical base; needs exposure to budgeting.",
      "Needs people-management experience at a larger scale.",
      "Good results; should lead a cross-department project first.",
    ],
    "Ready in 3+ years": [
      "High potential; build depth in the function first.",
      "Needs a rotation outside the current department.",
    ],
  };
  const used = new Set<string>();
  return defs.map(([pos, ent, crit, risk, deps], i) => {
    const incumbent =
      list.find((e) => e.positionId === pos && e.entityId === ent) ??
      list.find((e) => e.positionId === pos) ??
      null;
    const incRank = incumbent ? rankOf(incumbent) : 3;
    const fit = (e: Employee) =>
      latent(e.id).p + latent(e.id).pot * 0.5 - (rankOf(e) - incRank) * 0.35;
    const pool = list
      .filter(
        (e) =>
          deps.includes(e.departmentId) &&
          e.id !== incumbent?.id &&
          !used.has(e.id) &&
          rankOf(e) > incRank &&
          rankOf(e) <= incRank + 3,
      )
      .sort((a, b) => fit(b) - fit(a));
    // The plant GM's natural successor is the production manager of the same plant.
    const direct =
      pos === "pos-gm-plant"
        ? list.filter(
            (e) => e.positionId === "pos-prod-mgr" && e.entityId === ent && !used.has(e.id),
          )
        : [];
    const picked = [...direct, ...pool.filter((e) => !direct.includes(e))].slice(
      0,
      i % 3 === 2 ? 2 : 3,
    );
    for (const e of picked) used.add(e.id);
    return {
      id: `sp-${i + 1}`,
      positionId: pos,
      entityId: incumbent?.entityId ?? ent,
      incumbentId: incumbent?.id ?? null,
      criticality: crit,
      vacancyRisk: risk,
      candidates: picked.map((e, j) => {
        const gap = rankOf(e) - incRank;
        const readiness: Readiness =
          direct.includes(e) ||
          (gap <= 1 && latent(e.id).p >= 3.1) ||
          (gap <= 2 && latent(e.id).p >= 3.45)
            ? "Ready now"
            : gap <= 2
              ? "Ready in 1–2 years"
              : "Ready in 3+ years";
        const cross = incumbent && e.entityId !== incumbent.entityId;
        return {
          employeeId: e.id,
          readiness,
          note: cross
            ? "Works in another SBP company; would need a transfer."
            : j === 0 || r.chance(0.6)
              ? r.pick(notes[readiness])
              : "",
          addedAt: at(-r.int(40, 160)),
        };
      }),
    };
  });
}

function seedIdps(cycles: Cycle[], assignments: Assignment[], goals: Goal[]): Idp[] {
  const r = createRng(11_2026);
  const mid = cycles.find((c) => c.id === "cyc-midyear")!;
  const byRev = new Map<string, Assignment[]>();
  for (const a of assignments)
    if (a.cycleId === mid.id) byRev.set(a.revieweeId, [...(byRev.get(a.revieweeId) ?? []), a]);
  const tpl = tplById(mid.templateId);
  const scored = mid.participants
    .map((p) => {
      const kpi = kpiScore(p.kpiSnapshot ?? []);
      const res = compute360(tpl, mid, byRev.get(p.employeeId) ?? []);
      const f = finalScore(kpi.score, res.score, mid.weights);
      const band = p.calibration
        ? p.calibration.toBand
        : f.score !== null
          ? bandOf(f.score).key
          : 3;
      return { id: p.employeeId, score: f.score ?? 3, band };
    })
    .sort((a, b) => b.score - a.score);
  const stars = scored.filter((s) => latent(s.id).pot === 3 && s.band >= 4).slice(0, 6);
  const lows = scored.filter((s) => s.band <= 2).slice(-4);
  const out: Idp[] = [];
  let n = 0;
  const devTitles = [
    ["Next-role readiness: people leadership", "Prepare to lead a larger team within 18 months."],
    [
      "Commercial acumen for operations leaders",
      "Understand margin, pricing and customer economics to make better trade-offs.",
    ],
    ["Lean manufacturing practitioner", "Lead two kaizen projects with measurable savings."],
    [
      "Cross-company exposure",
      "Build relationships and process knowledge across BKA, BDN and BTG.",
    ],
    ["Data-driven decision making", "Use ERP and BI data to run weekly performance reviews."],
    [
      "Stakeholder management",
      "Present confidently to directors and handle escalations independently.",
    ],
  ];
  const devActions: Idp["actions"][number]["category"][] = [
    "Training",
    "Coaching",
    "On-the-job",
    "Mentoring",
    "Self-learning",
  ];
  const devActionTitles = [
    "Complete the SBP first-time manager programme",
    "Monthly coaching with the department head",
    "Lead the Q1 cost-reduction project",
    "Shadow the plant GM in supplier and customer meetings",
    "Read 'The Toyota Way' and present takeaways to the team",
    "Rotate two weeks to the Cikarang plant",
    "Lean Six Sigma Yellow Belt certification",
    "Present the monthly KPI review to directors",
  ];
  for (const s of stars) {
    const e = employeeById(s.id)!;
    const [title, objective] = devTitles[n % devTitles.length]!;
    const start = day(-r.int(60, 120));
    out.push({
      id: `idp-${++n}`,
      employeeId: e.id,
      kind: "Development plan",
      title: title!,
      objective: objective!,
      focus: "Next role",
      startDate: start,
      endDate: day(r.int(120, 300)),
      ownerId: e.managerId ?? people.hcManager().id,
      createdAt: at(-r.int(60, 120)),
      actions: r
        .shuffle(devActionTitles)
        .slice(0, 4)
        .map((t, i) => ({
          id: `ia-${n}-${i}`,
          category: devActions[i % devActions.length]!,
          title: t,
          due: day(r.int(-40, 200)),
          status: r.weighted([
            ["Completed", 30],
            ["In progress", 45],
            ["To do", 25],
          ] as const),
        })),
    });
  }
  for (const s of lows) {
    const e = employeeById(s.id)!;
    const weakest = goals
      .filter((g) => g.ownerId === e.id && g.level === "individual")
      .sort((a, b) => achievementOf(a) - achievementOf(b))[0];
    out.push({
      id: `idp-${++n}`,
      employeeId: e.id,
      kind: "Performance improvement plan",
      title: "Performance improvement plan (90 days)",
      objective: `Bring ${weakest ? weakest.name.toLowerCase() : "KPI results"} back to target and meet expectations on core competencies by the annual review.`,
      focus: "Current role",
      startDate: day(-r.int(30, 80)),
      endDate: day(r.int(10, 40)),
      ownerId: e.managerId ?? people.hcManager().id,
      createdAt: at(-r.int(30, 80)),
      actions: [
        {
          id: `ia-${n}-0`,
          category: "Coaching",
          title: "Weekly one-to-one with the manager on KPI progress",
          due: day(r.int(10, 40)),
          status: "In progress",
        },
        {
          id: `ia-${n}-1`,
          category: "Training",
          title: "Refresher training on SOPs and quality standards",
          due: day(-r.int(5, 20)),
          status: "Completed",
        },
        {
          id: `ia-${n}-2`,
          category: "On-the-job",
          title: weakest
            ? `Reach ${fmtGoalValue(weakest.unit, weakest.unitLabel, weakest.target)} on ${weakest.name.toLowerCase()}`
            : "Hit monthly KPI targets for 2 consecutive months",
          due: day(r.int(20, 40)),
          status: "To do",
        },
      ],
    });
  }
  return out;
}

// ── The store ─────────────────────────────────────────────────────────────

const goals = seedGoals();
const requests = seedRequests(goals);
const { cycles, assignments } = seedCycles(goals);

export const store = {
  goals,
  requests,
  templates: TEMPLATES,
  cycles,
  assignments,
  nineBoxMoves: [] as NineBoxMove[],
  succession: seedSuccession(),
  idps: [] as Idp[],
  remindersSent: 0,
};
store.idps = seedIdps(cycles, assignments, goals);

// A few KPI sets that still need rebalancing (weights must total 100%).
(() => {
  const r = createRng(404);
  const owners = r
    .shuffle(
      employees.filter(
        (e) => e.active && rankOf(e) >= 6 && rankOf(e) <= 8 && e.departmentId !== "dep-prod",
      ),
    )
    .slice(0, 4);
  owners.forEach((e, i) => {
    const mine = goals.filter(
      (g) => g.level === "individual" && g.ownerId === e.id && g.approval === "approved",
    );
    const g = mine[mine.length - 1];
    if (g && (g.weight ?? 0) > 15) g.weight = (g.weight ?? 0) + (i === 3 ? 10 : -10);
  });
})();

// Two 9-box adjustments made after the talent review.
(() => {
  const mid = cycles.find((c) => c.id === "cyc-midyear")!;
  const ids = mid.participants.map((p) => p.employeeId).filter((id) => latent(id).pot === 2);
  const hc = people.hcManager().id;
  if (ids[3])
    store.nineBoxMoves.push({
      employeeId: ids[3],
      fromBoxId: "",
      toBoxId: "b-2-3",
      reason:
        "Volunteered to lead the ERP inventory module rollout; strong learning agility shown.",
      byId: hc,
      at: at(-45, 11),
    });
  const low = [...ids].sort((a, b) => latent(a).p - latent(b).p).filter((id) => latent(id).p < 2.6);
  if (low[0])
    store.nineBoxMoves.push({
      employeeId: low[0],
      fromBoxId: "",
      toBoxId: "b-1-3",
      reason:
        "Moved into a new role in March; strong assessment-centre result. Results expected to follow with coaching.",
      byId: hc,
      at: at(-52, 10),
    });
  if (low[1])
    store.nineBoxMoves.push({
      employeeId: low[1],
      fromBoxId: "",
      toBoxId: "b-1-3",
      reason:
        "Fast learner held back by an unclear role split with PPIC; scope clarified in September.",
      byId: hc,
      at: at(-30, 16),
    });
  if (ids[11])
    store.nineBoxMoves.push({
      employeeId: ids[11],
      fromBoxId: "",
      toBoxId: "b-2-1",
      reason: "Declined the supervisor opening twice; prefers to stay a specialist.",
      byId: hc,
      at: at(-38, 15),
    });
})();

export { tplById, TODAY, Y, rankOf };
