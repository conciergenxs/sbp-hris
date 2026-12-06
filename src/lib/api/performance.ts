/**
 * Performance API: goals & KPIs, review cycles (360), calibration, talent
 * mapping and reporting. Every call resolves through mockRequest against
 * the module store in src/mocks/performance.
 */
import { fail, mockRequest, must, newId } from "@/mocks/runtime";
import { at, day } from "@/mocks/dates";
import { employeeById, employees, people, type Employee } from "@/mocks/data/employees";
import { departmentById, departments, entities, entityById, levelById } from "@/mocks/data/company";
import { createRng } from "@/mocks/rng";
import {
  assignmentsByReviewee,
  goalsByOwner,
  latent,
  newAssignment,
  participantOf,
  participantResult,
  rankOf,
  store,
  suggestReviewers,
  tplById,
  TODAY,
  type Cycle,
  type CycleStatus,
  type GoalRequest,
  type Idp,
  type IdpActionStatus,
  type NineBoxMove,
  type Participant,
  type SuccessionPlan,
} from "@/mocks/performance/store";
import { decideGoalRequest } from "@/mocks/performance/inbox";
import {
  achievementOf,
  bandByKey,
  bandOf,
  blendedCompetencies,
  boxById,
  boxOf,
  competencyAverages,
  fmtGoalValue,
  healthOf,
  NINE_BOXES,
  paceAchievement,
  REVIEWER_SINGULAR,
  REVIEWER_TYPES,
  round2,
  type Assignment,
  type AssignmentStatus,
  type BandKey,
  type CheckIn,
  type Direction,
  type Goal,
  type GoalCategory,
  type GoalHealth,
  type GoalLevel,
  type GoalUnit,
  type Level3,
  type QuestionnaireTemplate,
  type Readiness,
  type ReviewerType,
  type ScaleLevel,
} from "@/lib/api/performance-model";

export * from "@/lib/api/performance-model";
export type {
  Cycle,
  CycleStatus,
  GoalRequest,
  Idp,
  IdpActionStatus,
  NineBoxMove,
  Participant,
  SuccessionPlan,
};

// ── Scope ─────────────────────────────────────────────────────────────────

export interface PerfScope {
  entityIds: string[];
  /** Manager scope: ids in the reporting tree (and self); null = no team limit. */
  teamIds: string[] | null;
}

function scopeTest(scope: PerfScope) {
  const ents = new Set(scope.entityIds);
  const team = scope.teamIds ? new Set(scope.teamIds) : null;
  return (employeeId: string) => {
    const e = employeeById(employeeId);
    return !!e && ents.has(e.entityId) && (!team || team.has(e.id));
  };
}

const deptName = (id: string | null) => (id ? (departmentById(id)?.name ?? "-") : "-");

// ── Goals ─────────────────────────────────────────────────────────────────

export interface GoalRow extends Omit<Goal, "checkIns"> {
  achievement: number;
  paceAchievement: number;
  health: GoalHealth | null;
  checkInCount: number;
  lastCheckIn: CheckIn | null;
  childCount: number;
  pendingRequest: { id: string; kind: GoalRequest["kind"]; toTarget: number | null } | null;
}

function goalRow(g: Goal, childCounts?: Map<string, number>): GoalRow {
  const { checkIns, ...rest } = g;
  const sorted = [...checkIns].sort((a, b) => b.date.localeCompare(a.date));
  const pace = paceAchievement(g, TODAY);
  const req = store.requests.find((r) => r.goalId === g.id && r.status === "pending");
  return {
    ...rest,
    achievement: round2(achievementOf(g)),
    paceAchievement: round2(pace),
    health: g.approval === "approved" && g.state === "active" ? healthOf(pace) : null,
    checkInCount: checkIns.length,
    lastCheckIn: sorted[0] ?? null,
    childCount: childCounts?.get(g.id) ?? store.goals.filter((c) => c.parentId === g.id).length,
    pendingRequest: req ? { id: req.id, kind: req.kind, toTarget: req.toTarget } : null,
  };
}

function goalVisible(scope: PerfScope) {
  const ents = new Set(scope.entityIds);
  const test = scopeTest(scope);
  return (g: Goal) => (g.level === "individual" ? test(g.ownerId) : ents.has(g.entityId));
}

export function listGoals(scope: PerfScope): Promise<GoalRow[]> {
  return mockRequest(() => {
    const vis = goalVisible(scope);
    const childCounts = new Map<string, number>();
    for (const g of store.goals)
      if (g.parentId) childCounts.set(g.parentId, (childCounts.get(g.parentId) ?? 0) + 1);
    return store.goals.filter(vis).map((g) => goalRow(g, childCounts));
  });
}

export interface GoalDetail extends GoalRow {
  checkIns: CheckIn[];
  parent: GoalRow | null;
  children: GoalRow[];
  requests: GoalRequest[];
  ownerWeightTotal: number;
}

export function getGoal(id: string): Promise<GoalDetail> {
  return mockRequest(() => {
    const g = must(
      store.goals.find((x) => x.id === id),
      "Goal",
    );
    const parent = g.parentId ? store.goals.find((x) => x.id === g.parentId) : undefined;
    return {
      ...goalRow(g),
      checkIns: [...g.checkIns].sort(
        (a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id),
      ),
      parent: parent ? goalRow(parent) : null,
      children: store.goals.filter((c) => c.parentId === g.id).map((c) => goalRow(c)),
      requests: store.requests
        .filter((r) => r.goalId === g.id)
        .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt)),
      ownerWeightTotal: g.level === "individual" ? weightTotal(g.ownerId) : 0,
    };
  });
}

function weightTotal(ownerId: string, includePending = true) {
  return store.goals
    .filter(
      (g) =>
        g.level === "individual" &&
        g.ownerId === ownerId &&
        (g.approval === "approved" || (includePending && g.approval === "pending")),
    )
    .reduce((s, g) => s + (g.weight ?? 0), 0);
}

export function ownerWeights(ownerId: string): Promise<{
  approved: number;
  pending: number;
  goals: { id: string; name: string; weight: number; approval: Goal["approval"] }[];
}> {
  return mockRequest(() => {
    const mine = store.goals.filter(
      (g) => g.level === "individual" && g.ownerId === ownerId && g.approval !== "rejected",
    );
    return {
      approved: mine
        .filter((g) => g.approval === "approved")
        .reduce((s, g) => s + (g.weight ?? 0), 0),
      pending: mine
        .filter((g) => g.approval === "pending")
        .reduce((s, g) => s + (g.weight ?? 0), 0),
      goals: mine.map((g) => ({
        id: g.id,
        name: g.name,
        weight: g.weight ?? 0,
        approval: g.approval,
      })),
    };
  });
}

export interface NewGoalInput {
  level: GoalLevel;
  name: string;
  description: string;
  category: GoalCategory;
  entityId: string;
  departmentId: string | null;
  ownerId: string;
  parentId: string | null;
  unit: GoalUnit;
  unitLabel: string;
  direction: Direction;
  baseline: number | null;
  target: number;
  cumulative: boolean;
  weight: number | null;
  periodStart: string;
  periodEnd: string;
}

