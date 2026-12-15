/**
 * Where a candidate is in the pipeline, in one short line, and who has to act
 * next: HR, or the hiring user (the manager the role is hired for). Shared by
 * the board cards, the candidate dialog and the run counts on the landing.
 */
import { fmtDateTime } from "@/lib/format";
import type { Candidate } from "@/mocks/recruitment/types";
import { recruitmentOf } from "@/mocks/recruitment/store";
import { mppRequests } from "@/mocks/employees/store";
import { employeeById, employees, type Employee } from "@/mocks/data/employees";
import { levelById } from "@/mocks/data/company";

/**
 * The hiring user of a run: the manager who asked for the headcount, or, for a
 * run without a headcount request, the head of that department at the site.
 * They review the assessment, decide after the interview and approve the offer.
 */
export function hiringUserOf(recruitmentId: string | null): Employee | null {
  const rec = recruitmentOf(recruitmentId);
  if (!rec) return null;
  const mpp = rec.mppRequestId ? mppRequests.find((x) => x.id === rec.mppRequestId) : undefined;
  const requester = mpp ? employeeById(mpp.requesterId) : undefined;
  if (requester?.active) return requester;
  const rank = (e: Employee) => levelById(e.levelId)?.rank ?? 99;
  const senior = (xs: Employee[]) => [...xs].sort((a, b) => rank(a) - rank(b))[0];
  const dept = employees.filter((e) => e.active && e.departmentId === rec.departmentId);
  return senior(dept.filter((e) => e.branchId === rec.branchId)) ?? senior(dept) ?? null;
}

export interface CardStatus {
  text: string;
  /** Something is running (AI, the candidate) and nobody needs to act. */
  spinning?: boolean;
  /** HR is the one who has to act next. */
  hr?: boolean;
  /** The hiring user decides next (Super Admin can decide in their place). */
  user?: boolean;
}

/** Where the candidate is right now, in one short line for the card. */
export function cardStatus(c: Candidate): CardStatus | null {
  if (c.excluded) return null;
  const db = c.source === "database";
  switch (c.stage) {
    case "sourced":
      if (c.analyzing) return { text: "AI is scoring the CV…", spinning: true };
      if (!c.cv) return { text: "No CV on file, email sent, waiting for reply" };
      return c.cvMatch
        ? { text: `Match score ${c.cvMatch.score}/100, awaiting manual review`, hr: true }
        : { text: "CV not analyzed yet, awaiting manual review", hr: true };
    case "shortlisted":
      if (!c.intake || c.intake.status === "sending")
        return {
          text: db ? "Sending the invitation…" : "Sending the intake form…",
          spinning: true,
        };
      return c.intake.openedAt
        ? {
            text: db ? "Filling in the application…" : "Filling in the intake form…",
            spinning: true,
          }
        : {
            text: db ? "Waiting for the application" : "Waiting for the intake form",
            spinning: true,
          };
    case "assessment":
      return c.assessment?.status === "in-progress"
        ? { text: "Candidate is working on the assessment…", spinning: true }
        : { text: "Waiting for the candidate to start the assessment…", spinning: true };
    case "assessment-review":
      return { text: "Awaiting review by user", user: true };
    case "interview-scheduled": {
      const iv = c.interview;
      if (!iv) return { text: "Awaiting interview invite from HR", hr: true };
      if (iv.status === "scheduled") return { text: `Booked for ${fmtDateTime(iv.startsAt)}` };
      if (iv.status === "reschedule-requested")
        return { text: "Finding a new slot…", spinning: true };
      return { text: "Waiting for the candidate to book a slot…", spinning: true };
    }
    case "interviewed":
      return c.interview?.review
        ? {
            text: "Awaiting decision by user",
            user: true,
          }
        : { text: "Waiting for the AI interview review…", spinning: true };
    case "offer":
      if (c.offer?.status === "generating")
        return { text: "AI is drafting the offer…", spinning: true };
      if (c.offer?.status === "sent") return { text: "Offer sent, waiting for the signed letter" };
      return {
        text: "Awaiting offer approval by user",
        user: true,
      };
    case "onboarding": {
      const ob = c.onboarding;
      if (!ob?.formSent) return { text: "Sending the employee data form…", spinning: true };
      if (!ob.formSubmittedAt)
        return { text: "Waiting for the employee data form", spinning: true };
      if (!ob.profileCreated) return { text: "Create the employee profile", hr: true };
      return { text: "Hired, onboarding in Employee 360" };
    }
  }
}

export const needsHr = (c: Candidate) => !!cardStatus(c)?.hr;
/** Waiting on someone in the company: HR or the hiring user. */
export const needsAction = (c: Candidate) => {
  const s = cardStatus(c);
  return !!(s?.hr || s?.user);
};

/** The quiet line on a run opened from a headcount request, or null. */
export function mppLine(r: { mppNumber: string | null; headcount?: number | null }) {
  if (!r.mppNumber) return null;
  const n = r.headcount ?? 0;
  return `From headcount request ${r.mppNumber}${n ? `, ${n} position${n === 1 ? "" : "s"}` : ""}`;
}
