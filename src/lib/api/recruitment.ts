/**
 * Recruitment API: recruitment runs, the JobStreet ad and LinkedIn post, the candidate
 * pipeline, onboarding into SBP People, and the SBP Database.
 */
import { fail, mockRequest, must } from "@/mocks/runtime";
import {
  branchById,
  departments,
  entityById,
  jobPositions,
  levelById,
  positionById,
} from "@/mocks/data/company";
import { employees, type MaritalStatus, type Ptkp, type ScheduleId } from "@/mocks/data/employees";
import { createEmployee, mppLinkOf, recordMppHire, startMppHiring } from "@/lib/api/employees";
import { addDays, parseYmd, ymd } from "@/mocks/dates";
import {
  ASSET_GROUPS,
  PLATFORMS,
  SHORTLIST_THRESHOLD,
  STAGES,
  type Activity,
  type AssetList,
  type Candidate,
  type JobStreetAd,
  type Platform,
  type PostPlatform,
  type Recruitment,
  type SocialPost,
  type Source,
  type Stage,
} from "@/mocks/recruitment/types";
import { needsHr } from "@/lib/api/recruitment-status";
import { fmtDate } from "@/lib/format";
import {
  cvMatchFor,
  defaultAssets,
  draftAd,
  employmentTerms,
  hash,
  linkedInApplyUrl,
  threadsApplyUrl,
  offerStartDate,
  roleProfile,
  salaryBand,
  workEmailFor,
} from "@/mocks/recruitment/catalog";
import {
  awaitBooking,
  awaitSignature,
  candidateOf,
  db,
  draftOffer,
  deletePosts,
  firstName,
  generatePost,
  isClosed,
  log,
  maybeSendWelcome,
  nowIso,
  publishPost,
  pullApplicants,
  pullFromDatabase,
  pullFromEcommurz,
  pullLinkedInApplicants,
  pullThreadsApplicants,
  recruitmentOf,
  runInterviewReview,
  sendAssessmentInvite,
  setStage,
  shortlist,
  siteAddress,
  submitAd,
  TIMING,
} from "@/mocks/recruitment/store";
import { nextCandidateId, phoneNumber } from "@/mocks/recruitment/seed";
import { createRng } from "@/mocks/rng";

export * from "@/mocks/recruitment/types";
export { onRecruitmentEvent, offerLetterPath, TIMING } from "@/mocks/recruitment/store";
export {
  assessmentQuestions,
  defaultAssets,
  salaryBand,
  workEmailFor,
  CAREERS_HOST,
  JOBSTREET_CLASSIFICATIONS,
  roleProfile,
} from "@/mocks/recruitment/catalog";

// ── Runs ───────────────────────────────────────────────────────────────────
export type StageGroup = "sourced" | "screening" | "interview" | "offer" | "onboarding";
export const STAGE_GROUP: Record<Stage, StageGroup> = {
  sourced: "sourced",
  shortlisted: "sourced",
  assessment: "screening",
  "assessment-review": "screening",
  "interview-scheduled": "interview",
  interviewed: "interview",
  offer: "offer",
  onboarding: "onboarding",
};
export const STAGE_GROUP_LABEL: Record<StageGroup, string> = {
  sourced: "Sourced",
  screening: "Screening",
  interview: "Interview",
  offer: "Offer",
  onboarding: "Onboarding",
};

export interface RecruitmentRow extends Recruitment {
  closed: boolean;
  entityName: string;
  branchName: string;
  candidateCount: number;
  sources: Source[];
  groups: { group: StageGroup; count: number }[];
  rejected: number;
  hired: number;
  /** Candidates waiting on an HR decision or task. */
  todo: number;
  /** Number of the linked headcount request, for example "MPP-2026-014". */
  mppNumber: string | null;
}

function row(r: Recruitment): RecruitmentRow {
  const cs = db.candidates.filter((c) => c.recruitmentId === r.id);
  const counts: Record<StageGroup, number> = {
    sourced: 0,
    screening: 0,
    interview: 0,
    offer: 0,
    onboarding: 0,
  };
  let rejected = 0;
  for (const c of cs) {
    if (c.excluded) rejected++;
    else counts[STAGE_GROUP[c.stage]]++;
  }
  const sources: Source[] = [...r.platforms];
  for (const c of cs) if (!sources.includes(c.source)) sources.push(c.source);
  return {
    ...r,
    closed: isClosed(r),
    entityName: entityById(r.entityId)?.legalName ?? "",
    branchName: branchById(r.branchId)?.name ?? "",
    candidateCount: cs.length,
    sources,
    groups: (Object.keys(counts) as StageGroup[])
      .map((group) => ({ group, count: counts[group] }))
      .filter((g) => g.count > 0),
    rejected,
    hired: cs.filter((c) => c.stage === "onboarding" && !c.excluded).length,
    todo: cs.filter(needsHr).length,
    mppNumber: mppLinkOf(r.mppRequestId)?.number ?? null,
  };
}

export function listRecruitments(entityIds: string[]): Promise<RecruitmentRow[]> {
  return mockRequest(() =>
    db.recruitments
      .filter((r) => entityIds.includes(r.entityId))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(row),
  );
}

export function getRecruitment(id: string): Promise<RecruitmentRow> {
  return mockRequest(() => row(must(recruitmentOf(id), "Recruitment")));
}

/** Roles HR can open a recruitment for, with the sites each can be based at. */
export interface RoleOption {
  positionId: string;
  name: string;
  department: string;
  sites: { branchId: string; label: string }[];
}

