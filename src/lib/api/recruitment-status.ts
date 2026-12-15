/**
 * Where a candidate is in the pipeline, in one short line, and whether HR is
 * the one who has to act next. Shared by the board cards, the candidate
 * dialog and the run counts on the landing.
 */
import { fmtDateTime } from "@/lib/format";
import type { Candidate } from "@/mocks/recruitment/types";

export interface CardStatus {
  text: string;
  /** Something is running (AI, the candidate) and nobody needs to act. */
  spinning?: boolean;
  /** HR is the one who has to act next. */
  hr?: boolean;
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
      return { text: "Awaiting review by HR", hr: true };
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
        ? { text: "Awaiting HR decision", hr: true }
        : { text: "Waiting for the AI interview review…", spinning: true };
    case "offer":
      if (c.offer?.status === "generating")
        return { text: "AI is drafting the offer…", spinning: true };
      if (c.offer?.status === "sent") return { text: "Offer sent, waiting for the signed letter" };
      return { text: "Awaiting HR review", hr: true };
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

/** The quiet line on a run opened from a headcount request, or null. */
export function mppLine(r: { mppNumber: string | null; headcount?: number | null }) {
  if (!r.mppNumber) return null;
  const n = r.headcount ?? 0;
  return `From headcount request ${r.mppNumber}${n ? `, ${n} position${n === 1 ? "" : "s"}` : ""}`;
}
