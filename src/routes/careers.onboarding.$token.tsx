import { useEffect, useRef, useState, type FormEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";
import { CheckCircle2, Loader2, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useApi, useMutation } from "@/lib/use-api";
import { fmtDate } from "@/lib/format";
import {
  getOnboardingForm,
  markOnboardingOpened,
  submitOnboardingForm,
  type OnboardingFormView,
} from "@/lib/api/recruitment-careers";
import { ONBOARDING_DOC_LABEL, type OnboardingDocKey } from "@/mocks/recruitment/types";
import {
  CareersCard,
  CareersError,
  CareersLoading,
  CareersShell,
  Done,
  FieldLabel,
  RoleHero,
} from "@/components/careers/layout";
import { UploadBox, type Uploaded } from "@/components/careers/upload";

export const Route = createFileRoute("/careers/onboarding/$token")({
  head: () => ({ meta: [{ title: "Employee data form, SBP Careers" }] }),
  component: Page,
});

function Page() {
  const { token } = Route.useParams();
  const data = useApi(() => getOnboardingForm(token), [token]);
  useEffect(() => {
    void markOnboardingOpened(token);
  }, [token]);
  const d = data.data;
  return (
    <CareersShell ctx={d ? { candidateId: d.candidateId, recruitmentId: d.recruitmentId } : null}>
      {data.error ? (
        <CareersError message={data.error.message} />
      ) : !d ? (
        <CareersLoading />
      ) : (
        <>
          <RoleHero eyebrow="Employee data form" role={d.role} company={d.company} site={d.site} />
          {d.status === "submitted" ? (
            <Done icon={<CheckCircle2 />} title="You're all set">
              <p>
                Thank you, {d.firstName}. HR is preparing your employee profile, ESS account,
                uniform and ID card
                {d.startDate ? ` for your first day on ${fmtDate(d.startDate)}` : ""}.
              </p>
              <p>Bring your original KTP and KK on your first day.</p>
            </Done>
          ) : (
            <FormBody d={d} token={token} />
          )}
        </>
      )}
    </CareersShell>
  );
}

const DOCS: { key: OnboardingDocKey; required: boolean; hint: string }[] = [
  { key: "ktp", required: true, hint: "Photo or scan of your KTP" },
  { key: "npwp", required: false, hint: "If you have one" },
  { key: "kk", required: true, hint: "Photo or scan of your family card" },
  { key: "diploma", required: false, hint: "Your highest diploma, if you have it at hand" },
];

function FormBody({ d, token }: { d: OnboardingFormView; token: string }) {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [docs, setDocs] = useState<Partial<Record<OnboardingDocKey, Uploaded | null>>>({});
  const [error, setError] = useState<string | null>(null);
  const seeded = useRef(false);
  const submit = useMutation(submitOnboardingForm);

  useEffect(() => {
    if (seeded.current) return;
    seeded.current = true;
    setAnswers(d.prefill);
  }, [d]);

  const sections = [...new Set(d.questions.map((q) => q.section))];
  const set = (k: string, v: string) => setAnswers((a) => ({ ...a, [k]: v }));

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const missing = d.questions.find((q) => q.required && !String(answers[q.key] ?? "").trim());
    if (missing) {
      setError(`Please answer "${missing.label}".`);
      document
        .getElementById(`ob-${missing.key}`)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    const missingDoc = DOCS.find((x) => x.required && !docs[x.key]);
    if (missingDoc) return setError(`Upload your ${ONBOARDING_DOC_LABEL[missingDoc.key]}.`);
    try {
      await submit.run(token, {
        answers,
        documents: DOCS.filter((x) => docs[x.key]).map((x) => ({
          key: x.key,
          fileName: docs[x.key]!.name,
          url: docs[x.key]!.url,
        })),
      });
      toast.success("Employee data form sent");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <p className="text-sm text-foreground/85">
        Welcome aboard, {d.firstName}. HR uses this form to set up your employee profile, salary
        payments, BPJS and tax. What we already have from your application is filled in, so it takes
        about five minutes.
      </p>
      <CareersCard
        title="From your application"
        description="Already on file. Tell HR if anything here is wrong."
      >
        <dl className="grid gap-x-5 gap-y-3 text-sm sm:grid-cols-2">
          {d.known.map((k) => (
            <div key={k.label} className="min-w-0">
              <dt className="text-xs text-muted-foreground">{k.label}</dt>
              <dd className="truncate font-medium">{k.value}</dd>
            </div>
          ))}
        </dl>
      </CareersCard>
      {sections.map((section) => (
        <CareersCard key={section} title={section}>
          <div className="grid gap-5 sm:grid-cols-2">
            {d.questions
              .filter((q) => q.section === section)
              .map((q) => (
                <div key={q.key} className={q.key === "address" ? "sm:col-span-2" : ""}>
                  <FieldLabel htmlFor={`ob-${q.key}`} required={q.required} help={q.help}>
                    {q.label}
                  </FieldLabel>
                  {q.type === "select" ? (
                    <Select value={answers[q.key] ?? ""} onValueChange={(v) => set(q.key, v)}>
                      <SelectTrigger id={`ob-${q.key}`} className="h-11" aria-label={q.label}>
                        <SelectValue placeholder="Select" />
                      </SelectTrigger>
                      <SelectContent>
                        {q.options!.map((o) => (
                          <SelectItem key={o} value={o}>
                            {o}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <Input
                      id={`ob-${q.key}`}
                      type={q.type === "date" ? "date" : q.type === "number" ? "number" : "text"}
                      inputMode={
                        q.key === "nik" || q.key === "accountNumber" || q.type === "number"
                          ? "numeric"
                          : undefined
                      }
                      min={q.type === "number" ? 0 : undefined}
                      value={answers[q.key] ?? ""}
                      onChange={(e) => set(q.key, e.target.value)}
                      placeholder={q.placeholder}
                      className="h-11"
                    />
                  )}
                </div>
              ))}
          </div>
        </CareersCard>
      ))}
      <CareersCard
        title="Documents"
        description="Clear photos are fine. We check them against your originals on your first day."
      >
        <div className="space-y-4">
          {DOCS.map((x) => (
            <div key={x.key}>
              <FieldLabel htmlFor={`doc-${x.key}`} required={x.required}>
                {ONBOARDING_DOC_LABEL[x.key]}
              </FieldLabel>
              <UploadBox
                id={`doc-${x.key}`}
                value={docs[x.key] ?? null}
                onChange={(v) => setDocs((s) => ({ ...s, [x.key]: v }))}
                accept="image/*,.pdf"
                image
                hint={x.hint}
              />
            </div>
          ))}
        </div>
      </CareersCard>
      {error ? (
        <p
          role="alert"
          className="rounded-xl border border-danger/20 bg-danger-soft px-4 py-3 text-sm text-danger"
        >
          {error}
        </p>
      ) : null}
      <Button type="submit" size="lg" className="h-12 w-full text-base" disabled={submit.pending}>
        {submit.pending ? <Loader2 className="animate-spin" /> : <Send />} Submit employee data form
      </Button>
    </form>
  );
}