export function listRoleOptions(entityIds: string[]): RoleOption[] {
  return jobPositions
    .filter((p) => (levelById(p.levelId)?.rank ?? 9) >= 3)
    .map((p) => {
      const dept = p.departmentId;
      const sites = ["br-asemka", "br-kapuk", "br-cikupa", "br-kalideres", "br-cikarang"]
        .map((id) => branchById(id)!)
        .filter((b) => entityIds.includes(b.entityId))
        .filter((b) => deptEntities(dept).includes(b.entityId))
        .map((b) => ({
          branchId: b.id,
          label: `${entityById(b.entityId)?.legalName}, ${b.name}`,
        }));
      return {
        positionId: p.id,
        name: p.name,
        department: deptName(dept),
        sites,
      };
    })
    .filter((o) => o.sites.length > 0)
    .sort((a, b) => a.name.localeCompare(b.name));
}

const deptEntities = (id: string) => departments.find((d) => d.id === id)?.entityIds ?? [];
const deptName = (id: string) => departments.find((d) => d.id === id)?.name ?? "";

export interface OpenRecruitmentResult {
  recruitment: RecruitmentRow;
  /** Candidates pulled from the SBP Database at launch. */
  databaseAdded: number;
  /** Of those, CVs being scored in the background. */
  databaseAnalyzing: number;
  /** Profiles found on Ecommurz at launch. */
  ecommurzAdded: number;
}

function blankPost(): SocialPost {
  return {
    status: "generating",
    content: "",
    posterUrls: [],
    lastFeedback: null,
    revision: 1,
    applyUrl: "",
    url: null,
    postedAt: null,
    deletedAt: null,
    engagement: null,
  };
}

/** How many Ecommurz profiles one launch or sync brings in. */
export const ECOMMURZ_LAUNCH_LIMIT = 4;
export const ECOMMURZ_SYNC_LIMIT = 2;

/** How many SBP Database profiles one launch or sync pulls in at most. */
export const DATABASE_LAUNCH_LIMIT = 5;
export const DATABASE_SYNC_LIMIT = 3;

export function openRecruitment(input: {
  positionId: string;
  branchId: string;
  openedById: string;
  platforms: Platform[];
  /** Set when opened from an approved headcount request in Manpower planning. */
  mppRequestId?: string;
}): Promise<OpenRecruitmentResult> {
  return mockRequest(() => {
    const pos = must(positionById(input.positionId), "Role");
    const br = must(branchById(input.branchId), "Site");
    const mpp = input.mppRequestId ? mppLinkOf(input.mppRequestId) : null;
    if (input.mppRequestId && !mpp) fail("This headcount request isn't approved.");
    if (mpp && (mpp.positionId !== pos.id || mpp.branchId !== br.id))
      fail(`${mpp.number} is for a different role or site.`);
    const platforms = PLATFORMS.filter((p) => input.platforms.includes(p));
    if (!platforms.length) fail("Pick at least one platform to search.");
    if (
      db.recruitments.some((r) => r.positionId === pos.id && r.branchId === br.id && !isClosed(r))
    )
      fail(`There's already an open recruitment for ${pos.name} at ${br.name}.`);
    const base = {
      positionId: pos.id,
      role: pos.name,
      entityId: br.entityId,
      branchId: br.id,
      departmentId: pos.departmentId,
    };
    const r: Recruitment = {
      id: `rec-${Date.now().toString(36)}`,
      ...base,
      status: "open",
      createdAt: nowIso(),
      closedAt: null,
      openedById: input.openedById,
      platforms,
      lastSyncAt: null,
      lastDatabaseSyncAt: null,
      lastLinkedInSyncAt: null,
      ad: {
        ...draftAd(base),
        status: "draft",
        editedAt: null,
        jobStreetId: null,
        url: null,
        submittedAt: null,
        liveAt: null,
        expiresAt: null,
        stats: null,
      },
      lastThreadsSyncAt: null,
      lastEcommurzSyncAt: null,
      linkedin: platforms.includes("linkedin") ? blankPost() : null,
      threads: platforms.includes("threads") ? blankPost() : null,
      threadsComments: [],
      ...(mpp ? { mppRequestId: mpp.id, headcount: mpp.headcount } : {}),
    };
    if (mpp) startMppHiring(mpp.id);
    db.recruitments.unshift(r);
    log("Recruitment opened", `${pos.name}, ${br.name}`, r.id, null);
    if (r.linkedin) {
      r.linkedin.applyUrl = linkedInApplyUrl(r.id);
      generatePost(r, "linkedin", TIMING.postDraft);
    }
    if (r.threads) {
      r.threads.applyUrl = threadsApplyUrl(r.id);
      generatePost(r, "threads", TIMING.postDraft + 1500);
    }
    let ecommurzAdded = 0;
    if (platforms.includes("ecommurz")) {
      ecommurzAdded = pullFromEcommurz(r, ECOMMURZ_LAUNCH_LIMIT).length;
      log("Synced Ecommurz", `${pos.name}, ${ecommurzAdded} new profiles`, r.id, null);
    }
    let databaseAdded = 0;
    let databaseAnalyzing = 0;
    if (platforms.includes("database")) {
      const pulled = pullFromDatabase(r, DATABASE_LAUNCH_LIMIT);
      databaseAdded = pulled.added.length;
      databaseAnalyzing = pulled.analyzing;
      log(
        "Synced SBP Database",
        `${pos.name}, ${databaseAdded} new candidate${databaseAdded === 1 ? "" : "s"}`,
        r.id,
        null,
      );
    }
    return { recruitment: row(r), databaseAdded, databaseAnalyzing, ecommurzAdded };
  }, 500);
}

