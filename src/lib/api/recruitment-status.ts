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
      if (c.source === "ecommurz") return { text: "Review the LinkedIn profile", hr: true };
      if (!c.cv) return { text: "No CV yet, first-contact email sent" };
      return c.cvMatch ? { text: "Review the CV", hr: true } : { text: "Analyze the CV", hr: true };
    case "shortlisted":
      if (!c.intake || c.intake.status === "sending")
        return {
          text: db ? "Sending the invitation…" : "Sending the intake form…",
          spinning: true,
        };
      if (c.source === "ecommurz" && !c.intake.openedAt)
        return { text: "Send the first-contact message by LinkedIn DM", hr: true };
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
        ? { text: "Taking the assessment…", spinning: true }
        : { text: "Waiting to start the assessment", spinning: true };
    case "assessment-review":
      return { text: "Review the assessment", hr: true };
    case "interview-scheduled": {
      const iv = c.interview;
      if (!iv) return { text: "Send the interview invite", hr: true };
      if (iv.status === "scheduled") return { text: `Interview ${fmtDateTime(iv.startsAt)}` };
      if (iv.status === "reschedule-requested")
        return { text: "Finding a new slot…", spinning: true };
      return { text: "Waiting for a booking", spinning: true };
    }
    case "interviewed":
      return c.interview?.review
        ? { text: "Make the final call", hr: true }
        : { text: "AI is reviewing the interview…", spinning: true };
    case "offer":
      if (c.offer?.status === "generating")
        return { text: "AI is drafting the offer…", spinning: true };
      if (c.offer?.status === "sent") return { text: "Waiting for the signature", spinning: true };
      return { text: "Approve the offer letter", hr: true };
    case "onboarding": {
      const ob = c.onboarding;
      if (!ob?.formSent) return { text: "Sending the onboarding form…", spinning: true };
      if (!ob.profileCreated && !ob.assetsDone)
        return { text: "Create profile, hand over assets", hr: true };
      if (!ob.profileCreated) return { text: "Create the employee profile", hr: true };
      if (!ob.assetsDone) return { text: "Hand over assets", hr: true };
      if (!ob.welcomeSent) return { text: "Sending the welcome message…", spinning: true };
      return { text: "Onboarding complete" };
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
