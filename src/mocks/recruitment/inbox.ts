/**
 * Offer approvals in the shared Inbox: hiring manager, then the Human
 * Capital manager. Approving the last step makes the offer ready to send.
 */
import { applyStep, registerInboxSource, type InboxItem } from "@/mocks/inbox";
import { branchById } from "@/mocks/data/company";
import { idr, fmtDate } from "@/lib/format";
import { candidates, jobs } from "./seed";
import { offerDecided } from "./store";

const KEY = "recruitment-offer";

function list(): InboxItem[] {
  const out: InboxItem[] = [];
  for (const c of candidates) {
    const o = c.offer;
    if (!o || !o.submittedAt) continue;
    const job = jobs.find((j) => j.id === c.jobId);
    if (!job) continue;
    const anyRejected = o.steps.some((s) => s.status === "rejected");
    const allApproved = o.steps.every((s) => s.status === "approved");
    const status = anyRejected ? "rejected" : allApproved ? "approved" : "pending";
    const gross = o.baseSalary + o.allowances.reduce((s, a) => s + a.amount, 0);
    out.push({
      id: `${KEY}:${o.id}`,
      sourceKey: KEY,
      recordId: o.id,
      category: "Recruitment",
      employeeId: job.recruiterId,
      title: `Offer approval: ${c.name}`,
      summary: `${job.title}, ${branchById(job.branchId)?.name ?? ""}. ${idr(o.baseSalary)} basic`,
      submittedAt: o.submittedAt,
      status,
      amount: gross,
      details: [
        { label: "Candidate", value: c.name },
        { label: "Position", value: `${job.title} (${job.code})` },
        {
          label: "Employment",
          value:
            o.employmentType === "Contract (PKWT)"
              ? `PKWT, ${o.contractMonths ?? 12} months`
              : o.employmentType === "Permanent"
                ? `PKWTT, ${o.probationMonths}-month probation`
                : o.employmentType,
        },
        { label: "Basic salary", value: idr(o.baseSalary) },
        {
          label: "Allowances",
          value: o.allowances.map((a) => `${a.label} ${idr(a.amount)}`).join(", ") || "-",
        },
        { label: "Budget", value: `${idr(job.salaryMin)} – ${idr(job.salaryMax)}` },
        { label: "Start date", value: fmtDate(o.startDate) },
        { label: "AI match score", value: String(c.ai.score) },
      ],
      steps: o.steps,
      href: `/recruitment/jobs/${job.id}?candidate=${c.id}`,
    });
  }
  return out;
}

function find(recordId: string) {
  return candidates.find((c) => c.offer?.id === recordId);
}

registerInboxSource({
  key: KEY,
  category: "Recruitment",
  list,
  approve(recordId, approverId, note) {
    const c = find(recordId);
    if (!c?.offer) return;
    const status = applyStep(c.offer.steps, approverId, "approved", note);
    offerDecided(c, status === "approved" ? "approved" : "pending", approverId, note);
  },
  reject(recordId, approverId, note) {
    const c = find(recordId);
    if (!c?.offer) return;
    applyStep(c.offer.steps, approverId, "rejected", note);
    offerDecided(c, "rejected", approverId, note);
  },
});