/** The JobStreet fields HR can change before posting. */
export type AdInput = Pick<
  JobStreetAd,
  | "title"
  | "location"
  | "classification"
  | "subClassification"
  | "workType"
  | "workArrangement"
  | "payMin"
  | "payMax"
  | "showPay"
  | "payDescription"
  | "adType"
  | "summary"
  | "description"
  | "sellingPoints"
  | "questions"
>;

export function updateAd(id: string, input: AdInput): Promise<RecruitmentRow> {
  return mockRequest(() => {
    const r = must(recruitmentOf(id), "Recruitment");
    if (r.ad.status !== "draft")
      fail("Only a draft ad can be edited here. Edit a live ad on JobStreet.");
    if (!input.title.trim()) fail("Enter the job title.");
    if (!input.summary.trim()) fail("Enter the job summary.");
    if (input.summary.length > 150) fail("Keep the summary to 150 characters.");
    if (!input.description.trim()) fail("Enter the job description.");
    if (!(input.payMin > 0) || input.payMax < input.payMin)
      fail("Enter a pay range where the maximum is at least the minimum.");
    Object.assign(r.ad, input, {
      sellingPoints: input.sellingPoints.map((x) => x.trim()).filter(Boolean),
      questions: input.questions.filter((q) => q.question.trim()),
      editedAt: nowIso(),
    });
    log("Edited JobStreet ad", r.role, r.id, null);
    return row(r);
  });
}

/** Posts the draft to JobStreet. */
export function postAd(id: string): Promise<RecruitmentRow> {
  return mockRequest(() => {
    const r = must(recruitmentOf(id), "Recruitment");
    if (r.ad.status !== "draft") fail("This ad has already been posted.");
    submitAd(r);
    log("Posted JobStreet ad", `${r.role}, submitted to SEEK`, r.id, null);
    return row(r);
  }, 500);
}

const POST_NAME: Record<PostPlatform, string> = { linkedin: "LinkedIn", threads: "Threads" };

export function approvePost(id: string, platform: PostPlatform): Promise<RecruitmentRow> {
  return mockRequest(() => {
    const r = must(recruitmentOf(id), "Recruitment");
    if (r[platform]?.status !== "awaiting-approval") fail("This post isn't waiting for approval.");
    publishPost(r, platform);
    return row(r);
  }, 600);
}

export function sendPostFeedback(
  id: string,
  platform: PostPlatform,
  text: string,
): Promise<RecruitmentRow> {
  return mockRequest(() => {
    const r = must(recruitmentOf(id), "Recruitment");
    if (!text.trim()) fail("Write what AI should change.");
    const post = r[platform];
    if (post?.status !== "awaiting-approval") fail("This post isn't waiting for approval.");
    post.lastFeedback = text.trim();
    post.revision += 1;
    generatePost(r, platform, TIMING.postRevise);
    log(`Sent feedback on the ${POST_NAME[platform]} post`, r.role, r.id, null);
    return row(r);
  });
}

export function closeRecruitment(id: string): Promise<RecruitmentRow> {
  return mockRequest(() => {
    const r = must(recruitmentOf(id), "Recruitment");
    r.status = "closed";
    r.closedAt = nowIso();
    if (["live", "in-review", "submitting"].includes(r.ad.status)) r.ad.status = "deleted";
    deletePosts(r);
    log("Recruitment closed", r.role, r.id, null);
    return row(r);
  });
}

export function syncApplicants(
  id: string,
): Promise<{ added: number; recruitment: RecruitmentRow }> {
  return mockRequest(() => {
    const r = must(recruitmentOf(id), "Recruitment");
    if (isClosed(r)) fail("This recruitment is closed.");
    if (!r.platforms.includes("jobstreet")) fail("This recruitment doesn't search JobStreet.");
    if (r.ad.status !== "live") fail("The JobStreet ad isn't live yet.");
    const added = pullApplicants(r);
    log("Synced JobStreet applicants", `${r.role}, ${added.length} new`, r.id, null);
    return { added: added.length, recruitment: row(r) };
  }, 900);
}

/** Pulls in new applications from the LinkedIn post's link. */
export function syncLinkedIn(id: string): Promise<{ added: number; recruitment: RecruitmentRow }> {
  return mockRequest(() => {
    const r = must(recruitmentOf(id), "Recruitment");
    if (isClosed(r)) fail("This recruitment is closed.");
    if (r.linkedin?.status !== "live") fail("The LinkedIn post isn't live yet.");
    const added = pullLinkedInApplicants(r);
    log("Synced LinkedIn applicants", `${r.role}, ${added.length} new`, r.id, null);
    return { added: added.length, recruitment: row(r) };
  }, 900);
}

/** Pulls in new applications from the Threads post's link. */
export function syncThreads(id: string): Promise<{ added: number; recruitment: RecruitmentRow }> {
  return mockRequest(() => {
    const r = must(recruitmentOf(id), "Recruitment");
    if (isClosed(r)) fail("This recruitment is closed.");
    if (r.threads?.status !== "live") fail("The Threads post isn't live yet.");
    const added = pullThreadsApplicants(r);
    log("Synced Threads applicants", `${r.role}, ${added.length} new`, r.id, null);
    return { added: added.length, recruitment: row(r) };
  }, 900);
}

