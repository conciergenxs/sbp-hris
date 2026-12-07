/**
 * Recruitment API: job openings, JobStreet publishing and applicant sync,
 * the candidate pipeline with AI screening, assessments, interviews, offers
 * (approved through the Inbox) and the talent pool.
 */
import { fail, mockRequest, must } from "@/mocks/runtime";
import { branchById } from "@/mocks/data/company";
import { employeeById, employees as allEmployees } from "@/mocks/data/employees";
import { day, parseYmd, weekday } from "@/mocks/dates";
import {
  db,
  awaitBooking,
  awaitHiringManager,
  awaitSignature,
  candidateOf,
  ensureAutoSync,
  importApplicants,
  jobOf,
  log,
  runAssessment,
  screen,
  setStage,
  submitToJobStreet,
  summarise,
  track,
} from "@/mocks/recruitment/store";
import {
  KEY,
  hrFor,
  interviewLocation,
  makeApplicant,
  nextCandidateId,
  nextInterviewId,
  nextOfferId,
  SOURCE_VIA,
} from "@/mocks/recruitment/seed";
import {
  buildRequirements,
  draftOfferLetter,
  scoreCandidate,
  writeJobContent,
  type JobContent,
  type JobContentInput,
} from "@/mocks/recruitment/ai";
import {
  AREAS,
  FAMILIES,
  JOBSTREET_LOCATIONS,
  benefitsFor,
  commuteMinutes,
  familyForPosition,
} from "@/mocks/recruitment/library";
import {
  ACTIVE_STAGES,
  AD_COST,
  ROUND_LABEL,
  STAGE_LABEL,
  type AdType,
  type Candidate,
  type CandidateSource,
  type Channel,
  type Interview,
  type InterviewRound,
  type Job,
  type JobStatus,
  type Offer,
  type Scorecard,
  type ScreeningQuestion,
  type Stage,
  type RoleFamily,
  type TalentProfile,
  type WorkType,
  type EducationLevel,
} from "@/mocks/recruitment/types";

export * from "@/mocks/recruitment/types";
export type { JobContent, JobContentInput } from "@/mocks/recruitment/ai";
export {
  FAMILIES,
  JOBSTREET_CATEGORIES,
  JOBSTREET_LOCATIONS,
  familyForPosition,
} from "@/mocks/recruitment/library";
export {
  cvPath,
  offerPath,
  videoPath,
  jobAdPath,
  onRecruitmentEvent,
} from "@/mocks/recruitment/store";

export interface RecruitScope {
  entityIds: string[];
  /** Managers only see openings they hire for or interview on. */
  managerId?: string | null;
}

const nowIso = () => new Date().toISOString();

function inScope(job: Job, scope?: RecruitScope) {
  if (!scope) return true;
  if (!scope.entityIds.includes(job.entityId)) return false;
  if (scope.managerId)
    return job.hiringManagerId === scope.managerId || job.interviewerIds.includes(scope.managerId);
  return true;
}
const scopedJobs = (scope?: RecruitScope) => db.jobs.filter((j) => inScope(j, scope));
const scopedCandidates = (scope?: RecruitScope) => {
  const ids = new Set(scopedJobs(scope).map((j) => j.id));
  return db.candidates.filter((c) => ids.has(c.jobId));
};

const MS_DAY = 86_400_000;
const weekAgo = () => Date.now() - 7 * MS_DAY;

// ── Jobs ──────────────────────────────────────────────────────────────────
export interface JobRow extends Job {
  applicants: number;
  newThisWeek: number;
  unreviewed: number;
  hired: number;
  inPipeline: number;
  daysOpen: number;
  stageCounts: Record<Stage, number>;
}

function daysOpen(j: Job) {
  if (!j.openedAt) return 0;
  const end = j.closedAt ? new Date(j.closedAt).getTime() : Date.now();
  return Math.max(0, Math.round((end - new Date(j.openedAt).getTime()) / MS_DAY));
}

function toRow(j: Job): JobRow {
  const list = db.candidates.filter((c) => c.jobId === j.id);
  const stageCounts = Object.fromEntries(Object.keys(STAGE_LABEL).map((s) => [s, 0])) as Record<
    Stage,
    number
  >;
  for (const c of list) stageCounts[c.stage] += 1;
  return {
    ...j,
    applicants: list.length,
    newThisWeek: list.filter((c) => new Date(c.appliedAt).getTime() >= weekAgo()).length,
    unreviewed: list.filter((c) => !c.opened && c.stage !== "rejected").length,
    hired: stageCounts.onboarding,
    inPipeline: list.filter((c) => !["onboarding", "rejected", "withdrawn"].includes(c.stage))
      .length,
    daysOpen: daysOpen(j),
    stageCounts,
  };
}

export function listJobs(scope?: RecruitScope): Promise<JobRow[]> {
  ensureAutoSync();
  return mockRequest(() =>
    scopedJobs(scope)
      .map(toRow)
      .sort((a, b) => {
        const rank: Record<JobStatus, number> = { open: 0, draft: 1, "on-hold": 2, closed: 3 };
        return (
          rank[a.status] - rank[b.status] ||
          (b.openedAt ?? b.createdAt).localeCompare(a.openedAt ?? a.createdAt)
        );
      }),
  );
}

export function getJob(id: string): Promise<JobRow> {
  ensureAutoSync();
  return mockRequest(() => toRow(must(jobOf(id), "Job opening")));
}

export interface JobInput {
  title: string;
  positionId: string;
  entityId: string;
  branchId: string;
  departmentId: string;
  employmentType: Job["employmentType"];
  contractMonths: number | null;
  workplace: Job["workplace"];
  headcount: number;
  salaryMin: number;
  salaryMax: number;
  closingDate: string | null;
  hiringManagerId: string;
  recruiterId: string;
  interviewerIds: string[];
  education: EducationLevel;
  minExperience: number;
  ageMin: number;
  ageMax: number;
  skills: string[];
  content: JobContent;
  screeningQuestions: ScreeningQuestion[];
  rules: Job["rules"];
  assessmentName: string;
  channels: Channel[];
  jobstreet: {
    adType: AdType;
    workType: WorkType;
    category: string;
    subcategory: string;
    location: string;
    showSalary: boolean;
  } | null;
  referralBonus: number | null;
  requisitionId: string | null;
}

function validateJob(input: JobInput) {
  if (!input.title.trim()) fail("Enter a job title.");
  if (input.headcount < 1) fail("Headcount must be at least 1.");
  if (input.salaryMin <= 0 || input.salaryMax < input.salaryMin)
    fail("Check the salary range: the maximum must be at least the minimum.");
  const umk = branchById(input.branchId)?.umk ?? 0;
  if (input.salaryMin < umk)
    fail(`The minimum salary is below the UMK for this site (Rp ${umk.toLocaleString("id-ID")}).`);
}