export function createGoal(
  input: NewGoalInput,
  actorId: string,
): Promise<{ goal: GoalRow; pendingApproval: boolean }> {
  return mockRequest(() => {
    if (!input.name.trim()) fail("Enter a goal name.");
    if (!Number.isFinite(input.target)) fail("Enter a target value.");
    if (input.periodEnd <= input.periodStart) fail("The end date must be after the start date.");
    if (input.baseline !== null) {
      if (input.direction === "higher" && input.target <= input.baseline)
        fail("For a higher-is-better KPI the target must be above the baseline.");
      if (input.direction === "lower" && input.target >= input.baseline)
        fail("For a lower-is-better KPI the target must be below the baseline.");
    }
    const owner = must(employeeById(input.ownerId), "Goal owner");
    if (input.level === "individual") {
      const wgt = input.weight ?? 0;
      if (wgt <= 0 || wgt > 100) fail("Weight must be between 1% and 100%.");
      const total = weightTotal(owner.id) + wgt;
      if (total > 100)
        fail(
          `${owner.fullName}'s KPI weights would total ${total}%. Lower another KPI's weight first; the maximum is 100%.`,
        );
    }
    const g: Goal = {
      id: newId("g"),
      ...input,
      name: input.name.trim(),
      entityId: input.level === "individual" ? owner.entityId : input.entityId,
      departmentId: input.level === "individual" ? owner.departmentId : input.departmentId,
      weight: input.level === "individual" ? input.weight : null,
      actual: input.baseline ?? 0,
      approval: input.level === "individual" ? "pending" : "approved",
      state: "active",
      createdAt: new Date().toISOString(),
      createdById: actorId,
      checkIns: [],
    };
    store.goals.push(g);
    if (g.approval === "pending") {
      store.requests.push({
        id: newId("gr"),
        goalId: g.id,
        kind: "New goal",
        requesterId: owner.id,
        submittedAt: new Date().toISOString(),
        status: "pending",
        steps: [
          { approverId: owner.managerId ?? people.hcManager().id, status: "waiting" },
          { approverId: people.hcManager().id, status: "waiting" },
        ],
        fromTarget: null,
        toTarget: null,
        reason: input.description.trim() || "New KPI for the current period.",
      });
    }
    return { goal: goalRow(g), pendingApproval: g.approval === "pending" };
  });
}

export function checkInGoal(
  goalId: string,
  input: { value: number; note: string; date: string },
  actorId: string,
): Promise<GoalRow> {
  return mockRequest(() => {
    const g = must(
      store.goals.find((x) => x.id === goalId),
      "Goal",
    );
    if (g.state === "closed") fail("This goal is closed. Reopen it to record a check-in.");
    if (g.approval !== "approved") fail("Check-ins open once the goal is approved.");
    if (!Number.isFinite(input.value) || input.value < 0) fail("Enter the current value.");
    if (input.date > TODAY) fail("The check-in date can't be in the future.");
    g.checkIns.push({
      id: newId("ci"),
      date: input.date,
      value: input.value,
      note: input.note.trim(),
      byId: actorId,
    });
    const latest = [...g.checkIns].sort(
      (a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id),
    )[0]!;
    g.actual = latest.value;
    return goalRow(g);
  });
}

export function setGoalState(goalId: string, state: Goal["state"]): Promise<void> {
  return mockRequest(() => {
    const g = must(
      store.goals.find((x) => x.id === goalId),
      "Goal",
    );
    g.state = state;
  });
}

export function deleteGoal(goalId: string): Promise<void> {
  return mockRequest(() => {
    const g = must(
      store.goals.find((x) => x.id === goalId),
      "Goal",
    );
    const kids = store.goals.filter((c) => c.parentId === g.id).length;
    if (kids)
      fail(
        `${kids} goal${kids > 1 ? "s are" : " is"} aligned to this goal. Realign or delete ${kids > 1 ? "them" : "it"} first.`,
      );
    store.goals.splice(store.goals.indexOf(g), 1);
    store.requests = store.requests.filter((r) => r.goalId !== g.id);
  });
}

export function requestTargetChange(
  goalId: string,
  toTarget: number,
  reason: string,
  actorId: string,
): Promise<void> {
  return mockRequest(() => {
    const g = must(
      store.goals.find((x) => x.id === goalId),
      "Goal",
    );
    if (!Number.isFinite(toTarget)) fail("Enter the new target.");
    if (toTarget === g.target) fail("The new target is the same as the current one.");
    if (!reason.trim()) fail("Explain why the target should change.");
    if (store.requests.some((r) => r.goalId === g.id && r.status === "pending"))
      fail("This goal already has a request waiting for approval.");
    if (g.level !== "individual") {
      g.target = toTarget;
      return;
    }
    const owner = employeeById(g.ownerId)!;
    store.requests.push({
      id: newId("gr"),
      goalId: g.id,
      kind: "Target change",
      requesterId: owner.id,
      submittedAt: new Date().toISOString(),
      status: "pending",
      steps: [
        { approverId: owner.managerId ?? people.hcManager().id, status: "waiting" },
        { approverId: people.hcManager().id, status: "waiting" },
      ],
      fromTarget: g.target,
      toTarget,
      reason: reason.trim(),
    });
    void actorId;
  });
}

export function decideGoal(
  requestId: string,
  decision: "approved" | "rejected",
  approverId: string,
  note?: string,
): Promise<void> {
  return mockRequest(() => {
    if (decision === "rejected" && !note?.trim()) fail("Add a note explaining the rejection.");
    decideGoalRequest(requestId, approverId, decision, note);
  });
}

export interface GoalRequestRow extends GoalRequest {
  goal: GoalRow;
}

export function listGoalRequests(scope: PerfScope): Promise<GoalRequestRow[]> {
  return mockRequest(() => {
    const test = scopeTest(scope);
    return store.requests
      .filter((r) => test(r.requesterId))
      .map((r) => {
        const g = store.goals.find((x) => x.id === r.goalId);
        return g ? { ...r, goal: goalRow(g) } : null;
      })
      .filter((x): x is GoalRequestRow => x !== null)
      .sort(
        (a, b) =>
          (a.status === "pending" ? 0 : 1) - (b.status === "pending" ? 0 : 1) ||
          b.submittedAt.localeCompare(a.submittedAt),
      );
  });
}

// ── Templates ─────────────────────────────────────────────────────────────

export function listTemplates(): Promise<QuestionnaireTemplate[]> {
  return mockRequest(() => store.templates);
}

// ── Cycles ────────────────────────────────────────────────────────────────

export interface CycleSummary {
  id: string;
  name: string;
  purpose: Cycle["purpose"];
  description: string;
  status: CycleStatus;
  rolling: boolean;
  periodStart: string;
  periodEnd: string;
  reviewStart: string;
  reviewEnd: string;
  templateName: string;
  weights: Cycle["weights"];
  reviewerTypes: ReviewerType[];
  participants: number;
  reviewsTotal: number;
  reviewsSubmitted: number;
  completion: number;
  nextMilestone: { label: string; date: string } | null;
  publishedAt: string | null;
  acknowledged: number;
}

function summarize(c: Cycle, test: (id: string) => boolean): CycleSummary {
  const ids = new Set(c.participants.map((p) => p.employeeId).filter(test));
  const asg = store.assignments.filter(
    (a) => a.cycleId === c.id && ids.has(a.revieweeId) && a.status !== "Declined",
  );
  const submitted = asg.filter((a) => a.status === "Submitted").length;
  const next =
    c.timeline.find((t) => /^\d{4}-\d{2}-\d{2}$/.test(t.date) && t.date >= TODAY) ?? null;
  return {
    id: c.id,
    name: c.name,
    purpose: c.purpose,
    description: c.description,
    status: c.status,
    rolling: c.rolling,
    periodStart: c.periodStart,
    periodEnd: c.periodEnd,
    reviewStart: c.reviewStart,
    reviewEnd: c.reviewEnd,
    templateName: tplById(c.templateId).name,
    weights: c.weights,
    reviewerTypes: c.reviewerTypes,
    participants: ids.size,
    reviewsTotal: asg.length,
    reviewsSubmitted: submitted,
    completion: asg.length ? round2((submitted / asg.length) * 100) : 0,
    nextMilestone: next ? { label: next.label, date: next.date } : null,
    publishedAt: c.publishedAt,
    acknowledged: c.participants.filter(
      (p) => ids.has(p.employeeId) && p.acknowledgement?.status === "Acknowledged",
    ).length,
  };
}

export function listCycles(scope: PerfScope): Promise<CycleSummary[]> {
  return mockRequest(() => {
    const test = scopeTest(scope);
    return store.cycles.map((c) => summarize(c, test));
  });
}

export interface ParticipantRow {
  employeeId: string;
  entityId: string;
  departmentId: string;
  reviews: Record<ReviewerType, { total: number; submitted: number }>;
  submitted: number;
  total: number;
  kpiScore: number | null;
  competencyScore: number | null;
  finalScore: number | null;
  band: BandKey | null;
  finalBand: BandKey | null;
  calibration: Participant["calibration"];
  acknowledgement: Participant["acknowledgement"];
  dueDate: string | null;
  recommendation: string | null;
  lastRemindedAt: string | null;
  pendingReviewers: number;
  crossCompanyReviewers: number;
}