/** Searches Ecommurz again for more matching profiles. */
export function syncEcommurz(id: string): Promise<{ added: number; recruitment: RecruitmentRow }> {
  return mockRequest(() => {
    const r = must(recruitmentOf(id), "Recruitment");
    if (isClosed(r) || !r.platforms.includes("ecommurz"))
      fail("Only an open recruitment that searches Ecommurz can sync.");
    const added = pullFromEcommurz(r, ECOMMURZ_SYNC_LIMIT);
    log("Synced Ecommurz", `${r.role}, ${added.length} new profiles`, r.id, null);
    return { added: added.length, recruitment: row(r) };
  }, 900);
}

/** Pulls up to 3 more matching profiles from the SBP Database into an open run. */
export function syncDatabase(
  id: string,
): Promise<{ added: number; analyzing: number; recruitment: RecruitmentRow }> {
  return mockRequest(() => {
    const r = must(recruitmentOf(id), "Recruitment");
    if (isClosed(r) || !r.platforms.includes("database"))
      fail("Only an open recruitment that searches the SBP Database can sync.");
    const { added, analyzing } = pullFromDatabase(r, DATABASE_SYNC_LIMIT);
    log(
      "Synced SBP Database",
      `${r.role}, ${added.length} new candidate${added.length === 1 ? "" : "s"}`,
      r.id,
      null,
    );
    return { added: added.length, analyzing, recruitment: row(r) };
  }, 900);
}

// ── Candidates ─────────────────────────────────────────────────────────────
export function listCandidates(recruitmentId: string): Promise<Candidate[]> {
  return mockRequest(() =>
    db.candidates
      .filter((c) => c.recruitmentId === recruitmentId)
      .sort((a, b) => b.appliedAt.localeCompare(a.appliedAt)),
  );
}

export function getCandidate(id: string): Promise<Candidate> {
  return mockRequest(() => must(candidateOf(id), "Candidate"));
}

function update(id: string, fn: (c: Candidate) => void, delay = 0): Promise<Candidate> {
  return mockRequest(() => {
    const c = must(candidateOf(id), "Candidate");
    fn(c);
    return c;
  }, delay);
}

/** HR opened the card: clears the New flag. */
export const markOpened = (id: string) =>
  update(id, (c) => {
    c.firstOpenedAt = c.firstOpenedAt ?? nowIso();
  });

function scoreNow(c: Candidate) {
  const rec = recruitmentOf(c.recruitmentId);
  const prev = c.cvMatch?.score;
  const base = prev ?? 48 + (hash(c.id + c.name) % 44);
  const score = Math.max(20, Math.min(96, base + (prev != null ? (hash(nowIso()) % 7) - 3 : 0)));
  c.cvMatch = cvMatchFor(c, score, nowIso(), rec?.branchId);
  if (
    c.stage === "sourced" &&
    !c.excluded &&
    score >= SHORTLIST_THRESHOLD &&
    rec &&
    !isClosed(rec)
  ) {
    shortlist(c);
    log(
      "Shortlisted candidate",
      `${c.name}, ${c.appliedFor} (CV match ${score}%)`,
      c.recruitmentId,
      c.id,
    );
  }
}

export const analyzeCv = (id: string) => update(id, scoreNow, 1800);

export const markCvReceived = (id: string) =>
  update(
    id,
    (c) => {
      c.cv = {
        fileName: `CV_${c.name.replace(/\s+/g, "_")}.pdf`,
        url: `/docs/recruitment-cv/${c.id}`,
      };
      scoreNow(c);
    },
    900,
  );

export const approveSourced = (id: string) =>
  update(id, (c) => {
    if (c.stage !== "sourced") fail("This candidate has already moved on.");
    if (c.excluded) fail("Undo the rejection first.");
    shortlist(c);
    log("Shortlisted candidate", `${c.name}, ${c.appliedFor}`, c.recruitmentId, c.id);
  });

export const rejectCandidate = (id: string, sendEmail: boolean, feedback: string) =>
  update(id, (c) => {
    if (!feedback.trim()) fail("Write why this candidate is being rejected.");
    if (c.stage === "onboarding") fail("This candidate has already signed the offer.");
    c.excluded = true;
    c.rejectionFeedback = feedback.trim();
    c.rejectedAt = nowIso();
    c.rejectionEmailSentAt = sendEmail && c.email ? nowIso() : null;
    log(
      "Candidate rejected",
      `${c.name}, ${c.appliedFor}${sendEmail ? ", email sent" : ""}`,
      c.recruitmentId,
      c.id,
    );
  });

export const undoReject = (id: string) =>
  update(id, (c) => {
    if (c.rejectionEmailSentAt)
      fail("The rejection email already went out, so this can't be undone.");
    c.excluded = false;
    c.rejectionFeedback = null;
    c.rejectedAt = null;
  });

export const resendAssessmentInvite = (id: string) =>
  update(id, (c) => {
    if (!c.assessment) fail("No assessment to send.");
    sendAssessmentInvite(c, 3000, false);
  });

export const approveAssessment = (id: string) =>
  update(id, (c) => {
    if (c.stage !== "assessment-review") fail("This candidate isn't in Assessment review.");
    setStage(c, "interview-scheduled");
    c.interview = null;
    log("Approved for interview", `${c.name}, ${c.appliedFor}`, c.recruitmentId, c.id);
  });

export const sendInterviewInvite = (
  id: string,
  bookingLink: string,
  format: "online" | "offline",
) =>
  update(
    id,
    (c) => {
      if (!/^https?:\/\/\S+\.\S+/.test(bookingLink.trim())) fail("Enter a valid booking link.");
      const rec = recruitmentOf(c.recruitmentId);
      c.interview = {
        status: "awaiting-booking",
        bookingLink: bookingLink.trim(),
        format,
        location: format === "online" ? "Google Meet" : siteAddress(rec),
        invitedAt: nowIso(),
        startsAt: null,
        meetLink: null,
        completedAt: null,
        review: null,
      };
      awaitBooking(c);
      log("Interview invite sent", `${c.name}, ${format}`, c.recruitmentId, c.id);
    },
    400,
  );