let jobSeq = 39;
export function createJob(input: JobInput, publish: boolean, actorId: string): Promise<Job> {
  return mockRequest(() => {
    validateJob(input);
    const fam = familyForPosition(input.positionId, input.departmentId);
    const profile = FAMILIES[fam];
    if (publish && input.channels.includes("jobstreet")) {
      if (!db.jobstreet.connected)
        fail("Connect your JobStreet account before publishing to JobStreet.");
      if (!input.content.benefits.length) fail("JobStreet requires at least one benefit.");
      const ad = input.jobstreet?.adType ?? "Classic";
      if (db.jobstreet.credits[ad] < 1)
        fail(`No ${ad} ad credits left. Choose another ad type or buy credits.`);
    }
    const library = FAMILIES[fam].assessment;
    const job: Job = {
      id: `job-${String(++jobSeq).padStart(2, "0")}`,
      code: `JOB-2026-${String(jobSeq).padStart(3, "0")}`,
      title: input.title.trim(),
      positionId: input.positionId,
      family: fam,
      entityId: input.entityId,
      branchId: input.branchId,
      departmentId: input.departmentId,
      employmentType: input.employmentType,
      contractMonths: input.contractMonths,
      workplace: input.workplace,
      headcount: input.headcount,
      salaryMin: input.salaryMin,
      salaryMax: input.salaryMax,
      education: input.education,
      minExperience: input.minExperience,
      ageMin: input.ageMin,
      ageMax: input.ageMax,
      skills: input.skills,
      summary: input.content.summary,
      responsibilities: input.content.responsibilities,
      requirementsText: input.content.requirements,
      benefits: input.content.benefits,
      sellingPoints: input.content.sellingPoints,
      requirements: buildRequirements({
        education: input.education,
        minExperience: input.minExperience,
        skills: input.skills,
        family: fam,
        template: profile.template,
      }),
      status: publish ? "open" : "draft",
      createdAt: nowIso(),
      openedAt: publish ? nowIso() : null,
      closedAt: null,
      closingDate: input.closingDate,
      createdById: actorId,
      recruiterId: input.recruiterId,
      hiringManagerId: input.hiringManagerId,
      interviewerIds: input.interviewerIds,
      template: profile.template,
      assessment: {
        ...library,
        name: input.assessmentName || library.name,
        questions: [...library.questions],
      },
      screeningQuestions: input.screeningQuestions,
      rules: input.rules,
      channels: input.channels,
      jobstreet:
        input.channels.includes("jobstreet") && input.jobstreet
          ? {
              status: "submitting",
              jobStreetId: null,
              postedAt: null,
              expiresAt: null,
              views: 0,
              applyStarts: 0,
              daily: Array(14).fill(0),
              ...input.jobstreet,
            }
          : null,
      referralBonus: input.channels.includes("referral") ? input.referralBonus : null,
      requisitionId: input.requisitionId,
      aiDraft: false,
    };
    db.jobs.push(job);
    if (publish) {
      if (job.jobstreet) {
        db.jobstreet.credits[job.jobstreet.adType] -= 1;
        submitToJobStreet(job);
      }
      log("job", `${job.title} published to ${channelList(job.channels)}`, job.id);
    } else {
      job.jobstreet = null;
      log("job", `${job.title} saved as draft`, job.id);
    }
    return job;
  }, 500);
}