export interface CycleDetail {
  cycle: Omit<Cycle, "participants">;
  template: QuestionnaireTemplate;
  rows: ParticipantRow[];
  stats: {
    participants: number;
    reviewsTotal: number;
    submitted: number;
    drafts: number;
    notStarted: number;
    declined: number;
    fullyComplete: number;
    byType: {
      type: ReviewerType;
      total: number;
      submitted: number;
      draft: number;
      notStarted: number;
    }[];
    byDepartment: { departmentId: string; name: string; total: number; submitted: number }[];
  };
  distribution: {
    band: BandKey;
    label: string;
    count: number;
    calibrated: number;
    actualPct: number;
    calibratedPct: number;
    targetPct: number;
  }[];
}

function buildRows(c: Cycle, test: (id: string) => boolean): ParticipantRow[] {
  const byRev = assignmentsByReviewee(c.id);
  const owners = goalsByOwner();
  return c.participants
    .filter((p) => test(p.employeeId))
    .map((p) => {
      const e = employeeById(p.employeeId)!;
      const asg = byRev.get(p.employeeId) ?? [];
      const res = participantResult(c, p, asg, owners.get(p.employeeId) ?? []);
      const reviews = Object.fromEntries(
        REVIEWER_TYPES.map((t) => [t, { total: 0, submitted: 0 }]),
      ) as ParticipantRow["reviews"];
      let lastRem: string | null = null;
      for (const a of asg) {
        if (a.status === "Declined") continue;
        reviews[a.type].total += 1;
        if (a.status === "Submitted") reviews[a.type].submitted += 1;
        if (a.lastRemindedAt && (!lastRem || a.lastRemindedAt > lastRem))
          lastRem = a.lastRemindedAt;
      }
      const live = asg.filter((a) => a.status !== "Declined");
      return {
        employeeId: p.employeeId,
        entityId: e.entityId,
        departmentId: e.departmentId,
        reviews,
        submitted: live.filter((a) => a.status === "Submitted").length,
        total: live.length,
        kpiScore: res.kpi.score,
        competencyScore: res.r360.score,
        finalScore: res.fin.score,
        band: res.band ? res.band.key : null,
        finalBand: res.finalBand,
        calibration: p.calibration,
        acknowledgement: p.acknowledgement,
        dueDate: p.dueDate,
        recommendation: p.recommendation,
        lastRemindedAt: lastRem,
        pendingReviewers: live.filter((a) => a.status !== "Submitted").length,
        crossCompanyReviewers: live.filter(
          (a) => employeeById(a.reviewerId)?.entityId !== e.entityId,
        ).length,
      };
    });
}

function distributionOf(c: Cycle, rows: ParticipantRow[]): CycleDetail["distribution"] {
  const scored = rows.filter((r) => r.band !== null);
  const n = scored.length || 1;
  return ([5, 4, 3, 2, 1] as BandKey[]).map((k) => {
    const count = scored.filter((r) => r.band === k).length;
    const calibrated = scored.filter((r) => r.finalBand === k).length;
    return {
      band: k,
      label: bandByKey(k).label,
      count,
      calibrated,
      actualPct: round2((count / n) * 100),
      calibratedPct: round2((calibrated / n) * 100),
      targetPct: c.targetDistribution[k],
    };
  });
}

export function getCycle(id: string, scope: PerfScope): Promise<CycleDetail> {
  return mockRequest(() => {
    const c = must(
      store.cycles.find((x) => x.id === id),
      "Review cycle",
    );
    const test = scopeTest(scope);
    const rows = buildRows(c, test);
    const ids = new Set(rows.map((r) => r.employeeId));
    const asg = store.assignments.filter((a) => a.cycleId === c.id && ids.has(a.revieweeId));
    const live = asg.filter((a) => a.status !== "Declined");
    const deptMap = new Map<string, { total: number; submitted: number }>();
    for (const a of live) {
      const dep = employeeById(a.revieweeId)!.departmentId;
      const d = deptMap.get(dep) ?? { total: 0, submitted: 0 };
      d.total += 1;
      if (a.status === "Submitted") d.submitted += 1;
      deptMap.set(dep, d);
    }
    const { participants: _p, ...cycle } = c;
    void _p;
    return {
      cycle,
      template: tplById(c.templateId),
      rows,
      stats: {
        participants: rows.length,
        reviewsTotal: live.length,
        submitted: live.filter((a) => a.status === "Submitted").length,
        drafts: live.filter((a) => a.status === "Draft").length,
        notStarted: live.filter((a) => a.status === "Not started").length,
        declined: asg.filter((a) => a.status === "Declined").length,
        fullyComplete: rows.filter((r) => r.total > 0 && r.submitted === r.total).length,
        byType: c.reviewerTypes.map((type) => {
          const t = live.filter((a) => a.type === type);
          return {
            type,
            total: t.length,
            submitted: t.filter((a) => a.status === "Submitted").length,
            draft: t.filter((a) => a.status === "Draft").length,
            notStarted: t.filter((a) => a.status === "Not started").length,
          };
        }),
        byDepartment: [...deptMap.entries()]
          .map(([departmentId, v]) => ({ departmentId, name: deptName(departmentId), ...v }))
          .sort((a, b) => b.total - a.total),
      },
      distribution: distributionOf(c, rows),
    };
  });
}

export interface ReviewerRef {
  assignmentId: string;
  type: ReviewerType;
  label: string;
  reviewerId: string;
  anonymous: boolean;
  status: AssignmentStatus;
  submittedAt: string | null;
  lastRemindedAt: string | null;
  crossCompany: boolean;
}

export interface ResultDetail {
  cycle: CycleSummary;
  scale: ScaleLevel[];
  template: QuestionnaireTemplate;
  employeeId: string;
  provisional: boolean;
  kpi: ReturnType<typeof participantResult>["kpi"];
  r360: ReturnType<typeof participantResult>["r360"];
  fin: ReturnType<typeof participantResult>["fin"];
  band: BandKey | null;
  finalBand: BandKey | null;
  calibration: Participant["calibration"];
  acknowledgement: Participant["acknowledgement"];
  recommendation: string | null;
  competencies: {
    id: string;
    name: string;
    byType: Partial<Record<ReviewerType, number>>;
    others: number | null;
  }[];
  insights: {
    kind: "Blind spot" | "Hidden strength" | "Top strength" | "Development area";
    competency: string;
    detail: string;
  }[];
  comments: { type: ReviewerType; label: string; strengths: string; improvements: string }[];
  reviewers: ReviewerRef[];
  history: {
    cycleId: string;
    cycleName: string;
    finalScore: number | null;
    band: BandKey | null;
  }[];
}

function isAnon(c: Cycle, t: ReviewerType) {
  return (t === "peer" && c.anonymous.peer) || (t === "report" && c.anonymous.report);
}

function reviewerRefs(c: Cycle, asg: Assignment[], revieweeEntity: string): ReviewerRef[] {
  const order: Record<ReviewerType, number> = { self: 0, manager: 1, peer: 2, report: 3 };
  const counters: Partial<Record<ReviewerType, number>> = {};
  return [...asg]
    .sort((a, b) => order[a.type] - order[b.type] || a.id.localeCompare(b.id))
    .map((a) => {
      const anon = isAnon(c, a.type);
      counters[a.type] = (counters[a.type] ?? 0) + 1;
      const rev = employeeById(a.reviewerId);
      return {
        assignmentId: a.id,
        type: a.type,
        label: anon
          ? `${REVIEWER_SINGULAR[a.type]} ${counters[a.type]}`
          : a.type === "self"
            ? "Self review"
            : (rev?.fullName ?? "-"),
        reviewerId: a.reviewerId,
        anonymous: anon,
        status: a.status,
        submittedAt: a.submittedAt,
        lastRemindedAt: a.lastRemindedAt,
        crossCompany: !!rev && rev.entityId !== revieweeEntity,
      };
    });
}