export const requestNewSlot = (id: string) =>
  update(id, (c) => {
    const iv = must(c.interview, "Interview");
    iv.status = "reschedule-requested";
    iv.startsAt = null;
    iv.meetLink = null;
    iv.invitedAt = nowIso();
    awaitBooking(c);
  });

export const markInterviewCompleted = (id: string) =>
  update(id, (c) => {
    const iv = must(c.interview, "Interview");
    if (iv.status !== "scheduled") fail("The interview isn't booked yet.");
    iv.completedAt = nowIso();
    iv.review = null;
    setStage(c, "interviewed");
    runInterviewReview(c);
    log("Interview completed", `${c.name}, ${c.appliedFor}`, c.recruitmentId, c.id);
  });

export const moveToOffer = (id: string, salary: number) =>
  update(id, (c) => {
    if (!Number.isFinite(salary) || salary <= 0) fail("Enter the offer salary.");
    const rec = recruitmentOf(c.recruitmentId);
    if (salary < (branchById(rec?.branchId ?? "")?.umk ?? 0))
      fail("The offer salary can't be below the site's UMK.");
    setStage(c, "offer");
    const prev = c.offer?.revision ?? 0;
    c.offer = {
      status: "generating",
      salary,
      ...employmentTerms(c.positionId),
      startDate: offerStartDate(c, nowIso()),
      feedback: null,
      revision: prev + 1,
      token: `${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-3)}`,
      draftedAt: null,
      sentAt: null,
      openedAt: null,
      signedAt: null,
      signature: null,
    };
    draftOffer(c, TIMING.offerDraft);
    log("Moved to offer", `${c.name}, ${c.appliedFor}`, c.recruitmentId, c.id);
  });

export const sendOfferFeedback = (id: string, text: string) =>
  update(id, (c) => {
    const o = must(c.offer, "Offer");
    if (!text.trim()) fail("Write what AI should change.");
    o.feedback = text.trim();
    o.revision += 1;
    draftOffer(c, TIMING.offerRevise);
  });

export const approveOffer = (id: string) =>
  update(id, (c) => {
    const o = must(c.offer, "Offer");
    if (o.status !== "awaiting-hr") fail("This offer isn't waiting for your review.");
    o.status = "sent";
    o.sentAt = nowIso();
    awaitSignature(c);
    log("Offer letter sent", `${c.name}, ${c.appliedFor}`, c.recruitmentId, c.id);
  });

// ── Onboarding ─────────────────────────────────────────────────────────────
function pickManager(rec: Recruitment): string | null {
  const pos = positionById(rec.positionId);
  const myRank = pos ? (levelById(pos.levelId)?.rank ?? 9) : 9;
  const candidates = employees
    .filter((e) => e.active && e.branchId === rec.branchId && e.departmentId === rec.departmentId)
    .map((e) => ({ e, rank: levelById(e.levelId)?.rank ?? 9 }))
    .filter((x) => x.rank < myRank)
    .sort((a, b) => b.rank - a.rank);
  if (candidates[0]) return candidates[0].e.id;
  const any = employees
    .filter((e) => e.active && e.departmentId === rec.departmentId)
    .map((e) => ({ e, rank: levelById(e.levelId)?.rank ?? 9 }))
    .filter((x) => x.rank < myRank)
    .sort((a, b) => b.rank - a.rank);
  return any[0]?.e.id ?? null;
}

/** Creates the SBP People employee profile and ESS account for a new hire. */
export async function createEmployeeProfile(id: string, workEmail: string): Promise<Candidate> {
  const email = workEmail.trim().toLowerCase();
  const c0 = await getCandidate(id);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return Promise.reject(new Error("Enter a valid work email."));
  }
  const rec = must(recruitmentOf(c0.recruitmentId), "Recruitment");
  const o = must(c0.offer, "Offer");
  const ans = c0.onboarding?.formAnswers ?? {};
  const pos = must(positionById(c0.positionId), "Role");
  const kind = roleProfile(c0.positionId).kind;
  const [first, ...rest] = c0.name.split(" ");
  const married = ans.maritalStatus === "Married";
  const children = Math.min(3, Number(ans.children || 0));
  const start = parseYmd(o.startDate);
  const end =
    o.employmentType === "Permanent"
      ? ymd(addDays(start, o.probationMonths * 30))
      : ymd(addDays(start, (o.contractMonths ?? 12) * 30 - 1));
  const schedule: ScheduleId =
    kind === "production" || kind === "warehouse" ? "sch-factory-day" : "sch-office";
  const employee = await createEmployee({
    firstName: first!,
    lastName: rest.join(" "),
    email,
    phone: c0.phone ?? "",
    birthPlace: ans.birthPlace ?? "",
    birthDate: ans.birthDate || c0.birthDate || "",
    gender: c0.gender === "female" ? "Female" : "Male",
    maritalStatus: (ans.maritalStatus as MaritalStatus) || "Single",
    children,
    religion: ans.religion || "Islam",
    bloodType: ans.bloodType && ans.bloodType !== "Not sure" ? ans.bloodType : "",
    nik: ans.nik ?? "",
    address: ans.address ?? "",
    city: c0.city ?? branchById(rec.branchId)?.city ?? "",
    emergencyContact: {
      name: ans.emergencyName ?? "",
      relation: ans.emergencyRelation ?? "",
      phone: ans.emergencyPhone ?? "",
    },
    education: { level: c0.education, institution: "", major: "" },
    branchId: rec.branchId,
    departmentId: rec.departmentId,
    positionId: pos.id,
    levelId: pos.levelId,
    status: o.employmentType === "Permanent" ? "Probation" : "Contract",
    joinDate: o.startDate,
    endDate: end,
    managerId: pickManager(rec),
    scheduleId: schedule,
    basicSalary: o.salary,
    ptkp: (married ? `K/${children}` : "TK/0") as Ptkp,
    npwp: ans.npwp ?? "",
    bank: {
      name: ans.bankName || "BCA",
      accountNumber: ans.accountNumber ?? "",
      accountHolder: c0.name,
    },
    bpjsKesehatan: ans.bpjsKesehatan ?? "",
    bpjsKetenagakerjaan: ans.bpjsKetenagakerjaan ?? "",
    inviteEss: true,
    setOnboarding: true,
  });
  if (rec.mppRequestId) recordMppHire(rec.mppRequestId);
  return update(id, (c) => {
    const ob = must(c.onboarding, "Onboarding");
    ob.profileCreated = true;
    ob.workEmail = email;
    ob.employeeId = employee.id;
    ob.employeeNumber = employee.employeeId;
    log(
      "Employee profile created",
      `${c.name}, ${employee.employeeId}, ESS invite sent to ${email}`,
      c.recruitmentId,
      c.id,
    );
    maybeSendWelcome(c);
  });
}

