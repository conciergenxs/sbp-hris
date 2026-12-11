/**
 * The recruitment store and its automation. Every step the AI or the
 * candidate takes on its own (posting the JobStreet ad, drafting the LinkedIn
 * post and answering its comments, scoring CVs, sending the
 * welcome message and assessment, booking the interview, the AI interview
 * review, drafting the offer, the onboarding messages) runs here on a timer,
 * and the candidate-facing pages call the same functions when the candidate
 * acts first.
 */
import { invalidate } from "@/lib/use-api";
import { addMockFileDescriber, type MockFile } from "@/mocks/files";
import { createRng } from "@/mocks/rng";
import { branchById, entityById } from "@/mocks/data/company";
import { fmtDate, idr } from "@/lib/format";
import {
  assessmentBrief,
  assessmentQuestions,
  assessmentResult,
  cvMatchFor,
  draftLinkedInPost,
  draftThreadsPost,
  intakeMessage,
  interviewReviewFor,
  linkedInPosters,
  offerLetterLines,
  relatedPositions,
  roleProfile,
} from "./catalog";
import {
  activity,
  AREAS,
  answersFromProfile,
  buildEngagement,
  candidates,
  linkedInProfile,
  makeApplicant,
  nextCandidateId,
  onboardingAnswersFor,
  recruitments,
} from "./seed";
import {
  SHORTLIST_THRESHOLD,
  type Candidate,
  type IntakeAnswer,
  type PostPlatform,
  type Recruitment,
  type RecordedAnswer,
} from "./types";

export const db = { recruitments, candidates, activity };

/** How long each automated step takes, in milliseconds. */
export const TIMING = {
  postDraft: 5000,
  postRevise: 4000,
  postStats: 6000,
  commentReply: 5000,
  adSubmit: 2500,
  adReview: 5000,
  cvAnalyze: 4000,
  welcome: 3000,
  intakeAuto: 45000,
  assessmentInvite: 4000,
  assessmentAutoStart: 30000,
  assessmentAutoFinish: 20000,
  booking: 8000,
  aiReview: 6000,
  offerDraft: 5000,
  offerRevise: 4000,
  offerAutoSign: 60000,
  onboardingForm: 3000,
  onboardingAuto: 60000,
  welcomeAll: 4000,
};

const sim = createRng(91_2026);
/** LinkedIn draws use their own stream so JobStreet results stay the same. */
const liSim = createRng(53_2026);
/** CV match scores for each JobStreet sync, in arrival order. */
const SHORTLIST_SCORES = [84, 63, 77, 55, 72];
export const nowIso = () => new Date().toISOString();
export const firstName = (c: Pick<Candidate, "name">) => c.name.split(" ")[0]!;