function channelList(ch: Channel[]) {
  const names = ch.map((c) =>
    c === "jobstreet" ? "JobStreet" : c === "career-page" ? "career page" : "employee referral",
  );
  return names.length > 1
    ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`
    : (names[0] ?? "no channels");
}

export function updateJob(
  id: string,
  patch: Partial<
    Pick<
      Job,
      | "headcount"
      | "closingDate"
      | "hiringManagerId"
      | "interviewerIds"
      | "rules"
      | "salaryMin"
      | "salaryMax"
      | "summary"
      | "responsibilities"
      | "requirementsText"
      | "benefits"
      | "screeningQuestions"
      | "referralBonus"
    >
  >,
): Promise<Job> {
  return mockRequest(() => {
    const j = must(jobOf(id), "Job opening");
    if (patch.headcount !== undefined && patch.headcount < 1) fail("Headcount must be at least 1.");
    if (
      patch.salaryMin !== undefined &&
      patch.salaryMax !== undefined &&
      patch.salaryMax < patch.salaryMin
    )
      fail("The maximum salary must be at least the minimum.");
    Object.assign(j, patch);
    if (patch.summary !== undefined) j.aiDraft = false;
    log("job", `${j.title} settings updated`, j.id);
    return j;
  });
}

export function setJobStatus(id: string, status: JobStatus, reason?: string): Promise<Job> {
  return mockRequest(() => {
    const j = must(jobOf(id), "Job opening");
    if (status === j.status) return j;
    if (status === "open" && j.status === "draft") fail("Publish the draft to open it.");
    j.status = status;
    if (status === "closed") {
      j.closedAt = nowIso();
      if (j.jobstreet && j.jobstreet.status !== "expired") j.jobstreet.status = "removed";
      log("job", `${j.title} closed${reason ? `: ${reason}` : ""}`, j.id);
    } else if (status === "on-hold") {
      if (j.jobstreet?.status === "live") j.jobstreet.status = "removed";
      log("job", `${j.title} put on hold${reason ? `: ${reason}` : ""}`, j.id);
    } else if (status === "open") {
      j.closedAt = null;
      if (j.jobstreet && j.jobstreet.status !== "live") {
        if (db.jobstreet.credits[j.jobstreet.adType] < 1)
          fail(`No ${j.jobstreet.adType} ad credits left to repost the JobStreet ad.`);
        db.jobstreet.credits[j.jobstreet.adType] -= 1;
        submitToJobStreet(j);
      }
      log("job", `${j.title} reopened`, j.id);
    }
    return j;
  });
}

export function publishDraft(id: string, adType: AdType = "Classic"): Promise<Job> {
  return mockRequest(() => {
    const j = must(jobOf(id), "Job opening");
    if (j.status !== "draft") fail("This job is already published.");
    if (!j.benefits.length) fail("Add at least one benefit before publishing.");
    if (j.channels.includes("jobstreet") && db.jobstreet.connected === false)
      fail("Connect JobStreet before publishing to it.");
    if (j.channels.includes("jobstreet") && db.jobstreet.credits[adType] < 1)
      fail(`No ${adType} ad credits left. Buy credits in JobStreet settings.`);
    j.status = "open";
    j.openedAt = nowIso();
    j.aiDraft = false;
    if (!j.closingDate) j.closingDate = day(30);
    if (j.channels.includes("jobstreet")) {
      const fam = FAMILIES[j.family];
      j.jobstreet = {
        status: "submitting",
        adType,
        jobStreetId: null,
        workType: j.employmentType === "Permanent" ? "Full time" : fam.jobstreet.workType,
        category: fam.jobstreet.category,
        subcategory: fam.jobstreet.subcategory,
        location: JOBSTREET_LOCATIONS[j.branchId] ?? "Jakarta Raya",
        showSalary: j.template === "production",
        postedAt: null,
        expiresAt: null,
        views: 0,
        applyStarts: 0,
        daily: Array(14).fill(0),
      };
      db.jobstreet.credits[adType] -= 1;
      submitToJobStreet(j);
    }
    log("job", `${j.title} published to ${channelList(j.channels)}`, j.id);
    return j;
  }, 400);
}

/** Extends a live JobStreet ad by 30 days, using one credit of the same ad type. */
export function renewJobStreetAd(id: string): Promise<Job> {
  return mockRequest(() => {
    const j = must(jobOf(id), "Job opening");
    const p = j.jobstreet;
    if (!p || p.status !== "live") fail("This job has no live JobStreet ad.");
    if (db.jobstreet.credits[p!.adType] < 1)
      fail(`No ${p!.adType} ad credits left. Buy credits in JobStreet settings.`);
    db.jobstreet.credits[p!.adType] -= 1;
    p!.expiresAt = new Date(
      Math.max(Date.now(), new Date(p!.expiresAt ?? Date.now()).getTime()) + 30 * 86_400_000,
    ).toISOString();
    if (j.closingDate && j.closingDate < p!.expiresAt.slice(0, 10))
      j.closingDate = p!.expiresAt.slice(0, 10);
    log(
      "jobstreet",
      `JobStreet ad for ${j.title} renewed until ${p!.expiresAt.slice(0, 10)}`,
      j.id,
    );
    return j;
  }, 900);
}

export function duplicateJob(id: string, actorId: string): Promise<Job> {
  return mockRequest(() => {
    const src = must(jobOf(id), "Job opening");
    const copy: Job = structuredClone(src);
    copy.id = `job-${String(++jobSeq).padStart(2, "0")}`;
    copy.code = `JOB-2026-${String(jobSeq).padStart(3, "0")}`;
    copy.status = "draft";
    copy.createdAt = nowIso();
    copy.openedAt = null;
    copy.closedAt = null;
    copy.closingDate = null;
    copy.createdById = actorId;
    copy.jobstreet = null;
    copy.aiDraft = false;
    db.jobs.push(copy);
    log("job", `${src.title} duplicated as a new draft`, copy.id);
    return copy;
  });
}

/** The AI job ad writer. */
export function generateJobContent(input: JobContentInput): Promise<JobContent> {
  return mockRequest(() => writeJobContent(input), 1900);
}

export function defaultsForPosition(positionId: string, departmentId: string) {
  const fam = FAMILIES[familyForPosition(positionId, departmentId)];
  return {
    family: fam.family,
    template: fam.template,
    education: fam.education,
    minExperience: fam.minExperience,
    skills: fam.skills.slice(0, 4),
    skillOptions: fam.skills,
    assessment: fam.assessment,
    screening: fam.screening,
    jobstreet: fam.jobstreet,
    benefits: benefitsFor(fam.template),
  };
}

// ── JobStreet ─────────────────────────────────────────────────────────────
export function getJobStreetAccount() {
  ensureAutoSync();
  return mockRequest(() => ({
    ...db.jobstreet,
    liveAds: db.jobs.filter((j) => j.jobstreet?.status === "live").length,
    pendingAds: db.jobs.filter(
      (j) => j.jobstreet && ["submitting", "pending-review"].includes(j.jobstreet.status),
    ).length,
    syncLog: db.jobstreet.syncLog
      .slice(0, 10)
      .map((s) => ({ ...s, jobTitle: jobOf(s.jobId)?.title ?? "Job" })),
    adCost: AD_COST,
  }));
}

export function updateJobStreetSettings(
  patch: Partial<Pick<typeof db.jobstreet, "autoImport" | "autoScreen">>,
) {
  return mockRequest(() => Object.assign(db.jobstreet, patch));
}

export function connectJobStreet(hirerId: string, actorId: string) {
  return mockRequest(() => {
    if (!/^SEEK-HIRER-\d{6}$/.test(hirerId.trim()))
      fail("Enter a valid SEEK Hirer ID, for example SEEK-HIRER-384217.");
    Object.assign(db.jobstreet, {
      connected: true,
      hirerId: hirerId.trim(),
      connectedById: actorId,
      connectedAt: nowIso(),
      lastSyncAt: nowIso(),
    });
    log("jobstreet", "JobStreet account connected");
    return db.jobstreet;
  }, 1200);
}

export function disconnectJobStreet() {
  return mockRequest(() => {
    db.jobstreet.connected = false;
    log("jobstreet", "JobStreet account disconnected");
  });
}

export function buyAdCredits(adType: AdType, qty: number) {
  return mockRequest(() => {
    if (qty < 1) fail("Choose at least 1 credit.");
    db.jobstreet.credits[adType] += qty;
    log("jobstreet", `${qty} JobStreet ${adType} ad credit${qty > 1 ? "s" : ""} purchased`);
    return db.jobstreet.credits;
  }, 700);
}

/** Pulls new applicants for one job (or every live ad) from JobStreet. */
export function syncJobStreet(jobId?: string): Promise<{ imported: number; duplicates: number }> {
  return mockRequest(() => {
    if (!db.jobstreet.connected) fail("JobStreet isn't connected.");
    const targets = jobId
      ? [must(jobOf(jobId), "Job opening")]
      : db.jobs.filter((j) => j.status === "open" && j.jobstreet?.status === "live");
    if (jobId && targets[0]!.jobstreet?.status !== "live")
      fail("This job has no live JobStreet ad to sync.");
    let imported = 0;
    for (const [i, j] of targets.entries()) {
      const n = jobId ? 2 + (Date.now() % 2) : i % 2 === 0 ? 1 : 0;
      if (n) imported += importApplicants(j, n, false).length;
    }
    db.jobstreet.lastSyncAt = nowIso();
    return { imported, duplicates: imported ? 1 : 0 };
  }, 1800);
}

// ── Candidates ────────────────────────────────────────────────────────────
export interface CandidateRow extends Candidate {
  jobTitle: string;
  jobCode: string;
  entityId: string;
  branchId: string;
  nextInterview: Interview | null;
  /** The most recent interview that was held (has a scorecard). */
  lastInterview: Interview | null;
  /** Currently working somewhere, or open to work. */
  employment: "employed" | "open-to-work";
  /** When the candidate could start: the agreed join date, the offer start date or their notice. */
  expectedJoin: string;
  /** Extra detail about where the candidate came from. */
  origin: string;
}

const NOTICE_DAYS: Record<string, number> = {
  Immediately: 7,
  "2 weeks notice": 14,
  "1 month notice": 30,
};

function addDaysIso(iso: string, days: number) {
  const d = new Date(iso);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function originDetail(c: Candidate): string {
  switch (c.source) {
    case "jobstreet":
      return "SEEK Optimised Apply";
    case "career-page":
      return "careers.sbpgroup.co.id";
    case "referral":
      return c.referredById
        ? `Referred by ${employeeById(c.referredById)?.fullName ?? "an employee"}`
        : "Employee referral";
    case "talent-pool":
      return "Previous applicant";
    case "walk-in":
      return "Walk-in interview day";
    case "import":
      return c.importFile ? `CSV import, ${c.importFile}` : "CSV import";
  }
}

function toCandRow(c: Candidate): CandidateRow {
  const j = jobOf(c.jobId)!;
  const mine = db.interviews.filter((i) => i.candidateId === c.id);
  const nextIv = mine
    .filter((i) => i.status === "scheduled" || i.status === "awaiting-booking")
    .sort((a, b) => (a.startsAt ?? "9").localeCompare(b.startsAt ?? "9"))[0];
  const lastIv = mine
    .filter((i) => i.status === "completed")
    .sort((a, b) => (a.startsAt ?? "").localeCompare(b.startsAt ?? ""))
    .at(-1);
  const employed = !!c.history[0] && c.history[0].end === null;
  return {
    ...c,
    jobTitle: j.title,
    jobCode: j.code,
    entityId: j.entityId,
    branchId: j.branchId,
    nextInterview: nextIv ?? null,
    lastInterview: lastIv ?? null,
    employment: employed ? "employed" : "open-to-work",
    expectedJoin:
      c.hired?.joinDate ??
      c.offer?.startDate ??
      addDaysIso(
        new Date(Math.max(Date.now(), new Date(c.appliedAt).getTime())).toISOString(),
        NOTICE_DAYS[c.availability] ?? 14,
      ),
    origin: originDetail(c),
  };
}

export function listCandidates(scope?: RecruitScope, jobId?: string): Promise<CandidateRow[]> {
  return mockRequest(() =>
    scopedCandidates(scope)
      .filter((c) => !jobId || c.jobId === jobId)
      .map(toCandRow)
      .sort((a, b) => b.appliedAt.localeCompare(a.appliedAt)),
  );
}

export interface CandidateDetail {
  candidate: CandidateRow;
  job: Job;
  interviews: Interview[];
  otherApplications: { id: string; jobTitle: string; stage: Stage }[];
}

export function getCandidate(id: string): Promise<CandidateDetail> {
  return mockRequest(() => {
    const c = must(candidateOf(id), "Candidate");
    return {
      candidate: toCandRow(c),
      job: jobOf(c.jobId)!,
      interviews: db.interviews
        .filter((i) => i.candidateId === c.id)
        .sort((a, b) => (a.startsAt ?? a.invitedAt).localeCompare(b.startsAt ?? b.invitedAt)),
      otherApplications: db.candidates
        .filter((x) => x.id !== c.id && x.email === c.email)
        .map((x) => ({ id: x.id, jobTitle: jobOf(x.jobId)?.title ?? "", stage: x.stage })),
    };
  });
}

export function markOpened(id: string) {
  return mockRequest(() => {
    const c = candidateOf(id);
    if (c) c.opened = true;
  });
}

const FORWARD_ONLY_WITH_FLOW: Partial<Record<Stage, string>> = {
  onboarding: "Use Mark as hired once the offer is signed.",
};

export function moveCandidates(ids: string[], stage: Stage, actorId: string): Promise<number> {
  return mockRequest(() => {
    if (!ids.length) fail("Select at least one candidate.");
    if (stage === "rejected") fail("Use Reject so the candidate gets the right email.");
    for (const id of ids) {
      const c = must(candidateOf(id), "Candidate");
      if (stage === "onboarding" && c.offer?.status !== "signed")
        fail(`${c.name}: ${FORWARD_ONLY_WITH_FLOW.onboarding}`);
      if (c.stage === "onboarding") fail(`${c.name} is already hired.`);
    }
    for (const id of ids) {
      const c = candidateOf(id)!;
      if (c.stage === stage) continue;
      const from = c.stage;
      if (from === "rejected" || from === "withdrawn") {
        c.rejection = null;
        c.withdrawnReason = null;
      }
      setStage(c, stage);
      track(c, `Moved from ${STAGE_LABEL[from]} to ${STAGE_LABEL[stage]}`, actorId);
    }
    if (ids.length > 1) {
      const job = jobOf(candidateOf(ids[0]!)!.jobId);
      log("pipeline", `${ids.length} candidates moved to ${STAGE_LABEL[stage]}`, job?.id ?? null);
    }
    return ids.length;
  });
}

export function rejectCandidates(
  ids: string[],
  input: { reason: string; note: string; notify: boolean },
  actorId: string,
): Promise<number> {
  return mockRequest(() => {
    if (!ids.length) fail("Select at least one candidate.");
    if (!input.reason.trim()) fail("Choose a rejection reason.");
    for (const id of ids) {
      const c = must(candidateOf(id), "Candidate");
      if (c.stage === "onboarding") fail(`${c.name} is already hired and can't be rejected.`);
    }
    for (const id of ids) {
      const c = candidateOf(id)!;
      setStage(c, "rejected");
      c.rejection = {
        reason: input.reason,
        note: input.note,
        emailSent: input.notify,
        at: nowIso(),
        byAi: false,
      };
      track(
        c,
        `Rejected: ${input.reason}${input.notify ? ". Rejection email sent." : "."}`,
        actorId,
      );
    }
    const job = jobOf(candidateOf(ids[0]!)!.jobId);
    log(
      "pipeline",
      ids.length > 1
        ? `${ids.length} candidates rejected for ${job?.title}`
        : `${candidateOf(ids[0]!)!.name} rejected for ${job?.title}`,
      job?.id ?? null,
    );
    return ids.length;
  });
}