export const setAssets = (id: string, assets: AssetList) =>
  update(id, (c) => {
    const ob = must(c.onboarding, "Onboarding");
    ob.assets = Object.fromEntries(
      ASSET_GROUPS.map((g) => [g, (assets[g] ?? []).map((s) => s.trim()).filter(Boolean)]),
    ) as AssetList;
  });

export const markAssetsDone = (id: string) =>
  update(id, (c) => {
    const ob = must(c.onboarding, "Onboarding");
    if (!ASSET_GROUPS.some((g) => ob.assets[g].length)) fail("List at least one asset first.");
    ob.assetsDone = true;
    log(
      "Assets handed over",
      `${c.name}, ${ASSET_GROUPS.reduce((n, g) => n + ob.assets[g].length, 0)} items`,
      c.recruitmentId,
      c.id,
    );
    maybeSendWelcome(c);
  });

export function suggestedAssets(positionId: string): AssetList {
  return defaultAssets(positionId);
}

export function suggestedWorkEmail(c: Pick<Candidate, "name">): string {
  return workEmailFor(c.name);
}

// ── SBP Database ───────────────────────────────────────────────────────
export interface DatabaseRow extends Candidate {
  runLabel: string | null;
}

export interface DatabaseQuery {
  q?: string;
  /** A pipeline stage, or "pool" for profiles not in any recruitment. */
  stage?: Stage | "pool";
  source?: Source;
  city?: string;
  sort: "applied-desc" | "applied-asc" | "name-asc" | "name-desc";
  page: number;
  pageSize: number;
  entityIds: string[];
}

export function searchDatabase(
  query: DatabaseQuery,
): Promise<{ items: DatabaseRow[]; total: number }> {
  return mockRequest(() => {
    const q = query.q?.trim().toLowerCase() ?? "";
    const digits = q.replace(/\D/g, "");
    const city = query.city?.trim().toLowerCase() ?? "";
    const rows = db.candidates
      .filter((c) => {
        const rec = recruitmentOf(c.recruitmentId);
        return !rec || query.entityIds.includes(rec.entityId);
      })
      .filter(
        (c) =>
          !q ||
          [c.name, c.email, c.appliedFor].some((v) => v?.toLowerCase().includes(q)) ||
          (digits.length >= 3 && (c.phone ?? "").replace(/\D/g, "").includes(digits)),
      )
      .filter((c) =>
        !query.stage
          ? true
          : query.stage === "pool"
            ? c.recruitmentId === null
            : c.recruitmentId !== null && c.stage === query.stage,
      )
      .filter((c) => !query.source || c.source === query.source)
      .filter(
        (c) =>
          !city ||
          (c.city ?? "").toLowerCase().includes(city) ||
          (c.area ?? "").toLowerCase().includes(city),
      )
      .sort((a, b) => {
        switch (query.sort) {
          case "applied-asc":
            return a.appliedAt.localeCompare(b.appliedAt);
          case "name-asc":
            return a.name.localeCompare(b.name);
          case "name-desc":
            return b.name.localeCompare(a.name);
          default:
            return b.appliedAt.localeCompare(a.appliedAt);
        }
      });
    const start = (query.page - 1) * query.pageSize;
    return {
      total: rows.length,
      items: rows.slice(start, start + query.pageSize).map((c) => {
        const rec = recruitmentOf(c.recruitmentId);
        return {
          ...c,
          runLabel: rec ? `${rec.role}, opened ${fmtDate(rec.createdAt)}` : null,
        };
      }),
    };
  });
}