// ── Events ─────────────────────────────────────────────────────────────────
export interface RecruitmentEvent {
  title: string;
  description?: string;
  candidateId?: string | null;
  recruitmentId?: string | null;
}
const listeners = new Set<(e: RecruitmentEvent) => void>();
export function onRecruitmentEvent(fn: (e: RecruitmentEvent) => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
function emit(e: RecruitmentEvent) {
  listeners.forEach((l) => l(e));
}

let actSeq = 1000;
export function log(title: string, detail: string, recId: string | null, candId: string | null) {
  activity.unshift({
    id: `act-${++actSeq}`,
    at: nowIso(),
    title,
    detail,
    recruitmentId: recId,
    candidateId: candId,
  });
}

/** Runs a background step, then refreshes every mounted view. */
function later(ms: number, fn: () => void) {
  setTimeout(() => {
    fn();
    invalidate();
  }, ms);
}

export const recruitmentOf = (id: string | null) =>
  id ? recruitments.find((r) => r.id === id) : undefined;
export const candidateOf = (id: string) => candidates.find((c) => c.id === id);

export function newToken(): string {
  const a = Math.random().toString(36).slice(2, 8);
  const b = Date.now().toString(36).slice(-4);
  return `${a}${b}`;
}

const label = (c: Candidate) => `${c.name}, ${c.appliedFor}`;

export function setStage(c: Candidate, stage: Candidate["stage"]) {
  c.stage = stage;
  c.stageAt = nowIso();
}

// ── LinkedIn and Threads posts ─────────────────────────────────────────────
const POST_NAME: Record<PostPlatform, string> = { linkedin: "LinkedIn", threads: "Threads" };

/** AI drafts (or redrafts after feedback) the post, then waits for HR. */
export function generatePost(rec: Recruitment, platform: PostPlatform, ms: number) {
  const post = rec[platform];
  if (!post) return;
  post.status = "generating";
  const revision = post.revision;
  later(ms, () => {
    if (post.status !== "generating" || post.revision !== revision) return;
    post.content =
      platform === "linkedin"
        ? draftLinkedInPost(rec, revision - 1, post.lastFeedback, post.applyUrl)
        : draftThreadsPost(rec, revision - 1, post.lastFeedback, post.applyUrl);
    post.posterUrls =
      platform === "linkedin" ? linkedInPosters(rec) : linkedInPosters(rec).slice(0, 1);
    post.status = "awaiting-approval";
    log(
      `Generated ${POST_NAME[platform]} post`,
      `${rec.role}, awaiting your approval`,
      rec.id,
      null,
    );
    emit({
      title: `${POST_NAME[platform]} post ready for ${rec.role}`,
      description: "AI drafted the post. Review it and approve to post.",
      recruitmentId: rec.id,
    });
  });
}

/** Posts it from the SBP Group account; LinkedIn stats arrive shortly after. */
export function publishPost(rec: Recruitment, platform: PostPlatform) {
  const post = rec[platform];
  if (!post) return;
  post.status = "live";
  post.postedAt = nowIso();
  post.url =
    platform === "linkedin"
      ? `https://www.linkedin.com/feed/update/urn:li:activity:72${liSim.int(100_000_000, 999_999_999)}`
      : `https://www.threads.net/@sbpgroup.id/post/C${liSim.int(100_000, 999_999)}sbp`;
  log(`Published ${POST_NAME[platform]} post`, rec.role, rec.id, null);
  if (platform !== "linkedin") return;
  later(TIMING.postStats, () => {
    if (post.status !== "live" || post.engagement) return;
    const e = buildEngagement(liSim, rec, post.postedAt!, 1, 0);
    e.comments = e.comments.slice(0, 1);
    e.stats.comments = e.comments.length;
    post.engagement = e;
  });
}

/** Takes the posts down when the recruitment closes; fetching stops. */
export function deletePosts(rec: Recruitment) {
  for (const post of [rec.linkedin, rec.threads]) {
    if (!post || post.status !== "live") continue;
    post.status = "deleted";
    post.deletedAt = nowIso();
  }
}

/** New applications from the Threads post's link. Comments never become candidates. */
export function pullThreadsApplicants(rec: Recruitment): Candidate[] {
  const count = liSim.int(1, 2);
  const added: Candidate[] = [];
  for (let i = 0; i < count; i++) {
    const c = makeApplicant(liSim, rec, nextCandidateId(), nowIso(), "threads");
    c.firstOpenedAt = null;
    c.appliedAt = new Date(Date.now() - liSim.int(10, 600) * 60_000).toISOString();
    c.stageAt = c.appliedAt;
    candidates.push(c);
    added.push(c);
  }
  rec.threadsComments.unshift({
    username: added[0]!.name.toLowerCase().replace(/[^a-z]+/g, "."),
    text: "Udah daftar ya kak 🙏",
    postedAt: nowIso(),
  });
  rec.lastThreadsSyncAt = nowIso();
  added.forEach((c, i) =>
    analyzeCv(c, TIMING.cvAnalyze + i * 400, SHORTLIST_SCORES[(i + 2) % SHORTLIST_SCORES.length]),
  );
  return added;
}

/**
 * Ecommurz search results: profiles with a name and a LinkedIn link only, so
 * there's no CV to score until they fill in the intake form.
 */
export function pullFromEcommurz(rec: Recruitment, limit: number): Candidate[] {
  const added: Candidate[] = [];
  for (let i = 0; i < limit; i++) {
    const c = makeApplicant(liSim, rec, nextCandidateId(), nowIso(), "ecommurz", { hasCv: false });
    asEcommurz(c);
    c.firstOpenedAt = null;
    candidates.push(c);
    added.push(c);
  }
  rec.lastEcommurzSyncAt = nowIso();
  return added;
}

/** Strips what an Ecommurz profile doesn't have: anything but a name, a city and a LinkedIn link. */
export function asEcommurz(c: Candidate) {
  c.source = "ecommurz";
  c.linkedinUrl = linkedInProfile(c.name);
  c.email = null;
  c.phone = null;
  c.cv = null;
  c.cvMatch = null;
  c.currentSalary = null;
  c.expectedSalary = null;
  c.expectedJoin = null;
  c.birthDate = null;
  c.databaseOrigin = null;
}

/** New applications from the post's link, plus fresh engagement with AI replies. */
export function pullLinkedInApplicants(rec: Recruitment): Candidate[] {
  const post = rec.linkedin!;
  const count = liSim.int(1, 3);
  const added: Candidate[] = [];
  for (let i = 0; i < count; i++) {
    const c = makeApplicant(liSim, rec, nextCandidateId(), nowIso(), "linkedin");
    c.firstOpenedAt = null;
    c.appliedAt = new Date(Date.now() - liSim.int(10, 600) * 60_000).toISOString();
    c.stageAt = c.appliedAt;
    c.linkedinUrl = linkedInProfile(c.name);
    candidates.push(c);
    added.push(c);
  }
  const e = post.engagement;
  if (e) {
    e.stats.impressions += count * liSim.int(60, 120);
    e.stats.uniqueImpressions = Math.round(e.stats.impressions * 0.72);
    e.stats.clicks += count * liSim.int(2, 4);
    const like = e.reactions.find((x) => x.type === "LIKE");
    if (like) {
      like.count += count;
      e.stats.reactions += count;
    }
    const comment = {
      id: `c-${Date.now().toString(36)}`,
      author: { name: added[0]!.name, headline: "Looking for new opportunities" },
      text: "Just applied, hope to hear from you!",
      createdAt: nowIso(),
      reply: { status: "replying" as const },
    };
    e.comments.unshift(comment);
    e.stats.comments += 1;
    e.updatedAt = nowIso();
    later(TIMING.commentReply, () => {
      const target = e.comments.find((x) => x.id === comment.id);
      if (!target) return;
      target.reply = {
        status: "replied",
        text: `Thanks ${firstName(added[0]!)}! We received your application and will be in touch soon.`,
        createdAt: nowIso(),
      };
    });
  }
  rec.lastLinkedInSyncAt = nowIso();
  added.forEach((c, i) =>
    analyzeCv(c, TIMING.cvAnalyze + i * 400, SHORTLIST_SCORES[(i + 1) % SHORTLIST_SCORES.length]),
  );
  return added;
}

// ── JobStreet ad ───────────────────────────────────────────────────────────
/** Posts the ad to JobStreet; SEEK reviews it before it goes live. */
export function submitAd(rec: Recruitment) {
  rec.ad.status = "submitting";
  rec.ad.submittedAt = nowIso();
  later(TIMING.adSubmit, () => {
    if (rec.ad.status !== "submitting") return;
    rec.ad.status = "in-review";
    rec.ad.jobStreetId = `${80_000_000 + sim.int(100_000, 999_999)}`;
    later(TIMING.adReview, () => {
      if (rec.ad.status !== "in-review") return;
      const now = new Date();
      rec.ad.status = "live";
      rec.ad.liveAt = now.toISOString();
      rec.ad.expiresAt = new Date(now.getTime() + 30 * 86_400_000).toISOString();
      rec.ad.url = `https://id.jobstreet.com/job/${rec.ad.jobStreetId}`;
      rec.ad.stats = {
        views: 0,
        applyStarts: 0,
        applications: 0,
        daily: Array.from({ length: 14 }, () => 0),
        updatedAt: nowIso(),
      };
      log("Published JobStreet ad", rec.role, rec.id, null);
      emit({
        title: `JobStreet ad is live for ${rec.role}`,
        description: "SEEK approved the ad. Applicants can apply now.",
        recruitmentId: rec.id,
      });
    });
  });
}

/** New applicants from the live JobStreet ad, in the order JobStreet sent them. */
export function pullApplicants(rec: Recruitment): Candidate[] {
  const count = sim.int(3, 5);
  const added: Candidate[] = [];
  for (let i = 0; i < count; i++) {
    const c = makeApplicant(sim, rec, nextCandidateId(), nowIso(), "jobstreet");
    c.firstOpenedAt = null;
    c.appliedAt = new Date(Date.now() - sim.int(10, 600) * 60_000).toISOString();
    c.stageAt = c.appliedAt;
    candidates.push(c);
    added.push(c);
  }
  const stats = rec.ad.stats;
  if (stats) {
    stats.applications += count;
    stats.applyStarts += count + sim.int(1, 4);
    stats.views += count * sim.int(25, 40);
    stats.daily[13] = (stats.daily[13] ?? 0) + count;
    stats.updatedAt = nowIso();
  }
  rec.lastSyncAt = nowIso();
  added.forEach((c, i) =>
    analyzeCv(c, TIMING.cvAnalyze + i * 400, SHORTLIST_SCORES[i % SHORTLIST_SCORES.length]),
  );
  return added;
}

// ── SBP Database ───────────────────────────────────────────────────────────
/** CV match scores for SBP Database pulls, in pull order: a mix above and below the bar. */
const DATABASE_SCORES = [82, 64, 76, 57, 71, 61, 88, 52];
let databaseSeq = 0;

const personKey = (c: Candidate) =>
  [(c.email ?? "").toLowerCase(), (c.phone ?? "").replace(/\D/g, "")].filter(Boolean);

/**
 * Unassigned SBP Database profiles that match a run: the same role first,
 * then related roles, nearest to the site first. Anyone already in an
 * active application is left out.
 */
export function databaseMatches(rec: Recruitment): Candidate[] {
  const related = relatedPositions(rec.positionId);
  const active = new Set(
    candidates
      .filter((c) => c.recruitmentId && !c.excluded)
      .filter((c) => {
        const r = recruitmentOf(c.recruitmentId);
        return r && !isClosed(r);
      })
      .flatMap(personKey),
  );
  const near = new Set((AREAS[rec.branchId] ?? []).map(([area]) => area));
  const rank = (c: Candidate) =>
    (c.positionId === rec.positionId ? 0 : 2) + (c.area && near.has(c.area) ? 0 : 1);
  return candidates
    .filter((c) => c.recruitmentId === null && !c.excluded)
    .filter((c) => c.positionId === rec.positionId || related.includes(c.positionId))
    .filter((c) => !personKey(c).some((k) => active.has(k)))
    .sort((a, b) => rank(a) - rank(b) || b.appliedAt.localeCompare(a.appliedAt));
}

/**
 * Pulls up to `limit` matching profiles from the SBP Database into the run
 * as Sourced candidates, then scores their CVs in the background.
 */
export function pullFromDatabase(
  rec: Recruitment,
  limit: number,
): { added: Candidate[]; analyzing: number } {
  const added = databaseMatches(rec).slice(0, limit);
  const now = nowIso();
  let analyzing = 0;
  for (const c of added) {
    if (c.source === "import" || !c.databaseOrigin)
      c.databaseOrigin = {
        kind: "csv-import",
        label: c.importFile ? `CSV import, ${c.importFile}` : "CSV import",
        recordedAt: c.appliedAt,
      };
    c.source = "database";
    c.recruitmentId = rec.id;
    c.positionId = rec.positionId;
    c.appliedFor = rec.role;
    c.appliedAt = now;
    c.stage = "sourced";
    c.stageAt = now;
    c.firstOpenedAt = null;
    c.cvMatch = null;
    if (c.cv) {
      analyzeCv(
        c,
        TIMING.cvAnalyze + analyzing * 400,
        DATABASE_SCORES[databaseSeq++ % DATABASE_SCORES.length],
      );
      analyzing++;
    }
  }
  rec.lastDatabaseSyncAt = now;
  return { added, analyzing };
}

// ── CV match and shortlist ─────────────────────────────────────────────────
export function analyzeCv(c: Candidate, ms: number, score?: number) {
  c.analyzing = true;
  later(ms, () => {
    c.analyzing = false;
    const rec = recruitmentOf(c.recruitmentId);
    const s = score ?? 45 + (Math.abs(hashName(c.name)) % 48);
    c.cvMatch = cvMatchFor(c, s, nowIso(), rec?.branchId);
    if (
      c.stage === "sourced" &&
      !c.excluded &&
      s >= SHORTLIST_THRESHOLD &&
      rec?.status === "open"
    ) {
      shortlist(c);
      log("Shortlisted candidate", `${label(c)} (CV match ${s}%)`, c.recruitmentId, c.id);
    }
  });
}

function hashName(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return h;
}

/** Shortlisted: AI sends the welcome message with the intake form link. */
export function shortlist(c: Candidate) {
  const rec = recruitmentOf(c.recruitmentId);
  const ent = rec ? entityById(rec.entityId) : null;
  setStage(c, "shortlisted");
  const token = newToken();
  c.intake = {
    status: "sending",
    token,
    message: intakeMessage(c, ent?.legalName ?? "SBP Group", token),
    sentAt: null,
    openedAt: null,
    submittedAt: null,
    answers: [],
  };
  if (c.source === "ecommurz") {
    // No email or phone on file: HR sends the message by LinkedIn DM.
    c.intake.status = "sent";
    log(
      "First-contact message ready",
      `${label(c)}, to send by LinkedIn DM`,
      c.recruitmentId,
      c.id,
    );
    later(TIMING.intakeAuto * 2, () => {
      if (c.stage !== "shortlisted" || c.excluded || c.intake?.token !== token) return;
      if (c.intake.openedAt || c.intake.status !== "sent") return;
      const slug = c.name.toLowerCase().replace(/[^a-z]+/g, ".");
      submitIntake(c, answersFromProfile(c), {
        email: `${slug}@gmail.com`,
        phone: `08${String(Math.abs(c.hue * 7919) % 10 ** 9).padStart(9, "1")}`,
        cv: {
          fileName: `CV_${c.name.replace(/\s+/g, "_")}.pdf`,
          url: `/docs/recruitment-cv/${c.id}`,
        },
      });
    });
    return;
  }
  later(TIMING.welcome, () => {
    if (c.intake?.token !== token || c.intake.status !== "sending") return;
    c.intake.status = "sent";
    c.intake.sentAt = nowIso();
    log("Sent welcome message and intake form", label(c), c.recruitmentId, c.id);
    // The candidate fills it in later on their own.
    later(TIMING.intakeAuto, () => {
      if (c.stage !== "shortlisted" || c.excluded || c.intake?.token !== token) return;
      if (c.intake.openedAt || c.intake.status !== "sent") return;
      submitIntake(c, answersFromProfile(c), {});
    });
  });
}

/** The candidate submitted the intake form; AI sends the assessment. */
export function submitIntake(
  c: Candidate,
  answers: IntakeAnswer[],
  core: Partial<
    Pick<
      Candidate,
      | "name"
      | "email"
      | "phone"
      | "city"
      | "birthDate"
      | "currentSalary"
      | "expectedSalary"
      | "expectedJoin"
      | "photoUrl"
      | "cv"
    >
  >,
) {
  if (!c.intake) return;
  c.intake.status = "submitted";
  c.intake.submittedAt = nowIso();
  c.intake.answers = answers;
  for (const [k, v] of Object.entries(core)) {
    if (v !== undefined && v !== null && v !== "") (c as unknown as Record<string, unknown>)[k] = v;
  }
  log("Intake form submitted", label(c), c.recruitmentId, c.id);
  // Ecommurz profiles had no CV to score until now.
  if (c.source === "ecommurz" && c.cv && !c.cvMatch) analyzeCv(c, TIMING.cvAnalyze);
  emit({
    title: `${c.name} submitted the intake form`,
    description: "AI is sending the video assessment.",
    candidateId: c.id,
    recruitmentId: c.recruitmentId,
  });
  startAssessment(c);
}

// ── Assessment ─────────────────────────────────────────────────────────────
export function startAssessment(c: Candidate) {
  setStage(c, "assessment");
  const token = newToken();
  c.assessment = {
    status: "not-started",
    token,
    brief: assessmentBrief(c.positionId),
    invite: { status: "pending", sentAt: null, attempts: 0 },
    openedAt: null,
    startedAt: null,
    completedAt: null,
    answers: [],
    scores: null,
    summary: null,
    tags: [],
    composite: null,
    recommendation: null,
  };
  sendAssessmentInvite(c, TIMING.assessmentInvite, true);
}

export function sendAssessmentInvite(c: Candidate, ms: number, first: boolean) {
  const a = c.assessment!;
  const token = a.token;
  a.invite = { status: "pending", sentAt: null, attempts: a.invite.attempts };
  later(ms, () => {
    if (c.assessment?.token !== token) return;
    c.assessment.invite = {
      status: "sent",
      sentAt: nowIso(),
      attempts: c.assessment.invite.attempts + 1,
    };
    log("Sent assessment invite", label(c), c.recruitmentId, c.id);
    if (!first) return;
    later(TIMING.assessmentAutoStart, () => {
      const x = c.assessment;
      if (!x || x.token !== token || x.openedAt || x.status !== "not-started" || c.excluded) return;
      x.status = "in-progress";
      x.startedAt = nowIso();
      later(TIMING.assessmentAutoFinish, () => {
        const y = c.assessment;
        if (!y || y.token !== token || y.openedAt || y.status !== "in-progress" || c.excluded)
          return;
        const answers: RecordedAnswer[] = assessmentQuestions(c.positionId).map((q, i) => ({
          index: i,
          question: q,
          url: `/files/recruitment-answer/${c.id}-${i}`,
          durationSec: sim.int(60, 115),
          recordedAt: nowIso(),
          method: "phone",
        }));
        completeAssessment(c, answers);
      });
    });
  });
}

/** All three answers are in: AI scores them, HR reviews. */
export function completeAssessment(c: Candidate, answers: RecordedAnswer[]) {
  const a = c.assessment!;
  a.status = "completed";
  a.completedAt = nowIso();
  a.answers = answers;
  Object.assign(a, assessmentResult(c, (c.cvMatch?.score ?? 72) - 4));
  setStage(c, "assessment-review");
  log("Assessment completed", `${label(c)} (composite ${a.composite})`, c.recruitmentId, c.id);
  emit({
    title: `${c.name} finished the assessment`,
    description: `Composite score ${a.composite}/100. Ready for your review.`,
    candidateId: c.id,
    recruitmentId: c.recruitmentId,
  });
}

// ── Interview ──────────────────────────────────────────────────────────────
export function awaitBooking(c: Candidate) {
  const iv = c.interview!;
  const invitedAt = iv.invitedAt;
  later(TIMING.booking, () => {
    const x = c.interview;
    if (!x || x.invitedAt !== invitedAt || x.status === "scheduled" || c.excluded) return;
    const start = new Date(Date.now() + 2 * 86_400_000);
    if (start.getDay() === 0) start.setDate(start.getDate() + 1);
    start.setHours(14, 0, 0, 0);
    x.status = "scheduled";
    x.startsAt = start.toISOString();
    x.meetLink =
      x.format === "online"
        ? `https://meet.google.com/${newToken().slice(0, 3)}-${newToken().slice(0, 4)}-${newToken().slice(0, 3)}`
        : null;
    log("Interview booked", `${label(c)}, ${fmtDate(x.startsAt)} 14:00`, c.recruitmentId, c.id);
    emit({
      title: `${c.name} booked an interview`,
      description: `${fmtDate(x.startsAt)} at 14:00, ${x.format === "online" ? "online" : "at the site"}.`,
      candidateId: c.id,
      recruitmentId: c.recruitmentId,
    });
  });
}

export function runInterviewReview(c: Candidate) {
  const completedAt = c.interview?.completedAt;
  later(TIMING.aiReview, () => {
    const x = c.interview;
    if (!x || x.completedAt !== completedAt || x.review || c.stage !== "interviewed") return;
    const rec = recruitmentOf(c.recruitmentId);
    x.review = interviewReviewFor(c, rec?.branchId ?? "br-asemka", nowIso());
    log(
      "AI interview review",
      `${label(c)}, ${x.review.verdict === "pass" ? "pass" : "reject"}`,
      c.recruitmentId,
      c.id,
    );
    emit({
      title: `AI reviewed ${c.name}'s interview`,
      description:
        x.review.verdict === "pass"
          ? `Pass, approved salary ${idr(x.review.approvedSalary)}. Your decision next.`
          : "Reject recommended. Your decision next.",
      candidateId: c.id,
      recruitmentId: c.recruitmentId,
    });
  });
}

// ── Offer ──────────────────────────────────────────────────────────────────
export function draftOffer(c: Candidate, ms: number) {
  const o = c.offer!;
  o.status = "generating";
  const revision = o.revision;
  later(ms, () => {
    if (c.offer?.revision !== revision || c.offer.status !== "generating") return;
    c.offer.status = "awaiting-hr";
    c.offer.draftedAt = nowIso();
    log("Offer letter drafted", label(c), c.recruitmentId, c.id);
    emit({
      title: `Offer letter ready for ${c.name}`,
      description: "Review the draft, then approve and send it.",
      candidateId: c.id,
      recruitmentId: c.recruitmentId,
    });
  });
}

export function awaitSignature(c: Candidate) {
  const token = c.offer!.token;
  later(TIMING.offerAutoSign, () => {
    const o = c.offer;
    if (!o || o.token !== token || o.status !== "sent" || o.openedAt || c.excluded) return;
    signOffer(c, { name: c.name, imageUrl: null });
  });
}

/** Signing the offer moves the candidate to Onboarding. */
export function signOffer(c: Candidate, signature: { name: string; imageUrl: string | null }) {
  const o = c.offer!;
  o.status = "signed";
  o.signedAt = nowIso();
  o.signature = signature;
  setStage(c, "onboarding");
  const formToken = newToken();
  c.onboarding = {
    formSent: false,
    formToken,
    formSentAt: null,
    formOpenedAt: null,
    formSubmittedAt: null,
    formAnswers: {},
    documents: [],
    profileCreated: false,
    workEmail: null,
    employeeId: null,
    employeeNumber: null,
    assets: { uniform: [], idCard: [], apd: [], laptop: [] },
    assetsDone: false,
    welcomeSent: false,
    completedAt: null,
  };
  log("Offer signed", label(c), c.recruitmentId, c.id);
  emit({
    title: `${c.name} signed the offer`,
    description: "Moved to Onboarding. AI is sending the onboarding form.",
    candidateId: c.id,
    recruitmentId: c.recruitmentId,
  });
  later(TIMING.onboardingForm, () => {
    const ob = c.onboarding;
    if (!ob || ob.formToken !== formToken) return;
    ob.formSent = true;
    ob.formSentAt = nowIso();
    log("Sent onboarding form", label(c), c.recruitmentId, c.id);
    later(TIMING.onboardingAuto, () => {
      const x = c.onboarding;
      if (!x || x.formToken !== formToken || x.formOpenedAt || x.formSubmittedAt) return;
      x.formAnswers = onboardingAnswersFor(c);
      x.formSubmittedAt = nowIso();
      x.documents = [
        {
          key: "ktp",
          fileName: `KTP_${firstName(c)}.jpg`,
          url: `/docs/recruitment-doc/${c.id}-ktp`,
        },
        { key: "kk", fileName: `KK_${firstName(c)}.pdf`, url: `/docs/recruitment-doc/${c.id}-kk` },
      ];
      log("Onboarding form submitted", label(c), c.recruitmentId, c.id);
    });
  });
}

// ── Onboarding ─────────────────────────────────────────────────────────────
export function maybeSendWelcome(c: Candidate) {
  const ob = c.onboarding;
  if (!ob || !ob.profileCreated || !ob.assetsDone || ob.welcomeSent) return;
  later(TIMING.welcomeAll, () => {
    const x = c.onboarding;
    if (!x || x.welcomeSent) return;
    x.welcomeSent = true;
    x.completedAt = nowIso();
    log(
      "Onboarding complete",
      `${label(c)}, welcome message sent to all staff`,
      c.recruitmentId,
      c.id,
    );
    emit({
      title: `Hiring complete for ${c.name}`,
      description: "Welcome message sent to all staff.",
      candidateId: c.id,
      recruitmentId: c.recruitmentId,
    });
  });
}

// ── Derived state ──────────────────────────────────────────────────────────
/** Closed when HR closed it, or once every candidate is rejected or fully onboarded. */
export function isClosed(rec: Recruitment): boolean {
  if (rec.status === "closed") return true;
  const cs = candidates.filter((c) => c.recruitmentId === rec.id);
  if (!cs.length) return false;
  return cs.every((c) => c.excluded || (c.stage === "onboarding" && !!c.onboarding?.welcomeSent));
}

// ── Generated files ────────────────────────────────────────────────────────
function cvDocument(c: Candidate): MockFile {
  const p = roleProfile(c.positionId);
  return {
    kind: "pdf",
    title: c.name,
    subtitle: `Curriculum vitae, applied for ${c.appliedFor}`,
    sections: [
      {
        heading: "Contact",
        lines: [
          `Email: ${c.email ?? "-"}`,
          `Phone: ${c.phone ?? "-"}`,
          `Domicile: ${[c.area, c.city].filter(Boolean).join(", ") || "-"}`,
          `Date of birth: ${fmtDate(c.birthDate)}`,
        ],
      },
      {
        heading: "Experience",
        lines: c.currentRole
          ? [
              `${c.currentRole}, ${c.currentCompany ?? "-"} (${c.yearsExperience} year${c.yearsExperience === 1 ? "" : "s"})`,
              ...p.duties.slice(0, 2).map((d) => `- ${d}`),
            ]
          : ["No formal work experience yet. Completed vocational training."],
      },
      { heading: "Education", lines: [c.education] },
      { heading: "Skills", lines: [c.skills.join(", ") || "-"] },
      {
        heading: "Salary",
        lines: [
          `Current: ${c.currentSalary ? idr(c.currentSalary) : "-"}`,
          `Expected: ${c.expectedSalary ? idr(c.expectedSalary) : "-"}`,
        ],
      },
    ],
  };
}

addMockFileDescriber((path) => {
  let m = path.match(/^\/docs\/recruitment-cv\/(.+)$/);
  if (m) {
    const c = candidateOf(m[1]!);
    return c ? cvDocument(c) : null;
  }
  m = path.match(/^\/docs\/offer-letter\/([^/]+)(?:\/.*)?$/);
  if (m) {
    const c = candidateOf(m[1]!);
    if (!c?.offer) return null;
    const rec = recruitmentOf(c.recruitmentId);
    return {
      kind: "pdf",
      title: c.offer.signedAt ? "Signed offer letter" : "Offer letter",
      subtitle: `${rec ? entityById(rec.entityId)?.legalName : "SBP Group"}, ${c.appliedFor}`,
      sections: offerLetterLines(c, rec),
    };
  }
  m = path.match(/^\/files\/recruitment-answer\/(.+)-(\d+)$/);
  if (m) {
    const c = candidateOf(m[1]!);
    const q = c ? assessmentQuestions(c.positionId)[Number(m[2])] : null;
    return { kind: "video", caption: `${c?.name ?? "Candidate"}: ${q ?? "Recorded answer"}` };
  }
  m = path.match(/^\/docs\/recruitment-doc\/(.+)-(ktp|npwp|kk)$/);
  if (m) {
    const c = candidateOf(m[1]!);
    const kind = { ktp: "KTP", npwp: "NPWP", kk: "Kartu Keluarga" }[m[2] as "ktp"];
    const ans = c?.onboarding?.formAnswers ?? {};
    return {
      kind: "pdf",
      title: `${kind}, ${c?.name ?? ""}`,
      subtitle: "Uploaded on the onboarding form",
      sections: [
        {
          lines: [
            `Name: ${c?.name ?? "-"}`,
            `NIK: ${ans.nik ?? "-"}`,
            `Address: ${ans.address ?? "-"}`,
            m[2] === "npwp"
              ? `NPWP: ${ans.npwp || "-"}`
              : `Place and date of birth: ${ans.birthPlace ?? "-"}, ${fmtDate(ans.birthDate)}`,
          ],
        },
      ],
    };
  }
  return null;
});

/** Path of the offer letter PDF, versioned so a redraft or signature never serves a stale copy. */
export function offerLetterPath(c: Pick<Candidate, "id" | "offer">): string {
  const o = c.offer;
  return `/docs/offer-letter/${c.id}/r${o?.revision ?? 1}${o?.signedAt ? "-signed" : ""}`;
}

export function siteAddress(rec: Recruitment | undefined): string {
  const br = rec ? branchById(rec.branchId) : null;
  return br ? `${br.name}, ${br.address}` : "SBP Group";
}
