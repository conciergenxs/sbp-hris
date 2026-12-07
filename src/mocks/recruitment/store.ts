/**
 * The live recruitment store and the background work that makes it feel
 * connected: JobStreet ad review, applicant imports, AI screening, candidates
 * completing assessments, booking interview slots and signing offers.
 * UI code subscribes with `onRecruitmentEvent` to toast and refresh.
 */
import { addMockFileDescriber } from "@/mocks/files";
import { branchById, entityById } from "@/mocks/data/company";
import { employeeById } from "@/mocks/data/employees";
import { fmtDate, idr } from "@/lib/format";
import { createRng } from "@/mocks/rng";
import { applyStep } from "@/mocks/inbox";
import {
  activity,
  candidates,
  interviews,
  jobs,
  jobstreetAccount,
  makeApplicant,
  nextActivityId,
  nextCandidateId,
  talentPool,
  SOURCE_VIA,
} from "./seed";
import { assessmentOutcome, interviewSummary, scoreCandidate } from "./ai";
import type { Activity, Candidate, Interview, Job, Stage } from "./types";
import { ACTIVE_STAGES, ROUND_LABEL } from "./types";

export const db = {
  jobs,
  candidates,
  interviews,
  talentPool,
  jobstreet: jobstreetAccount,
  activity,
};

const simRng = createRng(41_2026);
const nowIso = () => new Date().toISOString();