export type ImportRowStatus = "new" | "duplicate" | "invalid";
export interface ImportRow {
  rowNumber: number;
  name: string;
  email: string | null;
  phone: string | null;
  appliedFor: string;
  city: string | null;
  expectedSalary: number | null;
  appliedAt: string | null;
  status: ImportRowStatus;
  reason: string | null;
}
export interface ImportResult {
  fileName: string;
  totalRows: number;
  newCount: number;
  duplicateCount: number;
  invalidCount: number;
  importedCount: number;
  rows: ImportRow[];
}

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (ch === '"') {
      if (quoted && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else quoted = !quoted;
    } else if ((ch === "," || ch === ";") && !quoted) {
      out.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

function normDate(s: string | null): string | null {
  if (!s) return null;
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const dmy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) return `${dmy[3]}-${dmy[2]!.padStart(2, "0")}-${dmy[1]!.padStart(2, "0")}`;
  return null;
}

/** Reads a candidate CSV; with `dryRun` it only reports what would happen. */
export async function importCandidateCsv(file: File, dryRun: boolean): Promise<ImportResult> {
  const text = await file.text();
  return mockRequest(
    () => {
      const lines = text.split(/\r?\n/).filter((l) => l.trim());
      if (lines.length < 2) fail("The CSV has no rows under its header.");
      const header = parseCsvLine(lines[0]!).map((h) => h.toLowerCase());
      const col = (...names: string[]) => header.findIndex((h) => names.some((n) => h.includes(n)));
      const iName = col("name", "nama");
      const iEmail = col("email");
      const iPhone = col("phone", "telp", "whatsapp", "hp");
      const iRole = col("position", "applied", "role", "posisi");
      const iCity = col("city", "kota", "domisili");
      const iSalary = col("expected", "salary", "gaji");
      const iDate = col("date", "tanggal");
      if (iName < 0) fail("Couldn't find a Name column in the CSV header.");
      const seenEmail = new Set(
        db.candidates.map((c) => (c.email ?? "").toLowerCase()).filter(Boolean),
      );
      const seenPhone = new Set(
        db.candidates.map((c) => (c.phone ?? "").replace(/\D/g, "")).filter(Boolean),
      );
      const rows: ImportRow[] = lines.slice(1).map((line, idx) => {
        const cells = parseCsvLine(line);
        const get = (i: number) => (i >= 0 ? cells[i]?.trim() || null : null);
        const name = get(iName) ?? "";
        const email = get(iEmail);
        const phone = get(iPhone);
        const salary = Number((get(iSalary) ?? "").replace(/[^0-9]/g, "")) || null;
        let status: ImportRowStatus = "new";
        let reason: string | null = null;
        if (!name) {
          status = "invalid";
          reason = "Missing name";
        } else if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          status = "invalid";
          reason = "Email isn't valid";
        } else if (email && seenEmail.has(email.toLowerCase())) {
          status = "duplicate";
          reason = "Email already in the SBP Database";
        } else if (phone && seenPhone.has(phone.replace(/\D/g, ""))) {
          status = "duplicate";
          reason = "Phone already in the SBP Database";
        }
        if (status === "new") {
          if (email) seenEmail.add(email.toLowerCase());
          if (phone) seenPhone.add(phone.replace(/\D/g, ""));
        }
        return {
          rowNumber: idx + 2,
          name,
          email,
          phone,
          appliedFor: get(iRole) ?? "",
          city: get(iCity),
          expectedSalary: salary,
          appliedAt: normDate(get(iDate)),
          status,
          reason,
        };
      });
      let importedCount = 0;
      if (!dryRun) {
        const r = createRng(rows.length * 131 + text.length);
        for (const ir of rows.filter((x) => x.status === "new")) {
          const pos = jobPositions.find(
            (p) => p.name.toLowerCase() === ir.appliedFor.toLowerCase(),
          );
          // Imported profiles join the SBP Database pool; a recruitment that
          // searches the SBP Database pulls them in on launch or sync.
          const appliedAt = ir.appliedAt ? `${ir.appliedAt}T09:00:00.000Z` : nowIso();
          const c: Candidate = {
            id: nextCandidateId(),
            recruitmentId: null,
            positionId: pos?.id ?? "",
            appliedFor: pos?.name ?? (ir.appliedFor || "Not specified"),
            name: ir.name,
            email: ir.email,
            phone: ir.phone ?? phoneNumber(r),
            city: ir.city,
            area: null,
            birthDate: null,
            gender: null,
            source: "import",
            linkedinUrl: null,
            importFile: file.name,
            databaseOrigin: null,
            appliedAt,
            firstOpenedAt: null,
            employmentStatus: "Open to work",
            currentCompany: null,
            currentRole: null,
            yearsExperience: 0,
            education: "SMA/SMK",
            skills: [],
            currentSalary: null,
            expectedSalary: ir.expectedSalary,
            expectedJoin: null,
            photoUrl: null,
            hue: r.int(0, 359),
            cv: null,
            cvMatch: null,
            analyzing: false,
            stage: "sourced",
            stageAt: appliedAt,
            excluded: false,
            rejectionFeedback: null,
            rejectionEmailSentAt: null,
            rejectedAt: null,
            intake: null,
            assessment: null,
            interview: null,
            offer: null,
            onboarding: null,
          };
          db.candidates.push(c);
          importedCount++;
        }
        log(
          "Imported to SBP Database",
          `${importedCount} candidates from ${file.name}`,
          null,
          null,
        );
      }
      return {
        fileName: file.name,
        totalRows: rows.length,
        newCount: rows.filter((x) => x.status === "new").length,
        duplicateCount: rows.filter((x) => x.status === "duplicate").length,
        invalidCount: rows.filter((x) => x.status === "invalid").length,
        importedCount,
        rows,
      };
    },
    dryRun ? 500 : 900,
  );
}

// ── Home ───────────────────────────────────────────────────────────────────
export interface HiringTodo {
  id: string;
  kind: "ad" | "sourced" | "assessment" | "offer";
  title: string;
  detail: string;
  at: string;
  recruitmentId: string;
  candidateId?: string;
}