export function withdrawCandidate(id: string, reason: string, actorId: string) {
  return mockRequest(() => {
    const c = must(candidateOf(id), "Candidate");
    if (!reason.trim()) fail("Enter the reason the candidate withdrew.");
    setStage(c, "withdrawn");
    c.withdrawnReason = reason;
    track(c, `Marked as withdrawn: ${reason}`, actorId);
  });
}

export function reanalyze(id: string): Promise<Candidate> {
  return mockRequest(() => {
    const c = must(candidateOf(id), "Candidate");
    const job = jobOf(c.jobId)!;
    c.ai = scoreCandidate(job, c);
    track(c, `AI re-analysed the CV: score ${c.ai.score}`, "ai");
    return c;
  }, 2200);
}

export function addNote(id: string, text: string, authorId: string) {
  return mockRequest(() => {
    if (!text.trim()) fail("Write a note first.");
    const c = must(candidateOf(id), "Candidate");
    c.notes.unshift({ id: `note-${Date.now()}`, authorId, text: text.trim(), at: nowIso() });
  });
}

export interface AddCandidateInput {
  jobId: string;
  name: string;
  email: string;
  phone: string;
  source: CandidateSource;
  referredById: string | null;
}

/** Adds a candidate by hand (walk-in, referral). Their CV is parsed and screened. */
export function addCandidate(input: AddCandidateInput, actorId: string): Promise<Candidate> {
  return mockRequest(() => {
    const job = must(jobOf(input.jobId), "Job opening");
    if (!input.name.trim()) fail("Enter the candidate's name.");
    if (!/^\S+@\S+\.\S+$/.test(input.email)) fail("Enter a valid email address.");
    if (
      db.candidates.some(
        (c) => c.jobId === job.id && c.email.toLowerCase() === input.email.toLowerCase(),
      )
    )
      fail("This candidate already applied to this job.");
    const c = makeApplicant(job, nextCandidateId(), 1, nowIso(), input.source);
    c.name = input.name.trim();
    c.email = input.email.trim();
    c.phone = input.phone.trim() || c.phone;
    c.referredById = input.source === "referral" ? input.referredById : null;
    c.tags = input.source === "referral" ? ["Referral"] : [];
    c.opened = true;
    c.timeline = [
      {
        id: `tl-add-${Date.now()}`,
        at: nowIso(),
        text: `Added ${SOURCE_VIA[input.source]} by ${employeeById(actorId)?.fullName ?? "recruiter"}`,
        actor: actorId,
      },
    ];
    db.candidates.push(c);
    screen(c, 2400);
    log("pipeline", `${c.name} added to ${job.title}`, job.id, c.id);
    return c;
  }, 600);
}

// ── Assessments ───────────────────────────────────────────────────────────
export function sendAssessment(
  id: string,
  input: { dueDays: number; note: string },
  actorId: string,
) {
  return mockRequest(() => {
    const c = must(candidateOf(id), "Candidate");
    const job = jobOf(c.jobId)!;
    if (["onboarding", "rejected", "withdrawn"].includes(c.stage))
      fail("This candidate is no longer active.");
    const due = new Date(Date.now() + input.dueDays * MS_DAY).toISOString();
    c.assessment = {
      status: "invited",
      name: job.assessment.name,
      kind: job.assessment.kind,
      sentAt: nowIso(),
      dueAt: due,
      completedAt: null,
      score: null,
      breakdown: [],
      videoAnswers: [],
      recommendation: null,
      location:
        job.assessment.kind === "practical"
          ? `${branchById(job.branchId)!.name}, training room`
          : null,
    };
    if (c.stage !== "assessment") setStage(c, "assessment");
    track(
      c,
      `${job.assessment.name} invitation sent${input.note ? ` with note: "${input.note}"` : ""}`,
      actorId,
    );
    log("pipeline", `${job.assessment.name} sent to ${c.name}`, job.id, c.id);
    runAssessment(c, job);
    return c;
  });
}

// ── Interviews ────────────────────────────────────────────────────────────
export interface InterviewRow extends Interview {
  candidateName: string;
  candidateHue: number;
  candidateStage: Stage;
  jobTitle: string;
  entityId: string;
  branchId: string;
}

export function listInterviews(scope?: RecruitScope): Promise<InterviewRow[]> {
  return mockRequest(() => {
    const jobsIn = new Set(scopedJobs(scope).map((j) => j.id));
    return db.interviews
      .filter((i) => jobsIn.has(i.jobId))
      .map((i) => {
        const c = candidateOf(i.candidateId)!;
        const j = jobOf(i.jobId)!;
        return {
          ...i,
          candidateName: c.name,
          candidateHue: c.hue,
          candidateStage: c.stage,
          jobTitle: j.title,
          entityId: j.entityId,
          branchId: j.branchId,
        };
      })
      .sort((a, b) => (a.startsAt ?? a.invitedAt).localeCompare(b.startsAt ?? b.invitedAt));
  });
}

/** AI picks three free slots in the interviewers' calendars. */
export function suggestSlots(
  interviewerIds: string[],
  durationMin: number,
): Promise<{ slots: string[]; reason: string }> {
  return mockRequest(() => {
    const busy = new Set(
      db.interviews
        .filter(
          (i) =>
            i.startsAt &&
            i.status === "scheduled" &&
            i.interviewerIds.some((x) => interviewerIds.includes(x)),
        )
        .map((i) => i.startsAt!.slice(0, 13)),
    );
    const slots: string[] = [];
    const hours = [9, 10, 13, 14, 15];
    for (let d = 1; d <= 6 && slots.length < 3; d++) {
      for (const h of hours) {
        const dt = parseYmd(weekday(d));
        dt.setHours(h, h === 9 ? 30 : 0, 0, 0);
        if (busy.has(dt.toISOString().slice(0, 13))) continue;
        if (slots.some((s) => s.slice(0, 10) === dt.toISOString().slice(0, 10))) continue;
        slots.push(dt.toISOString());
        break;
      }
    }
    const names = interviewerIds
      .map((id) => employeeById(id)?.fullName.split(" ")[0])
      .filter(Boolean)
      .join(" and ");
    return {
      slots,
      reason: `Checked ${names || "the panel"}'s calendars for the next 6 working days and avoided existing interviews. ${durationMin}-minute slots.`,
    };
  }, 1300);
}