// ── Events ────────────────────────────────────────────────────────────────
export interface RecruitmentEvent {
  title: string;
  description?: string;
  tone?: "success" | "info";
  jobId?: string;
  candidateId?: string;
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

// ── Helpers ───────────────────────────────────────────────────────────────
export function jobOf(id: string): Job | undefined {
  return jobs.find((j) => j.id === id);
}
export function candidateOf(id: string): Candidate | undefined {
  return candidates.find((c) => c.id === id);
}
export function log(
  kind: Activity["kind"],
  text: string,
  jobId: string | null = null,
  candidateId: string | null = null,
) {
  activity.unshift({ id: nextActivityId(), at: nowIso(), kind, text, jobId, candidateId });
}
let tlSeq = 10_000;
export function track(c: Candidate, text: string, actor: string) {
  c.timeline.push({ id: `tl-${++tlSeq}`, at: nowIso(), text, actor });
}
const first = (c: Candidate) => c.name.split(" ")[0]!;
const STAGE_ORDER: Stage[] = ACTIVE_STAGES;
export function setStage(c: Candidate, stage: Stage) {
  c.stage = stage;
  c.stageChangedAt = nowIso();
  if (
    STAGE_ORDER.includes(stage) &&
    STAGE_ORDER.indexOf(stage) > STAGE_ORDER.indexOf(c.furthestStage)
  )
    c.furthestStage = stage;
}

function later(ms: number, fn: () => void) {
  if (typeof window === "undefined") return;
  window.setTimeout(fn, ms);
}

// ── AI screening ──────────────────────────────────────────────────────────
/** Puts a candidate through AI screening; result and auto-rules land a few seconds later. */
export function screen(c: Candidate, delayMs = 2600) {
  c.ai = { ...c.ai, status: "pending" };
  later(delayMs, () => {
    const job = jobOf(c.jobId);
    if (!job) return;
    c.ai = scoreCandidate(job, c);
    track(c, `AI match score ${c.ai.score}. ${c.ai.summary}`, "ai");
    if (c.ai.score >= 88 && !c.tags.includes("Top match")) c.tags.push("Top match");
    if (c.stage === "sourced") {
      if (job.rules.autoAdvance !== null && c.ai.score >= job.rules.autoAdvance) {
        setStage(c, "shortlisted");
        track(c, `Auto-shortlisted by AI (match score above ${job.rules.autoAdvance})`, "ai");
      } else if (job.rules.autoReject !== null && c.ai.score < job.rules.autoReject) {
        setStage(c, "rejected");
        c.rejection = {
          reason: `AI match score below ${job.rules.autoReject}`,
          note: "",
          emailSent: job.rules.notify,
          at: nowIso(),
          byAi: true,
        };
        track(
          c,
          `Auto-rejected by AI screening (score ${c.ai.score})${job.rules.notify ? ". Rejection email sent." : "."}`,
          "ai",
        );
      }
    }
    emit({
      title: `AI screened ${c.name}`,
      description: `Match score ${c.ai.score} for ${job.title}`,
      jobId: job.id,
      candidateId: c.id,
    });
  });
}

// ── JobStreet ─────────────────────────────────────────────────────────────
/** Submits the ad; SEEK reviews it and it goes live shortly after. */
export function submitToJobStreet(job: Job) {
  const js = job.jobstreet;
  if (!js) return;
  js.status = "submitting";
  js.jobStreetId = null;
  later(2200, () => {
    if (js.status !== "submitting") return;
    js.status = "pending-review";
    emit({
      title: "Ad submitted to JobStreet",
      description: `${job.title} is in SEEK review`,
      tone: "info",
      jobId: job.id,
    });
  });
  later(7500, () => {
    if (js.status !== "pending-review") return;
    js.status = "live";
    js.jobStreetId = `${simRng.int(800, 820)}${simRng.digits(5)}`;
    js.postedAt = nowIso();
    const exp = new Date();
    exp.setDate(exp.getDate() + 30);
    js.expiresAt = exp.toISOString();
    log("jobstreet", `JobStreet ad for ${job.title} is live (${js.adType})`, job.id);
    emit({
      title: `${job.title} is live on JobStreet`,
      description: `JobStreet job ID ${js.jobStreetId}`,
      jobId: job.id,
    });
    // First applicants arrive soon after the ad goes live.
    later(14_000, () => {
      if (job.status === "open" && js.status === "live") importApplicants(job, 2, true);
    });
  });
}

/** Pulls `count` new applicants from JobStreet into the job and screens them. */
export function importApplicants(job: Job, count: number, notify: boolean): Candidate[] {
  const out: Candidate[] = [];
  for (let i = 0; i < count; i++) {
    const tier = simRng.weighted([
      [2, 30],
      [1, 50],
      [0, 20],
    ] as const) as 0 | 1 | 2;
    const c = makeApplicant(
      job,
      nextCandidateId(),
      tier,
      new Date(Date.now() - simRng.int(2, 55) * 60_000).toISOString(),
      "jobstreet",
    );
    c.opened = false;
    c.timeline = [
      {
        id: `tl-${++tlSeq}`,
        at: c.appliedAt,
        text: `Applied ${SOURCE_VIA.jobstreet}`,
        actor: "candidate",
      },
    ];
    c.stage = "sourced";
    candidates.push(c);
    out.push(c);
    if (jobstreetAccount.autoScreen) screen(c, 2200 + i * 900);
    else c.ai = { ...c.ai, status: "pending" };
  }
  const dup = simRng.int(0, 1);
  const js = job.jobstreet;
  if (js) {
    js.daily[js.daily.length - 1] = (js.daily[js.daily.length - 1] ?? 0) + count;
    js.views += count * simRng.int(60, 120);
    js.applyStarts += count * simRng.int(3, 6);
  }
  jobstreetAccount.lastSyncAt = nowIso();
  jobstreetAccount.syncLog.unshift({
    id: `sync-${Date.now()}`,
    at: nowIso(),
    jobId: job.id,
    imported: count,
    duplicates: dup,
  });
  log(
    "jobstreet",
    `JobStreet sync: ${count} applicant${count === 1 ? "" : "s"} imported for ${job.title}${dup ? `, ${dup} duplicate skipped` : ""}`,
    job.id,
  );
  if (notify)
    emit({
      title: `${count} new applicant${count === 1 ? "" : "s"} from JobStreet`,
      description: `${job.title}. AI screening in progress.`,
      tone: "info",
      jobId: job.id,
    });
  return out;
}

let autoSyncStarted = false;
let autoSyncRuns = 0;
/** While ads are live, new applicants trickle in every minute or so. */
export function ensureAutoSync() {
  if (autoSyncStarted || typeof window === "undefined") return;
  autoSyncStarted = true;
  window.setInterval(() => {
    if (!jobstreetAccount.connected || !jobstreetAccount.autoImport || autoSyncRuns >= 8) return;
    const live = jobs.filter((j) => j.status === "open" && j.jobstreet?.status === "live");
    if (!live.length) return;
    autoSyncRuns += 1;
    const job = live[simRng.int(0, live.length - 1)]!;
    importApplicants(job, simRng.int(1, 2), true);
  }, 75_000);
}

// ── Assessments ───────────────────────────────────────────────────────────
export function runAssessment(c: Candidate, job: Job) {
  const a = c.assessment;
  if (!a) return;
  later(9000, () => {
    if (c.assessment !== a || a.status !== "invited") return;
    a.status = "in-progress";
    track(c, `Started ${a.name}`, "candidate");
    emit({
      title: `${c.name} started the assessment`,
      description: a.name,
      tone: "info",
      jobId: job.id,
      candidateId: c.id,
    });
  });
  later(20_000, () => {
    if (c.assessment !== a || a.status !== "in-progress") return;
    const out = assessmentOutcome(job, c);
    Object.assign(a, {
      status: "completed",
      completedAt: nowIso(),
      score: out.score,
      breakdown: out.breakdown,
      videoAnswers: out.videoAnswers,
      recommendation: out.recommendation,
    });
    c.opened = false;
    track(c, `Completed ${a.name}: ${out.score}/100`, "candidate");
    if (c.stage === "assessment") {
      setStage(c, "assessment-review");
      track(c, "Moved to assessment review", "system");
    }
    log(
      "pipeline",
      `${c.name} completed the ${a.name.charAt(0).toLowerCase()}${a.name.slice(1)} (${out.score}/100)`,
      job.id,
      c.id,
    );
    emit({
      title: `${c.name} completed the assessment`,
      description: `${a.name}: ${out.score}/100. Ready for your review.`,
      jobId: job.id,
      candidateId: c.id,
    });
  });
}

// ── Interviews ────────────────────────────────────────────────────────────
export function awaitBooking(iv: Interview) {
  later(7000, () => {
    if (iv.status !== "awaiting-booking" || !iv.proposedSlots.length) return;
    const c = candidateOf(iv.candidateId);
    const job = jobOf(iv.jobId);
    if (!c || !job) return;
    const pick = iv.proposedSlots[simRng.int(0, iv.proposedSlots.length - 1)]!;
    iv.startsAt = pick;
    iv.status = "scheduled";
    iv.bookedAt = nowIso();
    const when = new Date(pick).toLocaleString("en-GB", {
      weekday: "short",
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
    track(c, `Booked ${iv.round === "hr" ? "HR" : "user"} interview for ${when}`, "candidate");
    log("interview", `${c.name} booked the ${ROUND_LABEL[iv.round]} for ${when}`, job.id, c.id);
    emit({
      title: `${c.name} booked an interview slot`,
      description: `${ROUND_LABEL[iv.round]}, ${when}`,
      jobId: job.id,
      candidateId: c.id,
    });
  });
}

export function summarise(iv: Interview) {
  const c = candidateOf(iv.candidateId);
  if (c) iv.aiSummary = interviewSummary(iv, c);
}

// ── Offers ────────────────────────────────────────────────────────────────
export function awaitHiringManager(c: Candidate, job: Job) {
  const o = c.offer;
  if (!o) return;
  later(9000, () => {
    if (c.offer !== o || o.status !== "pending-approval" || o.steps[0]?.status !== "waiting")
      return;
    const hm = employeeById(job.hiringManagerId);
    applyStep(o.steps, job.hiringManagerId, "approved", "Approved. Let's close this quickly.");
    track(
      c,
      `Offer approved by ${hm?.fullName ?? "hiring manager"} (hiring manager)`,
      job.hiringManagerId,
    );
    log(
      "offer",
      `${hm?.fullName ?? "Hiring manager"} approved the offer for ${c.name}`,
      job.id,
      c.id,
    );
    emit({
      title: `${hm?.fullName ?? "Hiring manager"} approved the offer`,
      description: `${c.name} is now waiting for Human Capital approval in Inbox`,
      tone: "info",
      jobId: job.id,
      candidateId: c.id,
    });
  });
}

export function awaitSignature(c: Candidate, job: Job) {
  const o = c.offer;
  if (!o) return;
  later(6000, () => {
    if (c.offer !== o || o.status !== "sent") return;
    o.status = "viewed";
    o.viewedAt = nowIso();
    track(c, "Opened the offer letter", "candidate");
    emit({
      title: `${c.name} opened the offer`,
      description: job.title,
      tone: "info",
      jobId: job.id,
      candidateId: c.id,
    });
  });
  later(16_000, () => {
    if (c.offer !== o || o.status !== "viewed") return;
    o.status = "signed";
    o.signedAt = nowIso();
    c.opened = false;
    track(c, "Signed the offer letter (e-signature)", "candidate");
    log("offer", `${c.name} signed the offer for ${job.title}`, job.id, c.id);
    emit({
      title: `${c.name} signed the offer`,
      description: `Ready to mark as hired for ${job.title}`,
      jobId: job.id,
      candidateId: c.id,
    });
  });
}

/** Called from the Inbox when an approval finishes. */
export function offerDecided(
  c: Candidate,
  decision: "approved" | "rejected" | "pending",
  approverId: string,
  note?: string,
) {
  const o = c.offer;
  const job = jobOf(c.jobId);
  if (!o || !job) return;
  const who = employeeById(approverId)?.fullName ?? "Approver";
  if (decision === "approved") {
    o.status = "approved";
    track(c, `Offer approved by ${who}. Ready to send.`, approverId);
    log("offer", `Offer for ${c.name} fully approved`, job.id, c.id);
  } else if (decision === "rejected") {
    o.status = "rejected";
    track(c, `Offer returned by ${who}${note ? `: ${note}` : ""}`, approverId);
    log("offer", `${who} returned the offer for ${c.name}`, job.id, c.id);
  } else {
    track(c, `Offer approved by ${who}`, approverId);
  }
}

// ── Generated files ───────────────────────────────────────────────────────
export const cvPath = (id: string) => `/docs/recruitment-cv/${id}`;
export const offerPath = (id: string) => `/docs/recruitment-offer/${id}`;
export const videoPath = (id: string, i: number) => `/docs/recruitment-video/${id}-${i}`;
export const jobAdPath = (id: string) => `/docs/recruitment-job/${id}`;

addMockFileDescriber((path) => {
  const m = path.match(/^\/docs\/recruitment-(cv|offer|video|job)\/(.+)$/);
  if (!m) return null;
  const [, kind, id] = m;
  if (kind === "job") {
    const j = jobOf(id!);
    if (!j) return null;
    const b = branchById(j.branchId);
    return {
      kind: "pdf",
      title: j.title,
      subtitle: `${entityById(j.entityId)?.legalName}, ${b?.name}. ${j.code}`,
      sections: [
        { lines: [j.summary] },
        { heading: "Responsibilities", lines: j.responsibilities.map((x) => `- ${x}`) },
        { heading: "Requirements", lines: j.requirementsText.map((x) => `- ${x}`) },
        { heading: "Benefits", lines: j.benefits.map((x) => `- ${x}`) },
      ],
    };
  }
  if (kind === "video") {
    const [cid, idx] = [
      id!.slice(0, id!.lastIndexOf("-")),
      Number(id!.slice(id!.lastIndexOf("-") + 1)),
    ];
    const c = candidateOf(cid);
    const q = c?.assessment?.videoAnswers[idx]?.question ?? "Recorded answer";
    return { kind: "video", caption: `${c?.name ?? "Candidate"}: ${q}` };
  }
  const c = candidateOf(id!);
  if (!c) return null;
  const job = jobOf(c.jobId);
  if (kind === "offer") {
    const o = c.offer;
    const paras = (o?.letter ?? "").split("\n\n");
    return {
      kind: "pdf",
      title: o?.status === "signed" ? "Offer letter (signed)" : "Offer letter",
      subtitle: `${c.name}, ${job?.title ?? ""}. ${entityById(job?.entityId ?? "")?.legalName ?? ""}`,
      sections: [
        ...paras.map((p) => ({ lines: p.split("\n") })),
        ...(o?.signedAt
          ? [
              {
                heading: "E-signature",
                lines: [`Signed electronically by ${c.name} on ${fmtDate(o.signedAt)}.`],
              },
            ]
          : []),
      ],
    };
  }
  return {
    kind: "pdf",
    title: c.name,
    subtitle: `${c.email}  |  ${c.phone}  |  ${c.area}, ${c.city}`,
    sections: [
      {
        heading: "Profile",
        lines: [
          `${c.yearsExperience ? `${c.yearsExperience} years of experience` : "Fresh graduate"}${c.history[0] ? `, most recently ${c.history[0].role} at ${c.history[0].company}` : ""}. Available ${c.availability.toLowerCase()}.`,
          `Expected salary: ${idr(c.expectedSalary)} per month.`,
        ],
      },
      {
        heading: "Work experience",
        lines: c.history.length
          ? c.history.flatMap((h) => [
              `${h.role}, ${h.company} (${fmtDate(h.start)} - ${h.end ? fmtDate(h.end) : "present"})`,
              `  ${h.summary}`,
            ])
          : ["No formal work experience yet."],
      },
      {
        heading: "Education",
        lines: [
          `${c.education.level} ${c.education.major}, ${c.education.institution} (${c.education.year})`,
        ],
      },
      {
        heading: "Skills",
        lines: [c.skills.length ? c.skills.join(", ") : "Basic computer skills, teamwork"],
      },
    ],
  };
});