export function getResult(cycleId: string, employeeId: string): Promise<ResultDetail> {
  return mockRequest(() => {
    const c = must(
      store.cycles.find((x) => x.id === cycleId),
      "Review cycle",
    );
    const p = must(
      c.participants.find((x) => x.employeeId === employeeId),
      "Participant",
    );
    const e = employeeById(employeeId)!;
    const asg = store.assignments.filter((a) => a.cycleId === c.id && a.revieweeId === employeeId);
    const res = participantResult(c, p, asg);
    const tpl = res.tpl;
    const others = blendedCompetencies(res.r360.groups, tpl, true);
    const competencies = tpl.competencies.map((comp) => {
      const byType: Partial<Record<ReviewerType, number>> = {};
      for (const g of res.r360.groups)
        if (g.counted && g.competency[comp.id] !== undefined)
          byType[g.type] = g.competency[comp.id];
      return { id: comp.id, name: comp.name, byType, others: others[comp.id] ?? null };
    });
    const insights: ResultDetail["insights"] = [];
    for (const comp of competencies) {
      const self = comp.byType.self;
      if (self === undefined || comp.others === null) continue;
      const diff = round2(self - comp.others);
      if (diff >= 0.6)
        insights.push({
          kind: "Blind spot",
          competency: comp.name,
          detail: `Rates self ${self.toFixed(2)}; others rate ${comp.others.toFixed(2)} (${diff.toFixed(2)} lower).`,
        });
      else if (diff <= -0.6)
        insights.push({
          kind: "Hidden strength",
          competency: comp.name,
          detail: `Others rate ${comp.others.toFixed(2)}; self rating is ${self.toFixed(2)} (${Math.abs(diff).toFixed(2)} lower).`,
        });
    }
    const ranked = competencies
      .filter((x) => x.others !== null)
      .sort((a, b) => b.others! - a.others!);
    if (ranked[0])
      insights.unshift({
        kind: "Top strength",
        competency: ranked[0].name,
        detail: `Highest rated by others at ${ranked[0].others!.toFixed(2)}.`,
      });
    const last = ranked[ranked.length - 1];
    if (last && ranked.length > 1)
      insights.push({
        kind: "Development area",
        competency: last.name,
        detail: `Lowest rated by others at ${last.others!.toFixed(2)}.`,
      });
    const refs = reviewerRefs(c, asg, e.entityId);
    const counted = new Set(res.r360.groups.filter((g) => g.counted).map((g) => g.type));
    const comments = refs
      .filter((r) => r.status === "Submitted" && counted.has(r.type))
      .map((r) => {
        const a = asg.find((x) => x.id === r.assignmentId)!;
        return {
          type: r.type,
          label: r.label,
          strengths: a.comments.strengths,
          improvements: a.comments.improvements,
        };
      })
      .filter((x) => x.strengths || x.improvements);
    const history = store.cycles
      .filter(
        (x) =>
          x.id !== c.id &&
          x.status === "Published" &&
          x.participants.some((pp) => pp.employeeId === employeeId),
      )
      .map((x) => {
        const pp = x.participants.find((q) => q.employeeId === employeeId)!;
        const r = participantResult(
          x,
          pp,
          store.assignments.filter((a) => a.cycleId === x.id && a.revieweeId === employeeId),
        );
        return { cycleId: x.id, cycleName: x.name, finalScore: r.fin.score, band: r.finalBand };
      });
    return {
      cycle: summarize(c, () => true),
      scale: c.scale,
      template: tpl,
      employeeId,
      provisional: c.status === "In progress" || c.status === "Scheduled" || c.status === "Draft",
      kpi: res.kpi,
      r360: res.r360,
      fin: res.fin,
      band: res.band ? res.band.key : null,
      finalBand: res.finalBand,
      calibration: p.calibration,
      acknowledgement: p.acknowledgement,
      recommendation: p.recommendation,
      competencies,
      insights,
      comments,
      reviewers: refs,
      history,
    };
  });
}

export interface ReviewForm {
  assignment: Assignment;
  reviewer: ReviewerRef;
  revieweeId: string;
  cycleName: string;
  template: QuestionnaireTemplate;
  scale: ScaleLevel[];
  competencyScores: Record<string, number>;
  overall: number | null;
}

export function getReviewForm(assignmentId: string): Promise<ReviewForm> {
  return mockRequest(() => {
    const a = must(
      store.assignments.find((x) => x.id === assignmentId),
      "Review",
    );
    const c = store.cycles.find((x) => x.id === a.cycleId)!;
    const e = employeeById(a.revieweeId)!;
    const refs = reviewerRefs(
      c,
      store.assignments.filter((x) => x.cycleId === c.id && x.revieweeId === a.revieweeId),
      e.entityId,
    );
    const tpl = tplById(c.templateId);
    const comp = competencyAverages(tpl, a.answers);
    const vals = Object.values(comp);
    return {
      assignment: a,
      reviewer: refs.find((r) => r.assignmentId === a.id)!,
      revieweeId: a.revieweeId,
      cycleName: c.name,
      template: tpl,
      scale: c.scale,
      competencyScores: Object.fromEntries(Object.entries(comp).map(([k, v]) => [k, round2(v)])),
      overall: vals.length ? round2(vals.reduce((s, v) => s + v, 0) / vals.length) : null,
    };
  });
}

export function getReviewers(cycleId: string, employeeId: string): Promise<ReviewerRef[]> {
  return mockRequest(() => {
    const c = must(
      store.cycles.find((x) => x.id === cycleId),
      "Review cycle",
    );
    const e = must(employeeById(employeeId), "Employee");
    return reviewerRefs(
      c,
      store.assignments.filter((a) => a.cycleId === c.id && a.revieweeId === employeeId),
      e.entityId,
    );
  });
}

export function updateReviewers(
  cycleId: string,
  employeeId: string,
  next: { type: ReviewerType; reviewerId: string }[],
): Promise<{ added: number; removed: number }> {
  return mockRequest(() => {
    const c = must(
      store.cycles.find((x) => x.id === cycleId),
      "Review cycle",
    );
    if (c.status === "Published" || c.status === "Calibration")
      fail("Reviewers can't be changed after reviews have closed.");
    const e = must(employeeById(employeeId), "Employee");
    const key = (t: ReviewerType, id: string) => `${t}|${id}`;
    const wanted = new Set(next.map((n) => key(n.type, n.reviewerId)));
    if (next.filter((n) => n.type === "manager").length > 1) fail("Assign one manager reviewer.");
    if (next.some((n) => n.type !== "self" && n.reviewerId === e.id))
      fail(`${e.fullName} can only review themselves as a self review.`);
    for (const n of next)
      if (!c.reviewerTypes.includes(n.type)) fail(`This cycle doesn't use ${n.type} reviews.`);
    const dupes = new Set<string>();
    for (const n of next) {
      if (dupes.has(n.reviewerId))
        fail(
          `${employeeById(n.reviewerId)?.fullName ?? "A reviewer"} is listed twice. Each person can review once.`,
        );
      dupes.add(n.reviewerId);
    }
    const current = store.assignments.filter(
      (a) => a.cycleId === c.id && a.revieweeId === employeeId,
    );
    const toRemove = current.filter((a) => !wanted.has(key(a.type, a.reviewerId)));
    if (toRemove.some((a) => a.status === "Submitted"))
      fail("A submitted review can't be removed. Keep that reviewer or reset their review first.");
    store.assignments = store.assignments.filter((a) => !toRemove.includes(a));
    let added = 0;
    for (const n of next) {
      if (current.some((a) => a.type === n.type && a.reviewerId === n.reviewerId)) continue;
      store.assignments.push(newAssignment(c.id, employeeId, n.reviewerId, n.type));
      added += 1;
    }
    c.activity.push({
      at: new Date().toISOString(),
      text: `Reviewers updated for ${e.fullName}: ${added} added, ${toRemove.length} removed`,
      byId: people.hcManager().id,
    });
    return { added, removed: toRemove.length };
  });
}