export interface ScheduleInput {
  round: InterviewRound;
  mode: "onsite" | "online";
  interviewerIds: string[];
  slots: string[];
  durationMin: number;
  note: string;
}

export function scheduleInterview(
  candidateId: string,
  input: ScheduleInput,
  actorId: string,
): Promise<Interview> {
  return mockRequest(() => {
    const c = must(candidateOf(candidateId), "Candidate");
    const job = jobOf(c.jobId)!;
    if (!input.interviewerIds.length) fail("Add at least one interviewer.");
    if (!input.slots.length) fail("Offer the candidate at least one time slot.");
    if (input.slots.some((s) => new Date(s).getTime() < Date.now()))
      fail("Time slots must be in the future.");
    for (const iv of db.interviews)
      if (
        iv.candidateId === c.id &&
        iv.round === input.round &&
        (iv.status === "awaiting-booking" || iv.status === "scheduled")
      )
        iv.status = "cancelled";
    const iv: Interview = {
      id: nextInterviewId(),
      candidateId: c.id,
      jobId: job.id,
      round: input.round,
      status: "awaiting-booking",
      mode: input.mode,
      location: interviewLocation(job, input.mode),
      meetLink:
        input.mode === "online"
          ? `https://meet.google.com/sbp-${String(Date.now()).slice(-4)}-rec`
          : null,
      startsAt: null,
      durationMin: input.durationMin,
      interviewerIds: input.interviewerIds,
      proposedSlots: [...input.slots].sort(),
      invitedAt: nowIso(),
      bookedAt: null,
      note: input.note,
      scorecards: [],
      aiSummary: null,
    };
    db.interviews.push(iv);
    if (c.stage !== "interview-scheduled") setStage(c, "interview-scheduled");
    track(
      c,
      `${ROUND_LABEL[input.round]} invitation sent with ${input.slots.length} time slot${input.slots.length > 1 ? "s" : ""} to choose from`,
      actorId,
    );
    log(
      "interview",
      `Interview invitation sent: ${c.name}, ${ROUND_LABEL[input.round]}`,
      job.id,
      c.id,
    );
    awaitBooking(iv);
    return iv;
  });
}

export function submitScorecard(
  interviewId: string,
  card: Omit<Scorecard, "at">,
): Promise<Interview> {
  return mockRequest(() => {
    const iv = must(
      db.interviews.find((i) => i.id === interviewId),
      "Interview",
    );
    if (iv.status === "cancelled") fail("This interview was cancelled.");
    if (!card.notes.trim()) fail("Add a short note to support your rating.");
    iv.scorecards = iv.scorecards.filter((s) => s.interviewerId !== card.interviewerId);
    iv.scorecards.push({ ...card, at: nowIso() });
    iv.status = "completed";
    if (!iv.startsAt) iv.startsAt = nowIso();
    summarise(iv);
    const c = candidateOf(iv.candidateId)!;
    track(
      c,
      `${ROUND_LABEL[iv.round]} scorecard submitted by ${employeeById(card.interviewerId)?.fullName ?? "interviewer"}: ${card.recommendation}`,
      card.interviewerId,
    );
    const stillOpen = db.interviews.some(
      (i) =>
        i.candidateId === c.id && (i.status === "scheduled" || i.status === "awaiting-booking"),
    );
    if (c.stage === "interview-scheduled" && !stillOpen) {
      setStage(c, "interviewed");
      track(c, "Moved to interviewed", "system");
    }
    log("interview", `Scorecard submitted for ${c.name}: ${card.recommendation}`, iv.jobId, c.id);
    return iv;
  }, 300);
}

export function cancelInterview(interviewId: string, reason: string, actorId: string) {
  return mockRequest(() => {
    const iv = must(
      db.interviews.find((i) => i.id === interviewId),
      "Interview",
    );
    if (!reason.trim()) fail("Enter a reason. It's included in the email to the candidate.");
    iv.status = "cancelled";
    const c = candidateOf(iv.candidateId)!;
    track(c, `${ROUND_LABEL[iv.round]} cancelled: ${reason}`, actorId);
  });
}

// ── Offers ────────────────────────────────────────────────────────────────
export interface OfferTerms {
  baseSalary: number;
  allowances: { label: string; amount: number }[];
  employmentType: Job["employmentType"];
  contractMonths: number | null;
  probationMonths: number;
  startDate: string;
  expiresAt: string;
}

/** The AI drafts the offer letter from the terms. */
export function draftOffer(candidateId: string, terms: OfferTerms): Promise<string> {
  return mockRequest(() => {
    const c = must(candidateOf(candidateId), "Candidate");
    const job = jobOf(c.jobId)!;
    if (terms.baseSalary <= 0) fail("Enter the basic salary.");
    return draftOfferLetter(job, c, terms);
  }, 2400);
}

export function saveOffer(
  candidateId: string,
  terms: OfferTerms,
  letter: string,
  actorId: string,
): Promise<Offer> {
  return mockRequest(() => {
    const c = must(candidateOf(candidateId), "Candidate");
    const job = jobOf(c.jobId)!;
    if (!letter.trim()) fail("Generate or write the offer letter first.");
    const umk = branchById(job.branchId)?.umk ?? 0;
    if (terms.baseSalary < umk)
      fail(`The basic salary is below the site's UMK (Rp ${umk.toLocaleString("id-ID")}).`);
    if (c.offer && ["sent", "viewed", "signed"].includes(c.offer.status))
      fail("The offer was already sent. Withdraw it before changing the terms.");
    const o: Offer = {
      id: c.offer?.id ?? nextOfferId(),
      status: "draft",
      ...terms,
      letter,
      steps: [
        { approverId: job.hiringManagerId, status: "waiting" },
        { approverId: KEY.hc.id, status: "waiting" },
      ],
      submittedAt: null,
      sentAt: null,
      viewedAt: null,
      signedAt: null,
      declinedReason: null,
      createdAt: c.offer?.createdAt ?? nowIso(),
    };
    c.offer = o;
    if (c.stage !== "offer") setStage(c, "offer");
    track(c, "Offer draft saved", actorId);
    return o;
  });
}

export function requestOfferApproval(candidateId: string, actorId: string): Promise<Offer> {
  return mockRequest(() => {
    const c = must(candidateOf(candidateId), "Candidate");
    const job = jobOf(c.jobId)!;
    const o = c.offer;
    if (!o) fail("Create the offer first.");
    if (!["draft", "rejected"].includes(o.status)) fail("This offer is already in approval.");
    o.status = "pending-approval";
    o.submittedAt = nowIso();
    o.steps = [
      { approverId: job.hiringManagerId, status: "waiting" },
      { approverId: KEY.hc.id, status: "waiting" },
    ];
    // When the requester is the hiring manager, their own step is approved on submit.
    if (job.hiringManagerId === actorId)
      o.steps[0] = {
        ...o.steps[0]!,
        status: "approved",
        actedAt: nowIso(),
        note: "Submitted by the hiring manager",
      };
    track(
      c,
      `Offer submitted for approval: ${employeeById(job.hiringManagerId)?.fullName}, then ${KEY.hc.fullName}`,
      actorId,
    );
    log("offer", `Offer for ${c.name} submitted for approval`, job.id, c.id);
    awaitHiringManager(c, job);
    return o;
  });
}

