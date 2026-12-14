import type { ReactNode } from "react";
import { FileText, Linkedin, Mail, Phone } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { DetailList } from "@/components/app/page";
import { StatusBadge } from "@/components/app/status-badge";
import { fmtDate, idr } from "@/lib/format";
import { STAGE_LABEL, type DatabaseRow } from "@/lib/api/recruitment";
import { Block, CandidatePhoto, FileLink, sourceDetail } from "./shared";

const OFFER_STATUS = {
  generating: "Being drafted",
  "awaiting-hr": "Awaiting HR",
  sent: "Sent",
  signed: "Signed",
} as const;

function age(birthDate: string) {
  const b = new Date(birthDate);
  const now = new Date();
  let y = now.getFullYear() - b.getFullYear();
  if (now < new Date(now.getFullYear(), b.getMonth(), b.getDate())) y--;
  return y;
}

function Contact({ href, icon, children }: { href: string; icon: ReactNode; children: string }) {
  return (
    <a
      href={href}
      target={href.startsWith("http") ? "_blank" : undefined}
      rel="noreferrer"
      className="inline-flex min-w-0 items-center gap-1.5 text-foreground/80 hover:text-primary [&_svg]:h-3.5 [&_svg]:w-3.5 [&_svg]:shrink-0 [&_svg]:text-muted-foreground"
    >
      {icon}
      <span className="truncate">{children}</span>
    </a>
  );
}

/** Read-only candidate profile for the SBP Database. */
export function DatabaseDetailDialog({
  c,
  onClose,
}: {
  c: DatabaseRow | null;
  onClose: () => void;
}) {
  return (
    <Dialog open={!!c} onOpenChange={(v) => !v && onClose()}>
      <DialogContent
        onOpenAutoFocus={(e) => e.preventDefault()}
        className="flex max-h-[min(46rem,90vh)] max-w-2xl flex-col gap-0 overflow-hidden p-0"
      >
        {c ? <Profile c={c} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function Profile({ c }: { c: DatabaseRow }) {
  const place = [c.area, c.city].filter(Boolean).join(", ");
  const answers = c.intake?.answers.filter((a) => a.type !== "title" && a.type !== "email") ?? [];

  return (
    <>
      <header className="flex items-start gap-4 border-b px-6 pb-5 pt-6">
        <CandidatePhoto c={c} round className="h-12 w-12 shrink-0 text-sm" />
        <div className="min-w-0 flex-1 pr-8">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <DialogTitle className="text-lg leading-tight">{c.name}</DialogTitle>
            {c.excluded ? <StatusBadge tone="danger">Rejected</StatusBadge> : null}
          </div>
          <DialogDescription className="mt-0.5">
            {c.appliedFor}
            {place ? `, ${place}` : ""}
          </DialogDescription>
          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
            {c.phone ? (
              <Contact href={`tel:${c.phone.replace(/[^\d+]/g, "")}`} icon={<Phone />}>
                {c.phone}
              </Contact>
            ) : null}
            {c.email ? (
              <Contact href={`mailto:${c.email}`} icon={<Mail />}>
                {c.email}
              </Contact>
            ) : null}
            {c.linkedinUrl ? (
              <Contact href={c.linkedinUrl} icon={<Linkedin />}>
                LinkedIn
              </Contact>
            ) : null}
          </div>
        </div>
      </header>

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
        {c.recruitmentId !== null && c.runLabel ? (
          <Block title="Recruitment">
            <div className="flex items-center justify-between gap-3 rounded-lg border bg-card px-4 py-3">
              <span className="min-w-0 text-sm font-medium">{c.runLabel}</span>
              <StatusBadge tone={c.excluded ? "danger" : "neutral"} className="shrink-0">
                {c.excluded
                  ? `Rejected, ${STAGE_LABEL[c.stage].toLowerCase()}`
                  : STAGE_LABEL[c.stage]}
              </StatusBadge>
            </div>
          </Block>
        ) : null}

        <Block title="Background">
          <DetailList
            items={[
              {
                label: "Current role",
                value: c.currentRole
                  ? `${c.currentRole}${c.currentCompany ? `, ${c.currentCompany}` : ""}`
                  : "-",
              },
              { label: "Employment status", value: c.employmentStatus },
              { label: "Current salary", value: c.currentSalary ? idr(c.currentSalary) : "-" },
              {
                label: "Expected salary",
                value: c.expectedSalary ? idr(c.expectedSalary) : "-",
              },
              {
                label: "Experience",
                value: c.yearsExperience
                  ? `${c.yearsExperience} year${c.yearsExperience === 1 ? "" : "s"}`
                  : "Less than a year",
              },
              { label: "Education", value: c.education || "-" },
              {
                label: "Birth date",
                value: c.birthDate ? `${fmtDate(c.birthDate)} (${age(c.birthDate)})` : "-",
              },
              { label: "Can join", value: c.expectedJoin ? fmtDate(c.expectedJoin) : "-" },
            ]}
          />
          {c.skills.length ? (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {c.skills.map((s) => (
                <StatusBadge key={s} tone="neutral">
                  {s}
                </StatusBadge>
              ))}
            </div>
          ) : null}
        </Block>

        {c.cv ? (
          <Block
            title="CV"
            actions={
              c.cvMatch ? (
                <span className="text-sm text-muted-foreground">
                  Match{" "}
                  <span className="font-semibold text-foreground tabular">
                    {c.cvMatch.score}/100
                  </span>
                </span>
              ) : null
            }
          >
            <FileLink href={c.cv.url} className="max-w-full text-sm">
              <FileText className="h-4 w-4 shrink-0" />
              <span className="truncate">{c.cv.fileName}</span>
            </FileLink>
          </Block>
        ) : null}

        {c.assessment?.composite != null ? (
          <Block
            title="Assessment"
            actions={
              <span className="text-sm text-muted-foreground">
                Score{" "}
                <span className="font-semibold text-foreground tabular">
                  {c.assessment.composite}
                </span>
              </span>
            }
          >
            {c.assessment.summary ? (
              <p className="text-sm text-foreground/80">{c.assessment.summary}</p>
            ) : null}
          </Block>
        ) : null}

        {c.offer ? (
          <Block title="Offer" actions={<StatusBadge>{OFFER_STATUS[c.offer.status]}</StatusBadge>}>
            <p className="text-sm text-foreground/80">
              {idr(c.offer.salary)} a month, starting {fmtDate(c.offer.startDate)}
            </p>
          </Block>
        ) : null}

        {answers.length ? (
          <Block title="Application answers">
            <dl className="space-y-3">
              {answers.map((a) => (
                <div key={a.index}>
                  <dt className="text-xs text-muted-foreground">{a.label}</dt>
                  <dd className="mt-0.5 whitespace-pre-wrap break-words text-sm">
                    {Array.isArray(a.value)
                      ? a.value.join(", ") || "-"
                      : a.type === "rating"
                        ? `${a.value}/10`
                        : a.value || "-"}
                  </dd>
                </div>
              ))}
            </dl>
          </Block>
        ) : null}
      </div>

      <footer className="border-t px-6 py-3 text-xs text-muted-foreground">
        Applied {fmtDate(c.appliedAt)} via {sourceDetail(c)}
        {c.databaseOrigin ? `. In SBP Database since ${fmtDate(c.databaseOrigin.recordedAt)}` : ""}.
      </footer>
    </>
  );
}