export function remindReviewers(
  cycleId: string,
  employeeIds: string[] | null,
  actorId: string,
): Promise<{ reviewers: number; reviews: number }> {
  return mockRequest(() => {
    const c = must(
      store.cycles.find((x) => x.id === cycleId),
      "Review cycle",
    );
    if (c.status !== "In progress") fail("Reminders can only be sent while reviews are open.");
    const set = employeeIds ? new Set(employeeIds) : null;
    const pending = store.assignments.filter(
      (a) =>
        a.cycleId === c.id &&
        (a.status === "Not started" || a.status === "Draft") &&
        (!set || set.has(a.revieweeId)),
    );
    const now = new Date().toISOString();
    for (const a of pending) {
      a.lastRemindedAt = now;
      a.remindCount += 1;
    }
    const reviewers = new Set(pending.map((a) => a.reviewerId)).size;
    if (pending.length)
      c.activity.push({
        at: now,
        text: `Reminder sent to ${reviewers} reviewer${reviewers === 1 ? "" : "s"} (${pending.length} pending review${pending.length === 1 ? "" : "s"})`,
        byId: actorId,
      });
    store.remindersSent += reviewers;
    return { reviewers, reviews: pending.length };
  });
}

export function remindAssignment(assignmentId: string): Promise<void> {
  return mockRequest(() => {
    const a = must(
      store.assignments.find((x) => x.id === assignmentId),
      "Review",
    );
    if (a.status === "Submitted") fail("This review is already submitted.");
    a.lastRemindedAt = new Date().toISOString();
    a.remindCount += 1;
  });
}

export function remindAcknowledgements(cycleId: string): Promise<number> {
  return mockRequest(() => {
    const c = must(
      store.cycles.find((x) => x.id === cycleId),
      "Review cycle",
    );
    const n = c.participants.filter((p) => p.acknowledgement?.status === "Pending").length;
    if (n)
      c.activity.push({
        at: new Date().toISOString(),
        text: `Acknowledgement reminder sent to ${n} employees`,
        byId: people.hcManager().id,
      });
    return n;
  });
}

export function launchCycle(cycleId: string, actorId: string): Promise<void> {
  return mockRequest(() => {
    const c = must(
      store.cycles.find((x) => x.id === cycleId),
      "Review cycle",
    );
    if (c.status !== "Scheduled" && c.status !== "Draft")
      fail("Only scheduled cycles can be launched.");
    const missing = c.participants.filter(
      (p) => !store.assignments.some((a) => a.cycleId === c.id && a.revieweeId === p.employeeId),
    ).length;
    if (missing)
      fail(
        `${missing} participant${missing > 1 ? "s have" : " has"} no reviewers. Assign reviewers first.`,
      );
    c.status = "In progress";
    c.launchedAt = new Date().toISOString();
    if (c.reviewStart > TODAY) c.reviewStart = TODAY;
    c.activity.push({
      at: c.launchedAt,
      text: `Reviews opened for ${c.participants.length} employees; reviewers notified by email and in the mobile app`,
      byId: actorId,
    });
  });
}

export function closeReviews(cycleId: string, actorId: string): Promise<{ unsubmitted: number }> {
  return mockRequest(() => {
    const c = must(
      store.cycles.find((x) => x.id === cycleId),
      "Review cycle",
    );
    if (c.status !== "In progress") fail("Reviews aren't open for this cycle.");
    if (c.rolling) fail("Rolling cycles stay open; each review closes on its own due date.");
    const open = store.assignments.filter(
      (a) => a.cycleId === c.id && (a.status === "Not started" || a.status === "Draft"),
    );
    c.status = "Calibration";
    c.closedAt = new Date().toISOString();
    c.activity.push({
      at: c.closedAt,
      text: `Reviews closed with ${open.length} unsubmitted; calibration started`,
      byId: actorId,
    });
    return { unsubmitted: open.length };
  });
}

export function calibrate(
  cycleId: string,
  employeeId: string,
  toBand: BandKey,
  reason: string,
  actorId: string,
): Promise<void> {
  return mockRequest(() => {
    const c = must(
      store.cycles.find((x) => x.id === cycleId),
      "Review cycle",
    );
    if (c.status !== "Calibration")
      fail("Ratings can only be calibrated while the cycle is in calibration.");
    const p = must(
      c.participants.find((x) => x.employeeId === employeeId),
      "Participant",
    );
    const res = participantResult(
      c,
      p,
      store.assignments.filter((a) => a.cycleId === c.id && a.revieweeId === employeeId),
    );
    if (!res.band) fail("This employee has no final score to calibrate yet.");
    if (toBand === res.band.key) {
      p.calibration = null;
      return;
    }
    if (!reason.trim())
      fail("Give a reason for the calibration. It's shown in the employee's result history.");
    p.calibration = {
      fromBand: res.band.key,
      toBand,
      reason: reason.trim(),
      byId: actorId,
      at: new Date().toISOString(),
    };
    const e = employeeById(employeeId)!;
    c.activity.push({
      at: p.calibration.at,
      text: `${e.fullName} calibrated from ${bandByKey(res.band.key).label} to ${bandByKey(toBand).label}`,
      byId: actorId,
    });
  });
}

export function publishCycle(cycleId: string, actorId: string): Promise<{ published: number }> {
  return mockRequest(() => {
    const c = must(
      store.cycles.find((x) => x.id === cycleId),
      "Review cycle",
    );
    if (c.status !== "Calibration") fail("Close reviews and finish calibration before publishing.");
    c.status = "Published";
    c.publishedAt = new Date().toISOString();
    for (const p of c.participants)
      p.acknowledgement = { status: "Pending", at: null, comment: null };
    c.activity.push({
      at: c.publishedAt,
      text: `Results published to ${c.participants.length} employees and their managers`,
      byId: actorId,
    });
    return { published: c.participants.length };
  });
}

export function deleteCycle(cycleId: string): Promise<void> {
  return mockRequest(() => {
    const c = must(
      store.cycles.find((x) => x.id === cycleId),
      "Review cycle",
    );
    if (c.status !== "Draft" && c.status !== "Scheduled")
      fail("Only cycles that haven't started can be deleted.");
    store.cycles = store.cycles.filter((x) => x.id !== c.id);
    store.assignments = store.assignments.filter((a) => a.cycleId !== c.id);
  });
}

export interface NewCycleInput {
  name: string;
  purpose: Cycle["purpose"];
  description: string;
  periodStart: string;
  periodEnd: string;
  reviewStart: string;
  reviewEnd: string;
  selfDue: string;
  calibrationDate: string;
  publishDate: string;
  entityIds: string[];
  departmentIds: string[];
  includeProbation: boolean;
  includeOperators: boolean;
  templateId: string;
  scale: ScaleLevel[];
  weights: { kpi: number; competency: number };
  reviewerTypes: ReviewerType[];
  reviewerWeights: Record<ReviewerType, number>;
  anonymous: { peer: boolean; report: boolean };
  minAnonymous: number;
  maxPeers: number;
  reminders: { enabled: boolean; everyDays: number; beforeDueDays: number };
  launchNow: boolean;
}

function eligible(
  input: Pick<
    NewCycleInput,
    "entityIds" | "departmentIds" | "includeProbation" | "includeOperators"
  >,
): Employee[] {
  return employees.filter(
    (e) =>
      e.active &&
      e.positionId !== "pos-ceo" &&
      input.entityIds.includes(e.entityId) &&
      (!input.departmentIds.length || input.departmentIds.includes(e.departmentId)) &&
      (input.includeProbation || e.status !== "Probation") &&
      e.status !== "Internship" &&
      (input.includeOperators || rankOf(e) < 9),
  );
}

export function previewParticipants(
  input: Pick<
    NewCycleInput,
    "entityIds" | "departmentIds" | "includeProbation" | "includeOperators"
  >,
): Promise<{ total: number; byEntity: { entityId: string; count: number }[] }> {
  return mockRequest(() => {
    const list = eligible(input);
    return {
      total: list.length,
      byEntity: entities
        .map((x) => ({ entityId: x.id, count: list.filter((e) => e.entityId === x.id).length }))
        .filter((x) => x.count),
    };
  });
}