export function sendOffer(candidateId: string, actorId: string): Promise<Offer> {
  return mockRequest(() => {
    const c = must(candidateOf(candidateId), "Candidate");
    const job = jobOf(c.jobId)!;
    const o = c.offer;
    if (!o) fail("Create the offer first.");
    if (o.status !== "approved")
      fail("The offer needs approval from the hiring manager and Human Capital first.");
    o.status = "sent";
    o.sentAt = nowIso();
    track(c, `Offer sent to ${c.email} for e-signature`, actorId);
    log("offer", `Offer sent to ${c.name} for e-signature`, job.id, c.id);
    awaitSignature(c, job);
    return o;
  }, 500);
}

export function markHired(
  candidateId: string,
  input: { joinDate: string; welcomeEmail: boolean; newJoinerForm: boolean },
  actorId: string,
): Promise<{ jobFilled: boolean }> {
  return mockRequest(() => {
    const c = must(candidateOf(candidateId), "Candidate");
    const job = jobOf(c.jobId)!;
    if (c.offer?.status !== "signed")
      fail("The candidate must sign the offer before you mark them as hired.");
    if (!input.joinDate) fail("Choose a join date.");
    setStage(c, "onboarding");
    c.hired = {
      joinDate: input.joinDate,
      at: nowIso(),
      welcomeEmail: input.welcomeEmail,
      newJoinerForm: input.newJoinerForm,
    };
    track(
      c,
      `Marked as hired, joining ${input.joinDate}. Handed over to onboarding${input.newJoinerForm ? " with the New Joiner form" : ""}.`,
      actorId,
    );
    log("pipeline", `${c.name} hired as ${job.title}`, job.id, c.id);
    const hired = db.candidates.filter(
      (x) => x.jobId === job.id && x.stage === "onboarding",
    ).length;
    return { jobFilled: hired >= job.headcount };
  });
}

// ── Talent pool ───────────────────────────────────────────────────────────
export function listTalentPool(scope?: RecruitScope): Promise<TalentProfile[]> {
  return mockRequest(() =>
    db.talentPool
      .filter((t) => !scope || scope.entityIds.includes(t.entityId))
      .sort((a, b) => b.pooledAt.localeCompare(a.pooledAt)),
  );
}

export function moveToTalentPool(
  candidateId: string,
  tags: string[],
  reason: string,
  actorId: string,
): Promise<TalentProfile> {
  return mockRequest(() => {
    const c = must(candidateOf(candidateId), "Candidate");
    const job = jobOf(c.jobId)!;
    if (c.stage === "onboarding") fail("Hired candidates can't be added to the talent pool.");
    if (db.talentPool.some((t) => t.email === c.email))
      fail(`${c.name} is already in the talent pool.`);
    const t: TalentProfile = {
      id: `tp-${Date.now().toString(36)}`,
      name: c.name,
      email: c.email,
      phone: c.phone,
      gender: c.gender,
      area: c.area,
      city: c.city,
      education: c.education,
      lastRole: c.history[0]?.role ?? "Fresh graduate",
      lastCompany: c.history[0]?.company ?? "-",
      yearsExperience: c.yearsExperience,
      skills: c.skills,
      expectedSalary: c.expectedSalary,
      tags,
      family: job.family,
      previousJobTitle: job.title,
      previousStage: c.furthestStage,
      pooledAt: day(0),
      reason: reason || "Kept for future roles",
      entityId: job.entityId,
      hue: c.hue,
      addedToJobIds: [],
      origin: "application",
    };
    db.talentPool.unshift(t);
    track(c, "Added to the talent pool", actorId);
    return t;
  });
}

function talentAsCandidate(t: TalentProfile, job: Job): Candidate {
  const area = AREAS.find((a) => a.name === t.area);
  const b = branchById(job.branchId)!;
  return {
    id: t.id,
    jobId: job.id,
    name: t.name,
    email: t.email,
    phone: t.phone,
    gender: t.gender,
    birthDate: "2000-01-01",
    area: t.area,
    city: t.city,
    commuteMin: area ? commuteMinutes(area, b) : 60,
    education: t.education,
    history:
      t.lastCompany !== "-"
        ? [
            {
              company: t.lastCompany,
              role: t.lastRole,
              start: day(-t.yearsExperience * 365),
              end: null,
              summary: `Day to day: ${t.skills.slice(0, 2).join(" and ").toLowerCase()}.`,
            },
          ]
        : [],
    yearsExperience: t.yearsExperience,
    skills: t.skills,
    currentSalary: null,
    expectedSalary: t.expectedSalary,
    availability: t.tags.includes("Available immediately") ? "Immediately" : "1 month notice",
    source: "talent-pool",
    referredById: null,
    appliedAt: nowIso(),
    stage: "sourced",
    furthestStage: "sourced",
    stageChangedAt: nowIso(),
    opened: false,
    ai: {
      status: "pending",
      score: 0,
      summary: "",
      strengths: [],
      gaps: [],
      factors: [],
      checks: [],
      analyzedAt: null,
    },
    screeningAnswers: [],
    assessment: null,
    offer: null,
    rejection: null,
    withdrawnReason: null,
    hired: null,
    notes: [],
    timeline: [],
    tags: t.origin === "import" ? [] : ["Previous applicant"],
    hue: t.hue,
    importFile: t.importFile,
  };
}

/** AI re-scores the whole talent pool against one opening. */
export function findMatches(
  jobId: string,
): Promise<
  { talentId: string; score: number; summary: string; strengths: string[]; gaps: string[] }[]
