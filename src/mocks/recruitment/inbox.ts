/**
 * Recruitment in the Inbox: the decisions that wait on the hiring user (the
 * manager the role is hired for): the assessment review, the call after the
 * interview and the offer letter. They are decided in Recruitment, where the
 * scores, the recording and the letter are; the Inbox lists them, shows who
 * they wait on and when HR last reminded them, and links there.
 */
import { registerInboxSource, type InboxItem } from "@/mocks/inbox";
import { db, hiringReminders, recruitmentOf } from "@/mocks/recruitment/store";
import { hiringUserOf } from "@/lib/api/recruitment-status";
import { branchById } from "@/mocks/data/company";
import { fail } from "@/mocks/runtime";
import { fmtDate, idr } from "@/lib/format";
import type { Candidate } from "@/mocks/recruitment/types";

function decision(c: Candidate): { title: string; summary: string; at: string } | null {
  if (c.stage === "assessment-review")
    return {
      title: "Review the assessment",
      summary: `${c.appliedFor}, assessment ${c.assessment?.composite ?? "-"}/100`,
      at: c.stageAt,
    };
  if (c.stage === "interviewed" && c.interview?.review)
    return {
      title: "Decide after the interview",
      summary: `${c.appliedFor}, AI review: ${c.interview.review.verdict === "pass" ? "pass" : "reject"}`,
      at: c.interview.review.reviewedAt,
    };
  if (c.stage === "offer" && c.offer?.status === "awaiting-hr")
    return {
      title: "Approve the offer letter",
      summary: `${c.appliedFor}, ${idr(c.offer.salary)} a month, starts ${fmtDate(c.offer.startDate)}`,
      at: c.offer.draftedAt ?? c.stageAt,
    };
  return null;
}

registerInboxSource({
  key: "recruitment",
  category: "Recruitment",
  list: () =>
    db.candidates.flatMap<InboxItem>((c) => {
      if (c.excluded || !c.recruitmentId) return [];
      const d = decision(c);
      const user = hiringUserOf(c.recruitmentId);
      const rec = recruitmentOf(c.recruitmentId);
      if (!d || !user || !rec) return [];
      const href = `/recruitment/jobs/${rec.id}?candidate=${c.id}`;
      const reminder = hiringReminders.get(c.id);
      return [
        {
          id: `recruitment:${c.id}`,
          sourceKey: "recruitment",
          recordId: c.id,
          category: "Recruitment",
          // The hiring user: the request sits in their company's scope.
          employeeId: user.id,
          subject: { name: c.name, hue: c.hue },
          title: d.title,
          summary: d.summary,
          submittedAt: d.at,
          status: "pending",
          details: [
            { label: "Role", value: c.appliedFor },
            { label: "Site", value: branchById(rec.branchId)?.name ?? "-" },
            { label: "Decided by", value: `${user.fullName} (hiring user)` },
          ],
          steps: [{ approverId: user.id, status: "waiting" }],
          href,
          decideIn: { label: "Open in Recruitment", href },
          reminder: reminder ?? undefined,
        },
      ];
    }),
  approve: () => fail("Decide this in Recruitment, where the full review is."),
  reject: () => fail("Decide this in Recruitment, where the full review is."),
});