export function createCycle(
  input: NewCycleInput,
  actorId: string,
): Promise<{ id: string; participants: number }> {
  return mockRequest(() => {
    if (!input.name.trim()) fail("Enter a cycle name.");
    if (store.cycles.some((c) => c.name.toLowerCase() === input.name.trim().toLowerCase()))
      fail("A cycle with this name already exists.");
    if (input.periodEnd <= input.periodStart) fail("The review period must end after it starts.");
    if (input.reviewEnd < input.reviewStart) fail("The review window must end after it opens.");
    if (input.weights.kpi + input.weights.competency !== 100)
      fail("KPI and competency weights must add up to 100%.");
    if (!input.reviewerTypes.length) fail("Choose at least one reviewer type.");
    if (!input.reviewerTypes.includes("manager"))
      fail("Manager review is required in every cycle.");
    const rw = input.reviewerTypes.reduce((s, t) => s + (input.reviewerWeights[t] ?? 0), 0);
    if (rw !== 100) fail(`Reviewer weights add up to ${rw}%. They must total 100%.`);
    if (input.scale.some((s) => !s.label.trim())) fail("Give every rating level a label.");
    if (!input.entityIds.length) fail("Choose at least one company.");
    const people_ = eligible(input);
    if (!people_.length) fail("No employees match the participant filters.");
    const r = createRng(people_.length * 31 + store.cycles.length);
    const id = newId("cyc");
    const c: Cycle = {
      id,
      name: input.name.trim(),
      purpose: input.purpose,
      description: input.description.trim(),
      status: input.launchNow ? "In progress" : "Scheduled",
      rolling: false,
      periodStart: input.periodStart,
      periodEnd: input.periodEnd,
      reviewStart: input.reviewStart,
      reviewEnd: input.reviewEnd,
      timeline: [
        ...(input.reviewerTypes.includes("self")
          ? [{ key: "self", label: "Self reviews due", date: input.selfDue }]
          : []),
        { key: "reviews", label: "Reviews due", date: input.reviewEnd },
        { key: "calibration", label: "Calibration meeting", date: input.calibrationDate },
        { key: "publish", label: "Results published", date: input.publishDate },
      ],
      entityIds: input.entityIds,
      departmentIds: input.departmentIds,
      templateId: input.templateId,
      scale: input.scale.map((s) => ({ ...s, label: s.label.trim() })),
      weights: input.weights,
      reviewerWeights: Object.fromEntries(
        REVIEWER_TYPES.map((t) => [
          t,
          input.reviewerTypes.includes(t) ? input.reviewerWeights[t] : 0,
        ]),
      ) as Record<ReviewerType, number>,
      reviewerTypes: REVIEWER_TYPES.filter((t) => input.reviewerTypes.includes(t)),
      anonymous: input.anonymous,
      minAnonymous: input.minAnonymous,
      maxPeers: input.reviewerTypes.includes("peer") ? input.maxPeers : 0,
      reminders: input.reminders,
      targetDistribution: { 5: 10, 4: 20, 3: 50, 2: 15, 1: 5 },
      participants: people_.map((e) => participantOf(e.id)),
      createdAt: new Date().toISOString(),
      createdById: actorId,
      launchedAt: input.launchNow ? new Date().toISOString() : null,
      closedAt: null,
      publishedAt: null,
      activity: [
        {
          at: new Date().toISOString(),
          text: `Cycle created with ${people_.length} participants`,
          byId: actorId,
        },
      ],
    };
    for (const e of people_)
      for (const s of suggestReviewers(e, c.reviewerTypes, c.maxPeers, r))
        store.assignments.push(newAssignment(c.id, e.id, s.reviewerId, s.type));
    if (input.launchNow)
      c.activity.push({
        at: new Date().toISOString(),
        text: "Reviews opened; reviewers notified",
        byId: actorId,
      });
    store.cycles.unshift(c);
    return { id, participants: people_.length };
  });
}

// ── Talent ────────────────────────────────────────────────────────────────

export interface Placement {
  employeeId: string;
  score: number;
  band: BandKey;
  perf: Level3;
  pot: Level3;
  baseBoxId: string;
  boxId: string;
  move: NineBoxMove | null;
}

const perfFromBand = (b: BandKey): Level3 => (b >= 4 ? 3 : b === 3 ? 2 : 1);

function placements(): { cycle: Cycle; list: Placement[] } {
  const cycle = [...store.cycles]
    .filter((c) => c.status === "Published")
    .sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""))[0]!;
  const byRev = assignmentsByReviewee(cycle.id);
  const list: Placement[] = [];
  for (const p of cycle.participants) {
    const e = employeeById(p.employeeId);
    if (!e?.active) continue;
    const res = participantResult(cycle, p, byRev.get(p.employeeId) ?? []);
    if (res.fin.score === null || res.finalBand === null) continue;
    const perf = perfFromBand(res.finalBand);
    const pot = latent(p.employeeId).pot;
    const base = boxOf(perf, pot).id;
    const move =
      [...store.nineBoxMoves].reverse().find((m) => m.employeeId === p.employeeId) ?? null;
    if (move && !move.fromBoxId) move.fromBoxId = base;
    const boxId = move ? move.toBoxId : base;
    const box = boxById(boxId)!;
    list.push({
      employeeId: p.employeeId,
      score: res.fin.score,
      band: res.finalBand,
      perf: box.perf,
      pot: box.pot,
      baseBoxId: base,
      boxId,
      move,
    });
  }
  return { cycle, list };
}

export interface SuccessionView extends SuccessionPlan {
  candidatesDetail: {
    employeeId: string;
    readiness: Readiness;
    note: string;
    addedAt: string;
    score: number | null;
    band: BandKey | null;
    boxId: string | null;
  }[];
}

export interface TalentData {
  cycleId: string;
  cycleName: string;
  placements: Placement[];
  moves: NineBoxMove[];
  succession: SuccessionView[];
  idps: Idp[];
}

export function getTalent(scope: PerfScope): Promise<TalentData> {
  return mockRequest(() => {
    const test = scopeTest(scope);
    const { cycle, list } = placements();
    const byId = new Map(list.map((p) => [p.employeeId, p]));
    const ents = new Set(scope.entityIds);
    return {
      cycleId: cycle.id,
      cycleName: cycle.name,
      placements: list.filter((p) => test(p.employeeId)),
      moves: store.nineBoxMoves
        .filter((m) => test(m.employeeId))
        .sort((a, b) => b.at.localeCompare(a.at)),
      succession: store.succession
        .filter((s) => ents.has(s.entityId))
        .map((s) => ({
          ...s,
          candidatesDetail: s.candidates.map((c) => {
            const pl = byId.get(c.employeeId);
            return {
              ...c,
              score: pl?.score ?? null,
              band: pl?.band ?? null,
              boxId: pl?.boxId ?? null,
            };
          }),
        })),
      idps: store.idps
        .filter((i) => test(i.employeeId))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    };
  });
}

export function moveNineBox(
  employeeId: string,
  toBoxId: string,
  reason: string,
  actorId: string,
): Promise<void> {
  return mockRequest(() => {
    const { list } = placements();
    const pl = must(
      list.find((p) => p.employeeId === employeeId),
      "Talent placement",
    );
    must(boxById(toBoxId), "Box");
    if (pl.boxId === toBoxId) fail("The employee is already in this box.");
    if (!reason.trim()) fail("Give a reason for the move. It's kept in the talent review history.");
    store.nineBoxMoves.push({
      employeeId,
      fromBoxId: pl.boxId,
      toBoxId,
      reason: reason.trim(),
      byId: actorId,
      at: new Date().toISOString(),
    });
  });
}

export function addSuccessor(
  planId: string,
  employeeId: string,
  readiness: Readiness,
  note: string,
): Promise<void> {
  return mockRequest(() => {
    const s = must(
      store.succession.find((x) => x.id === planId),
      "Succession plan",
    );
    if (s.incumbentId === employeeId) fail("The incumbent can't be their own successor.");
    if (s.candidates.some((c) => c.employeeId === employeeId))
      fail("This person is already a candidate for the position.");
    if (s.candidates.length >= 5) fail("A position can have up to 5 candidates.");
    s.candidates.push({
      employeeId,
      readiness,
      note: note.trim(),
      addedAt: new Date().toISOString(),
    });
  });
}

export function updateSuccessor(
  planId: string,
  employeeId: string,
  readiness: Readiness,
): Promise<void> {
  return mockRequest(() => {
    const s = must(
      store.succession.find((x) => x.id === planId),
      "Succession plan",
    );
    const c = must(
      s.candidates.find((x) => x.employeeId === employeeId),
      "Candidate",
    );
    c.readiness = readiness;
  });
}