> {
  return mockRequest(() => {
    const job = must(jobOf(jobId), "Job opening");
    return db.talentPool
      .map((t) => {
        const m = scoreCandidate(job, talentAsCandidate(t, job));
        const familyBonus = t.family === job.family ? 6 : -18;
        return {
          talentId: t.id,
          score: Math.max(10, Math.min(98, m.score + familyBonus)),
          summary: m.summary,
          strengths: m.strengths,
          gaps: m.gaps,
        };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 8);
  }, 2100);
}

export function addTalentToJob(
  talentId: string,
  jobId: string,
  actorId: string,
): Promise<Candidate> {
  return mockRequest(() => {
    const t = must(
      db.talentPool.find((x) => x.id === talentId),
      "Talent",
    );
    const job = must(jobOf(jobId), "Job opening");
    if (job.status !== "open") fail("You can only add talent to an open job.");
    if (db.candidates.some((c) => c.jobId === job.id && c.email === t.email))
      fail(`${t.name} is already in this job's pipeline.`);
    const c = talentAsCandidate(t, job);
    c.id = nextCandidateId();
    if (t.origin === "import") c.source = "import";
    c.timeline = [
      {
        id: `tl-tp-${Date.now()}`,
        at: nowIso(),
        text: `Added from the talent pool by ${employeeById(actorId)?.fullName ?? "recruiter"}`,
        actor: actorId,
      },
    ];
    db.candidates.push(c);
    t.addedToJobIds.push(job.id);
    screen(c, 2000);
    log("pipeline", `${t.name} added from the talent pool to ${job.title}`, job.id, c.id);
    return c;
  }, 400);
}

export function removeFromTalentPool(talentId: string) {
  return mockRequest(() => {
    const i = db.talentPool.findIndex((t) => t.id === talentId);
    if (i < 0) fail("Talent not found.");
    db.talentPool.splice(i, 1);
  });
}

// ── Candidate database ────────────────────────────────────────────────────
/** One row in the candidate database: an application, or a talent pool profile. */
export interface DatabaseRow {
  key: string;
  kind: "candidate" | "talent";
  id: string;
  name: string;
  hue: number;
  /** The job applied for, or the role they were last considered for. */
  role: string;
  jobId: string | null;
  stage: Stage | "talent-pool";
  source: CandidateSource;
  origin: string;
  area: string;
  city: string;
  email: string;
  phone: string;
  expectedSalary: number;
  appliedAt: string;
  entityId: string;
  family: RoleFamily;
}

function talentRow(t: TalentProfile): DatabaseRow {
  return {
    key: `t:${t.id}`,
    kind: "talent",
    id: t.id,
    name: t.name,
    hue: t.hue,
    role: t.previousJobTitle,
    jobId: null,
    stage: "talent-pool",
    source: t.origin === "import" ? "import" : "talent-pool",
    origin:
      t.origin === "import"
        ? `CSV import${t.importFile ? `, ${t.importFile}` : ""}`
        : `Reached ${STAGE_LABEL[t.previousStage].toLowerCase()}`,
    area: t.area,
    city: t.city,
    email: t.email,
    phone: t.phone,
    expectedSalary: t.expectedSalary,
    appliedAt: t.pooledAt,
    entityId: t.entityId,
    family: t.family,
  };
}

/** Every candidate ever recorded: all applications plus the talent pool. */
export function listCandidateDatabase(scope?: RecruitScope): Promise<DatabaseRow[]> {
  return mockRequest(() => {
    const apps: DatabaseRow[] = scopedCandidates(scope).map((c) => {
      const j = jobOf(c.jobId)!;
      return {
        key: `c:${c.id}`,
        kind: "candidate",
        id: c.id,
        name: c.name,
        hue: c.hue,
        role: j.title,
        jobId: j.id,
        stage: c.stage,
        source: c.source,
        origin: originDetail(c),
        area: c.area,
        city: c.city,
        email: c.email,
        phone: c.phone,
        expectedSalary: c.expectedSalary,
        appliedAt: c.appliedAt,
        entityId: j.entityId,
        family: j.family,
      };
    });
    const pool = db.talentPool
      .filter((t) => !scope || scope.entityIds.includes(t.entityId))
      .map(talentRow);
    return [...apps, ...pool].sort((a, b) => b.appliedAt.localeCompare(a.appliedAt));
  });
}

export function getTalent(id: string): Promise<TalentProfile> {
  return mockRequest(() =>
    must(
      db.talentPool.find((t) => t.id === id),
      "Talent profile",
    ),
  );
}

export interface ImportRow {
  name: string;
  email: string;
  phone: string;
  city: string;
  expectedSalary: number;
  role: string;
}

function familyForRole(role: string, fallback: RoleFamily): RoleFamily {
  const words = role
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter((w) => w.length > 2);
  const job = db.jobs.find((j) => words.some((w) => j.title.toLowerCase().includes(w)));
  if (job) return job.family;
  const fam = (Object.keys(FAMILIES) as RoleFamily[]).find((f) =>
    words.some((w) => FAMILIES[f].label.toLowerCase().includes(w)),
  );
  return fam ?? fallback;
}

/**
 * Imports candidates from a CSV. With a job they join its pipeline at Sourced
 * and the AI screens them; without one they're added to the talent pool.
 */
export function importCandidates(
  input: { fileName: string; rows: ImportRow[]; jobId: string | null; entityId: string },
  actorId: string,
): Promise<{ imported: number; skipped: number }> {
  return mockRequest(() => {
    if (!input.rows.length) fail("The file has no candidate rows.");
    const job = input.jobId ? must(jobOf(input.jobId), "Job opening") : null;
    if (job && job.status !== "open") fail("You can only import into an open job.");
    let imported = 0;
    let skipped = 0;
    input.rows.forEach((r, i) => {
      const email = r.email.trim().toLowerCase();
      if (!r.name.trim() || !/^\S+@\S+\.\S+$/.test(email)) {
        skipped += 1;
        return;
      }
      const area = AREAS.find((a) => a.name.toLowerCase() === r.city.trim().toLowerCase());
      if (job) {
        if (db.candidates.some((c) => c.jobId === job.id && c.email.toLowerCase() === email)) {
          skipped += 1;
          return;
        }
        const c = makeApplicant(job, nextCandidateId(), 1, nowIso(), "import");
        c.name = r.name.trim();
        c.email = email;
        c.phone = r.phone.trim() || c.phone;
        if (r.city.trim()) {
          c.area = area?.name ?? r.city.trim();
          c.city = area?.city ?? r.city.trim();
          if (area) c.commuteMin = commuteMinutes(area, branchById(job.branchId)!);
        }
        if (r.expectedSalary > 0) c.expectedSalary = r.expectedSalary;
        c.referredById = null;
        c.tags = [];
        c.opened = false;
        c.importFile = input.fileName;
        c.timeline = [
          {
            id: `tl-imp-${Date.now()}-${i}`,
            at: nowIso(),
            text: `Imported from ${input.fileName} by ${employeeById(actorId)?.fullName ?? "recruiter"}`,
            actor: actorId,
          },
        ];
        db.candidates.push(c);
        screen(c, 1800 + i * 500);
      } else {
        if (db.talentPool.some((t) => t.email.toLowerCase() === email)) {
          skipped += 1;
          return;
        }
        const fallback = db.jobs.find((j) => j.entityId === input.entityId)?.family ?? "assembly";
        const fam = familyForRole(r.role, fallback);
        db.talentPool.unshift({
          id: `tp-imp-${Date.now().toString(36)}-${i}`,
          name: r.name.trim(),
          email,
          phone: r.phone.trim() || "-",
          gender: "Female",
          area: area?.name ?? (r.city.trim() || "-"),
          city: area?.city ?? (r.city.trim() || "-"),
          education: {
            level: FAMILIES[fam].education,
            institution: "-",
            major: FAMILIES[fam].majors[0] ?? "-",
            year: new Date().getFullYear() - 3,
          },
          lastRole: r.role.trim() || FAMILIES[fam].label,
          lastCompany: "-",
          yearsExperience: 0,
          skills: FAMILIES[fam].skills.slice(0, 2),
          expectedSalary: r.expectedSalary,
          tags: ["Imported"],
          family: fam,
          previousJobTitle: r.role.trim() || FAMILIES[fam].label,
          previousStage: "sourced",
          pooledAt: day(0),
          reason: `Imported from ${input.fileName}`,
          entityId: input.entityId,
          hue: (email.length * 37) % 360,
          addedToJobIds: [],
          origin: "import",
          importFile: input.fileName,
        });
      }
      imported += 1;
    });
    if (!imported)
      fail("No new candidates to import. Every row was a duplicate or had no valid email.");
    log(
      "pipeline",
      `${imported} candidate${imported === 1 ? "" : "s"} imported from ${input.fileName}${job ? ` into ${job.title}` : " into the talent pool"}`,
      job?.id ?? null,
    );
    return { imported, skipped };
  }, 900);
}

// ── Activity, summary, reports ────────────────────────────────────────────
export function listActivity(scope?: RecruitScope, jobId?: string) {
  return mockRequest(() => {
    const ids = new Set(scopedJobs(scope).map((j) => j.id));
    return db.activity
      .filter((a) => (jobId ? a.jobId === jobId : !a.jobId || ids.has(a.jobId)))
      .slice(0, 40);
  });
}

/** Headline numbers for Home. */
export function recruitmentSummary(entityIds: string[]): Promise<{
  openJobs: number;
  newApplicantsThisWeek: number;
  interviewsToday: number;
  offersPending: number;
}> {
  return mockRequest(() => {
    const scope = { entityIds };
    const jobsIn = scopedJobs(scope);
    const ids = new Set(jobsIn.map((j) => j.id));
    const today = day(0);
    return {
      openJobs: jobsIn.filter((j) => j.status === "open").length,
      newApplicantsThisWeek: db.candidates.filter(
        (c) => ids.has(c.jobId) && new Date(c.appliedAt).getTime() >= weekAgo(),
      ).length,
      interviewsToday: db.interviews.filter(
        (i) =>
          ids.has(i.jobId) &&
          i.status === "scheduled" &&
          i.startsAt &&
          localDay(i.startsAt) === today,
      ).length,
      offersPending: db.candidates.filter(
        (c) => ids.has(c.jobId) && c.offer?.status === "pending-approval",
      ).length,
    };
  });
}

function localDay(iso: string) {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export interface RecruitmentReport {
  funnel: { stage: string; count: number }[];
  bySource: {
    source: CandidateSource;
    applicants: number;
    screened: number;
    interviewed: number;
    hired: number;
    avgScore: number;
  }[];
  timeToHire: {
    jobId: string;
    title: string;
    code: string;
    status: JobStatus;
    branch: string;
    openedAt: string | null;
    hires: number;
    headcount: number;
    avgTimeToHire: number | null;
    timeToFill: number | null;
    acceptanceRate: number | null;
    cost: number;
  }[];
  costPerHire: {
    total: number;
    hires: number;
    perHire: number;
    breakdown: { label: string; amount: number }[];
  };
  offers: { sent: number; accepted: number; declined: number; pending: number; rate: number };
  weekly: { week: string; applicants: number; jobstreet: number }[];
  totals: { applicants: number; hires: number; avgTimeToHire: number; openJobs: number };
}

export function recruitmentReport(scope?: RecruitScope): Promise<RecruitmentReport> {
  return mockRequest(() => {
    const js = scopedJobs(scope).filter((j) => j.status !== "draft");
    const ids = new Set(js.map((j) => j.id));
    const cs = db.candidates.filter((c) => ids.has(c.jobId));
    const order: Stage[] = ACTIVE_STAGES;
    const reached = (c: Candidate, s: Stage) =>
      order.indexOf(c.furthestStage) >= order.indexOf(s) || s === "sourced";
    const funnel = order.map((s) => ({
      stage: STAGE_LABEL[s],
      count: cs.filter((c) => reached(c, s)).length,
    }));
    const sources: CandidateSource[] = [
      "jobstreet",
      "career-page",
      "referral",
      "walk-in",
      "talent-pool",
      "import",
    ];
    const bySource = sources.map((s) => {
      const list = cs.filter((c) => c.source === s);
      return {
        source: s,
        applicants: list.length,
        screened: list.filter((c) => reached(c, "shortlisted")).length,
        interviewed: list.filter((c) => reached(c, "interviewed")).length,
        hired: list.filter((c) => c.stage === "onboarding").length,
        avgScore: list.length
          ? Math.round(list.reduce((a, c) => a + c.ai.score, 0) / list.length)
          : 0,
      };
    });
    const daysBetween = (a: string, b: string) =>
      Math.max(1, Math.round((new Date(b).getTime() - new Date(a).getTime()) / MS_DAY));
    const timeToHire = js.map((j) => {
      const list = cs.filter((c) => c.jobId === j.id);
      const hires = list.filter((c) => c.stage === "onboarding" && c.hired);
      const offersOut = list.filter(
        (c) => c.offer && ["sent", "viewed", "signed", "declined"].includes(c.offer.status),
      );
      const accepted = offersOut.filter((c) => c.offer!.status === "signed").length;
      const decided = offersOut.filter((c) =>
        ["signed", "declined"].includes(c.offer!.status),
      ).length;
      const adCost = j.jobstreet ? AD_COST[j.jobstreet.adType] : 0;
      const referralCost =
        (j.referralBonus ?? 0) * hires.filter((c) => c.source === "referral").length;
      return {
        jobId: j.id,
        title: j.title,
        code: j.code,
        status: j.status,
        branch: branchById(j.branchId)?.name ?? "",
        openedAt: j.openedAt,
        hires: hires.length,
        headcount: j.headcount,
        avgTimeToHire: hires.length
          ? Math.round(
              hires.reduce((a, c) => a + daysBetween(c.appliedAt, c.hired!.at), 0) / hires.length,
            )
          : null,
        timeToFill:
          hires.length && j.openedAt
            ? Math.max(
                ...hires.map((c) => daysBetween(j.openedAt!, c.offer?.signedAt ?? c.hired!.at)),
              )
            : null,
        acceptanceRate: decided ? Math.round((accepted / decided) * 100) : null,
        cost:
          adCost +
          referralCost +
          150_000 * list.filter((c) => c.assessment?.status === "completed").length,
      };
    });
    const hires = cs.filter((c) => c.stage === "onboarding").length;
    const adSpend = js.reduce((a, j) => a + (j.jobstreet ? AD_COST[j.jobstreet.adType] : 0), 0);
    const referral = js.reduce(
      (a, j) =>
        a +
        (j.referralBonus ?? 0) *
          cs.filter((c) => c.jobId === j.id && c.stage === "onboarding" && c.source === "referral")
            .length,
      0,
    );
    const assessments = 150_000 * cs.filter((c) => c.assessment?.status === "completed").length;
    const mcu =
      350_000 *
      cs.filter((c) => c.stage === "onboarding" && jobOf(c.jobId)?.template === "production")
        .length;
    const total = adSpend + referral + assessments + mcu;
    const allOffers = cs.filter(
      (c) => c.offer && ["sent", "viewed", "signed", "declined"].includes(c.offer.status),
    );
    const accepted = allOffers.filter((c) => c.offer!.status === "signed").length;
    const declined = allOffers.filter((c) => c.offer!.status === "declined").length;
    const weekly = Array.from({ length: 8 }, (_, i) => {
      const start = Date.now() - (8 - i) * 7 * MS_DAY;
      const end = start + 7 * MS_DAY;
      const inWeek = cs.filter((c) => {
        const t = new Date(c.appliedAt).getTime();
        return t > start && t <= end;
      });
      const label = new Date(start + MS_DAY).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
      });
      return {
        week: label,
        applicants: inWeek.length,
        jobstreet: inWeek.filter((c) => c.source === "jobstreet").length,
      };
    });
    const hiredRows = timeToHire.filter((r) => r.avgTimeToHire !== null);
    return {
      funnel,
      bySource,
      timeToHire,
      costPerHire: {
        total,
        hires,
        perHire: hires ? Math.round(total / hires) : 0,
        breakdown: [
          { label: "JobStreet ads", amount: adSpend },
          { label: "Referral bonuses", amount: referral },
          { label: "Assessments", amount: assessments },
          { label: "Medical check-ups", amount: mcu },
        ],
      },
      offers: {
        sent: allOffers.length,
        accepted,
        declined,
        pending: allOffers.length - accepted - declined,
        rate: accepted + declined ? Math.round((accepted / (accepted + declined)) * 100) : 0,
      },
      weekly,
      totals: {
        applicants: cs.length,
        hires,
        avgTimeToHire: hiredRows.length
          ? Math.round(hiredRows.reduce((a, r) => a + r.avgTimeToHire!, 0) / hiredRows.length)
          : 0,
        openJobs: js.filter((j) => j.status === "open").length,
      },
    };
  });
}