export interface RecruitmentSummary {
  openRuns: number;
  roles: number;
  newApplicantsThisWeek: number;
  newFromJobStreetThisWeek: number;
  newFromLinkedInThisWeek: number;
  newFromDatabaseThisWeek: number;
  inPipeline: number;
  offersAwaitingHr: number;
  interviewsUpcoming: number;
  todos: HiringTodo[];
  activity: Activity[];
}

export function recruitmentSummary(entityIds: string[]): Promise<RecruitmentSummary> {
  return mockRequest(() => {
    const runs = db.recruitments.filter((r) => entityIds.includes(r.entityId));
    const open = runs.filter((r) => !isClosed(r));
    const runIds = new Set(open.map((r) => r.id));
    const cs = db.candidates.filter((c) => c.recruitmentId && runIds.has(c.recruitmentId));
    const weekAgo = Date.now() - 7 * 86_400_000;
    const todos: HiringTodo[] = [];
    for (const r of open) {
      if (r.platforms.includes("jobstreet") && r.ad.status === "draft")
        todos.push({
          id: `ad-${r.id}`,
          kind: "ad",
          title: `Post the JobStreet ad for ${r.role}`,
          detail: `${branchById(r.branchId)?.name}, filled in by AI`,
          at: r.createdAt,
          recruitmentId: r.id,
        });
      if (r.threads?.status === "awaiting-approval")
        todos.push({
          id: `th-${r.id}`,
          kind: "ad",
          title: `Approve the Threads post for ${r.role}`,
          detail: `${branchById(r.branchId)?.name}, drafted by AI${r.threads.lastFeedback ? " after your feedback" : ""}`,
          at: r.createdAt,
          recruitmentId: r.id,
        });
      if (r.linkedin?.status === "awaiting-approval")
        todos.push({
          id: `li-${r.id}`,
          kind: "ad",
          title: `Approve the LinkedIn post for ${r.role}`,
          detail: `${branchById(r.branchId)?.name}, drafted by AI${r.linkedin.lastFeedback ? " after your feedback" : ""}`,
          at: r.createdAt,
          recruitmentId: r.id,
        });
      const toReview = cs.filter(
        (c) => c.recruitmentId === r.id && c.stage === "sourced" && !c.excluded && !c.analyzing,
      );
      if (toReview.length)
        todos.push({
          id: `src-${r.id}`,
          kind: "sourced",
          title: `Review ${toReview.length} sourced candidate${toReview.length === 1 ? "" : "s"} for ${r.role}`,
          detail: `Below the ${SHORTLIST_THRESHOLD} CV match bar or no CV on file`,
          at: toReview
            .map((c) => c.appliedAt)
            .sort()
            .reverse()[0]!,
          recruitmentId: r.id,
        });
    }
    for (const c of cs.filter((x) => !x.excluded)) {
      if (c.stage === "assessment-review")
        todos.push({
          id: `asm-${c.id}`,
          kind: "assessment",
          title: `Review ${c.name}'s assessment`,
          detail: `${c.appliedFor}, composite ${c.assessment?.composite ?? "-"}/100`,
          at: c.stageAt,
          recruitmentId: c.recruitmentId!,
          candidateId: c.id,
        });
      if (c.stage === "offer" && c.offer?.status === "awaiting-hr")
        todos.push({
          id: `off-${c.id}`,
          kind: "offer",
          title: `Approve the offer letter for ${c.name}`,
          detail: `${c.appliedFor}, drafted by AI`,
          at: c.offer.draftedAt ?? c.stageAt,
          recruitmentId: c.recruitmentId!,
          candidateId: c.id,
        });
    }
    const order = { offer: 0, ad: 1, assessment: 2, sourced: 3 };
    todos.sort((a, b) => order[a.kind] - order[b.kind] || b.at.localeCompare(a.at));
    const roleIds = new Set(open.map((r) => r.positionId));
    const fresh = cs.filter((c) => new Date(c.appliedAt).getTime() >= weekAgo);
    return {
      openRuns: open.length,
      roles: roleIds.size,
      newApplicantsThisWeek: fresh.length,
      newFromJobStreetThisWeek: fresh.filter((c) => c.source === "jobstreet").length,
      newFromLinkedInThisWeek: fresh.filter((c) => c.source === "linkedin").length,
      newFromDatabaseThisWeek: fresh.filter((c) => c.source === "database").length,
      inPipeline: cs.filter((c) => !c.excluded).length,
      offersAwaitingHr: cs.filter((c) => !c.excluded && c.offer?.status === "awaiting-hr").length,
      interviewsUpcoming: cs.filter(
        (c) =>
          !c.excluded &&
          c.stage === "interview-scheduled" &&
          c.interview?.status === "scheduled" &&
          c.interview.startsAt &&
          new Date(c.interview.startsAt).getTime() > Date.now(),
      ).length,
      todos,
      activity: db.activity
        .filter((a) => !a.recruitmentId || runs.some((r) => r.id === a.recruitmentId))
        .slice(0, 6),
    };
  });
}

export const ALL_STAGES = STAGES;
export { firstName };

/** Candidates with a signed offer who start on or after today, soonest first. */
export function upcomingStarts(): Promise<
  { candidateId: string; name: string; startDate: string }[]
> {
  return mockRequest(() => {
    const t = ymd(new Date());
    return db.candidates
      .filter((c) => c.offer?.status === "signed" && c.offer.startDate >= t)
      .map((c) => ({ candidateId: c.id, name: c.name, startDate: c.offer!.startDate }))
      .sort((a, b) => a.startDate.localeCompare(b.startDate));
  });
}