export function removeSuccessor(planId: string, employeeId: string): Promise<void> {
  return mockRequest(() => {
    const s = must(
      store.succession.find((x) => x.id === planId),
      "Succession plan",
    );
    s.candidates = s.candidates.filter((c) => c.employeeId !== employeeId);
  });
}

export interface NewIdpInput {
  employeeId: string;
  kind: Idp["kind"];
  title: string;
  objective: string;
  focus: Idp["focus"];
  startDate: string;
  endDate: string;
  actions: { category: Idp["actions"][number]["category"]; title: string; due: string }[];
}

export function createIdp(input: NewIdpInput, actorId: string): Promise<Idp> {
  return mockRequest(() => {
    const e = must(employeeById(input.employeeId), "Employee");
    if (!input.title.trim()) fail("Enter a plan name.");
    if (!input.objective.trim()) fail("Describe the objective.");
    if (input.endDate <= input.startDate) fail("The end date must be after the start date.");
    const actions = input.actions.filter((a) => a.title.trim());
    if (!actions.length) fail("Add at least one action.");
    if (
      store.idps.some(
        (i) =>
          i.employeeId === e.id &&
          i.kind === input.kind &&
          i.endDate >= TODAY &&
          i.actions.some((a) => a.status !== "Completed"),
      )
    )
      fail(`${e.fullName} already has an active ${input.kind.toLowerCase()}.`);
    const id = newId("idp");
    const idp: Idp = {
      id,
      employeeId: e.id,
      kind: input.kind,
      title: input.title.trim(),
      objective: input.objective.trim(),
      focus: input.focus,
      startDate: input.startDate,
      endDate: input.endDate,
      ownerId: e.managerId ?? actorId,
      createdAt: new Date().toISOString(),
      actions: actions.map((a, i) => ({
        id: `${id}-a${i}`,
        category: a.category,
        title: a.title.trim(),
        due: a.due,
        status: "To do",
      })),
    };
    store.idps.unshift(idp);
    return idp;
  });
}

export function updateIdpAction(
  idpId: string,
  actionId: string,
  status: IdpActionStatus,
): Promise<void> {
  return mockRequest(() => {
    const idp = must(
      store.idps.find((x) => x.id === idpId),
      "Development plan",
    );
    const a = must(
      idp.actions.find((x) => x.id === actionId),
      "Action",
    );
    a.status = status;
  });
}

export function addIdpAction(
  idpId: string,
  action: { category: Idp["actions"][number]["category"]; title: string; due: string },
): Promise<void> {
  return mockRequest(() => {
    const idp = must(
      store.idps.find((x) => x.id === idpId),
      "Development plan",
    );
    if (!action.title.trim()) fail("Enter the action.");
    idp.actions.push({
      id: newId("ia"),
      category: action.category,
      title: action.title.trim(),
      due: action.due,
      status: "To do",
    });
  });
}

// ── Overview and reports ──────────────────────────────────────────────────

export interface Overview {
  activeCycle: CycleSummary | null;
  byType: CycleDetail["stats"]["byType"];
  byDepartment: CycleDetail["stats"]["byDepartment"];
  goals: {
    total: number;
    onTrack: number;
    atRisk: number;
    offTrack: number;
    pendingApproval: number;
    avgAchievement: number;
    checkInsLast30: number;
  };
  kpiByDepartment: {
    departmentId: string;
    name: string;
    avg: number;
    onTrackPct: number;
    goals: number;
  }[];
  kpiByCompany: {
    entityId: string;
    name: string;
    avg: number;
    onTrackPct: number;
    goals: number;
  }[];
  published: {
    cycleId: string;
    cycleName: string;
    distribution: CycleDetail["distribution"];
    avgScore: number;
    participants: number;
  } | null;
  topPerformers: { employeeId: string; score: number; band: BandKey }[];
  needsPip: { employeeId: string; score: number; band: BandKey; hasPip: boolean }[];
  milestones: { cycleId: string; cycleName: string; label: string; date: string }[];
}

function kpiAgg<K extends string>(rows: GoalRow[], keyOf: (g: GoalRow) => K) {
  const m = new Map<K, { sum: number; n: number; on: number }>();
  for (const g of rows) {
    const k = keyOf(g);
    const x = m.get(k) ?? { sum: 0, n: 0, on: 0 };
    x.sum += Math.min(g.paceAchievement, 130);
    x.n += 1;
    if (g.health === "On track") x.on += 1;
    m.set(k, x);
  }
  return m;
}

export function getOverview(scope: PerfScope): Promise<Overview> {
  return mockRequest(() => {
    const test = scopeTest(scope);
    const vis = goalVisible(scope);
    const indiv = store.goals
      .filter((g) => g.level === "individual" && vis(g))
      .map((g) => goalRow(g, new Map()));
    const live = indiv.filter((g) => g.health !== null);
    const thirty = day(-30);
    const activeC =
      store.cycles.find((c) => c.status === "In progress" && !c.rolling) ??
      store.cycles.find((c) => c.status === "In progress") ??
      null;
    let byType: Overview["byType"] = [];
    let byDepartment: Overview["byDepartment"] = [];
    if (activeC) {
      const ids = new Set(activeC.participants.map((p) => p.employeeId).filter(test));
      const asg = store.assignments.filter(
        (a) => a.cycleId === activeC.id && ids.has(a.revieweeId) && a.status !== "Declined",
      );
      byType = activeC.reviewerTypes.map((type) => {
        const t = asg.filter((a) => a.type === type);
        return {
          type,
          total: t.length,
          submitted: t.filter((a) => a.status === "Submitted").length,
          draft: t.filter((a) => a.status === "Draft").length,
          notStarted: t.filter((a) => a.status === "Not started").length,
        };
      });
      const dm = new Map<string, { total: number; submitted: number }>();
      for (const a of asg) {
        const dep = employeeById(a.revieweeId)!.departmentId;
        const d = dm.get(dep) ?? { total: 0, submitted: 0 };
        d.total += 1;
        if (a.status === "Submitted") d.submitted += 1;
        dm.set(dep, d);
      }
      byDepartment = [...dm.entries()]
        .map(([departmentId, v]) => ({ departmentId, name: deptName(departmentId), ...v }))
        .sort((a, b) => b.total - a.total);
    }
    const depAgg = kpiAgg(live, (g) => g.departmentId ?? "");
    const entAgg = kpiAgg(live, (g) => g.entityId);
    const pub = [...store.cycles]
      .filter((c) => c.status === "Published")
      .sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""))[0];
    let published: Overview["published"] = null;
    let top: Overview["topPerformers"] = [];
    let pip: Overview["needsPip"] = [];
    if (pub) {
      const rows = buildRows(pub, test).filter(
        (r) => r.finalScore !== null && employeeById(r.employeeId)?.active,
      );
      const scored = rows.map((r) => ({
        employeeId: r.employeeId,
        score: r.finalScore!,
        band: r.finalBand!,
      }));
      published = {
        cycleId: pub.id,
        cycleName: pub.name,
        distribution: distributionOf(pub, rows),
        avgScore: scored.length
          ? round2(scored.reduce((s, x) => s + x.score, 0) / scored.length)
          : 0,
        participants: scored.length,
      };
      top = [...scored].sort((a, b) => b.band - a.band || b.score - a.score).slice(0, 8);
      pip = scored
        .filter((x) => x.band <= 2)
        .sort((a, b) => a.score - b.score)
        .map((x) => ({
          ...x,
          hasPip: store.idps.some(
            (i) => i.employeeId === x.employeeId && i.kind === "Performance improvement plan",
          ),
        }));
    }
    const milestones = store.cycles
      .flatMap((c) =>
        c.timeline
          .filter((t) => /^\d{4}-\d{2}-\d{2}$/.test(t.date) && t.date >= TODAY)
          .map((t) => ({ cycleId: c.id, cycleName: c.name, label: t.label, date: t.date })),
      )
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(0, 6);
    return {
      activeCycle: activeC ? summarize(activeC, test) : null,
      byType,
      byDepartment,
      goals: {
        total: indiv.length,
        onTrack: live.filter((g) => g.health === "On track").length,
        atRisk: live.filter((g) => g.health === "At risk").length,
        offTrack: live.filter((g) => g.health === "Off track").length,
        pendingApproval: store.requests.filter((r) => r.status === "pending" && test(r.requesterId))
          .length,
        avgAchievement: live.length
          ? round2(live.reduce((s, g) => s + Math.min(g.paceAchievement, 130), 0) / live.length)
          : 0,
        checkInsLast30: store.goals
          .filter((g) => g.level === "individual" && vis(g))
          .reduce((s, g) => s + g.checkIns.filter((c) => c.date >= thirty).length, 0),
      },
      kpiByDepartment: [...depAgg.entries()]
        .map(([departmentId, v]) => ({
          departmentId,
          name: deptName(departmentId),
          avg: round2(v.sum / v.n),
          onTrackPct: round2((v.on / v.n) * 100),
          goals: v.n,
        }))
        .sort((a, b) => b.avg - a.avg),
      kpiByCompany: [...entAgg.entries()]
        .map(([entityId, v]) => ({
          entityId,
          name: entityById(entityId)?.shortName ?? entityId,
          avg: round2(v.sum / v.n),
          onTrackPct: round2((v.on / v.n) * 100),
          goals: v.n,
        }))
        .sort((a, b) => b.avg - a.avg),
      published,
      topPerformers: top,
      needsPip: pip,
      milestones,
    };
  });
}