/** People who can interview or own a hire for a job (managers, HR and supervisors in that company). */
export function hiringTeamOptions(entityId: string) {
  return mockRequest(() => {
    return allEmployees
      .filter(
        (e) =>
          e.active &&
          (e.entityId === entityId || e.departmentId === "dep-hc") &&
          ["lv-2", "lv-3", "lv-4", "lv-5", "lv-6"].includes(e.levelId),
      )
      .map((e) => ({
        id: e.id,
        name: e.fullName,
        positionId: e.positionId,
        departmentId: e.departmentId,
        levelId: e.levelId,
        branchId: e.branchId,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  });
}

/** The usual hiring manager for a position: a manager in the same department, preferring the same site. */
export function suggestHiringManager(
  team: { id: string; departmentId: string; levelId: string; branchId: string }[],
  departmentId: string,
  branchId: string,
) {
  const pref = ["lv-3", "lv-4", "lv-2", "lv-5", "lv-6"];
  const inDept = team.filter((t) => t.departmentId === departmentId);
  const rank = (t: (typeof team)[number]) =>
    pref.indexOf(t.levelId) * 2 + (t.branchId === branchId ? 0 : 1);
  return inDept.sort((a, b) => rank(a) - rank(b))[0]?.id ?? "";
}

export const RECRUITMENT_PEOPLE = { recruiterId: KEY.recruiter.id, hcManagerId: KEY.hc.id };
export const hrInterviewerFor = (branchId: string) => hrFor(branchId).id;