export interface ReportData {
  cycle: CycleSummary;
  template: QuestionnaireTemplate;
  rows: (ParticipantRow & { competency: Record<string, number> })[];
  heatmap: { departmentId: string; name: string; n: number; values: Record<string, number> }[];
  distribution: CycleDetail["distribution"];
}

export function getReport(cycleId: string, scope: PerfScope): Promise<ReportData> {
  return mockRequest(() => {
    const c = must(
      store.cycles.find((x) => x.id === cycleId),
      "Review cycle",
    );
    const test = scopeTest(scope);
    const rows = buildRows(c, test);
    const tpl = tplById(c.templateId);
    const byRev = assignmentsByReviewee(c.id);
    const withComp = rows.map((r) => {
      const res = participantResult(
        c,
        c.participants.find((p) => p.employeeId === r.employeeId)!,
        byRev.get(r.employeeId) ?? [],
      );
      return { ...r, competency: blendedCompetencies(res.r360.groups, tpl, true) };
    });
    const dm = new Map<string, { n: number; sums: Record<string, { s: number; n: number }> }>();
    for (const r of withComp) {
      if (!Object.keys(r.competency).length) continue;
      const d = dm.get(r.departmentId) ?? { n: 0, sums: {} };
      d.n += 1;
      for (const [k, v] of Object.entries(r.competency)) {
        const x = d.sums[k] ?? { s: 0, n: 0 };
        x.s += v;
        x.n += 1;
        d.sums[k] = x;
      }
      dm.set(r.departmentId, d);
    }
    return {
      cycle: summarize(c, test),
      template: tpl,
      rows: withComp,
      heatmap: [...dm.entries()]
        .map(([departmentId, d]) => ({
          departmentId,
          name: deptName(departmentId),
          n: d.n,
          values: Object.fromEntries(
            Object.entries(d.sums).map(([k, x]) => [k, round2(x.s / x.n)]),
          ),
        }))
        .sort((a, b) => b.n - a.n),
      distribution: distributionOf(c, rows),
    };
  });
}

// ── Helpers for other modules ─────────────────────────────────────────────

/** Home dashboard card: review progress, KPI health and pending approvals for the companies in view. */
export function performanceSummary(entityIds: string[]): Promise<{
  activeCycle: {
    id: string;
    name: string;
    completion: number;
    reviewsSubmitted: number;
    reviewsTotal: number;
    reviewEnd: string;
  } | null;
  goals: { total: number; onTrack: number; atRisk: number; offTrack: number };
  pendingGoalApprovals: number;
  lastPublished: { id: string; name: string; avgScore: number; acknowledgedPct: number } | null;
}> {
  return mockRequest(() => {
    const ents = new Set(entityIds);
    const inEnt = (id: string) => ents.has(employeeById(id)?.entityId ?? "");
    const activeC = store.cycles.find((c) => c.status === "In progress" && !c.rolling);
    const s = activeC ? summarize(activeC, inEnt) : null;
    const goals = store.goals.filter(
      (g) =>
        g.level === "individual" &&
        ents.has(g.entityId) &&
        g.approval === "approved" &&
        g.state === "active",
    );
    const health = goals.map((g) => healthOf(paceAchievement(g, TODAY)));
    const pub = [...store.cycles]
      .filter((c) => c.status === "Published")
      .sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""))[0];
    let lastPublished = null;
    if (pub) {
      const rows = buildRows(pub, inEnt).filter((r) => r.finalScore !== null);
      const parts = pub.participants.filter((p) => inEnt(p.employeeId));
      lastPublished = {
        id: pub.id,
        name: pub.name,
        avgScore: rows.length
          ? round2(rows.reduce((t, r) => t + r.finalScore!, 0) / rows.length)
          : 0,
        acknowledgedPct: parts.length
          ? round2(
              (parts.filter((p) => p.acknowledgement?.status === "Acknowledged").length /
                parts.length) *
                100,
            )
          : 0,
      };
    }
    return {
      activeCycle:
        s && activeC
          ? {
              id: s.id,
              name: s.name,
              completion: s.completion,
              reviewsSubmitted: s.reviewsSubmitted,
              reviewsTotal: s.reviewsTotal,
              reviewEnd: activeC.reviewEnd,
            }
          : null,
      goals: {
        total: goals.length,
        onTrack: health.filter((h) => h === "On track").length,
        atRisk: health.filter((h) => h === "At risk").length,
        offTrack: health.filter((h) => h === "Off track").length,
      },
      pendingGoalApprovals: store.requests.filter(
        (r) => r.status === "pending" && inEnt(r.requesterId),
      ).length,
      lastPublished,
    };
  });
}

/** Employee profile tab: the person's goals and their review results. */
export function employeePerformance(employeeId: string): Promise<{
  goals: GoalRow[];
  weightTotal: number;
  reviews: {
    cycleId: string;
    cycleName: string;
    status: CycleStatus;
    kpiScore: number | null;
    competencyScore: number | null;
    finalScore: number | null;
    band: BandKey | null;
    bandLabel: string | null;
    calibrated: boolean;
    acknowledgement: Participant["acknowledgement"];
    provisional: boolean;
  }[];
  latest: {
    cycleId: string;
    cycleName: string;
    finalScore: number;
    band: BandKey;
    bandLabel: string;
  } | null;
  nineBox: { boxId: string; name: string } | null;
  potential: Level3;
}> {
  return mockRequest(() => {
    const goals = store.goals
      .filter((g) => g.level === "individual" && g.ownerId === employeeId)
      .map((g) => goalRow(g));
    const reviews = store.cycles
      .filter((c) => c.participants.some((p) => p.employeeId === employeeId))
      .map((c) => {
        const p = c.participants.find((x) => x.employeeId === employeeId)!;
        const res = participantResult(
          c,
          p,
          store.assignments.filter((a) => a.cycleId === c.id && a.revieweeId === employeeId),
        );
        return {
          cycleId: c.id,
          cycleName: c.name,
          status: c.status,
          kpiScore: res.kpi.score,
          competencyScore: res.r360.score,
          finalScore: res.fin.score,
          band: res.finalBand,
          bandLabel: res.finalBand ? bandByKey(res.finalBand).label : null,
          calibrated: !!p.calibration,
          acknowledgement: p.acknowledgement,
          provisional: c.status !== "Published",
        };
      });
    const latestPub = reviews.filter(
      (r) => r.status === "Published" && r.finalScore !== null && r.band !== null,
    )[0];
    const { list } = placements();
    const pl = list.find((p) => p.employeeId === employeeId);
    return {
      goals,
      weightTotal: weightTotal(employeeId, false),
      reviews,
      latest: latestPub
        ? {
            cycleId: latestPub.cycleId,
            cycleName: latestPub.cycleName,
            finalScore: latestPub.finalScore!,
            band: latestPub.band!,
            bandLabel: latestPub.bandLabel!,
          }
        : null,
      nineBox: pl ? { boxId: pl.boxId, name: boxById(pl.boxId)!.name } : null,
      potential: latent(employeeId).pot,
    };
  });
}
