import { useEffect, useRef, useState, type FormEvent } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { ArrowRight, CheckCircle2, Loader2, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useApi, useMutation } from "@/lib/use-api";
import { cn } from "@/lib/utils";
import { fmtDate, idr } from "@/lib/format";
import {
  getIntakeForm,
  markIntakeOpened,
  submitIntakeForm,
  type IntakeForm,
} from "@/lib/api/recruitment-careers";
import { SOURCE_LABEL, type IntakeQuestion } from "@/mocks/recruitment/types";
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

export const Route = createFileRoute("/careers/apply/$token")({
  head: () => ({ meta: [{ title: "Application form, SBP Careers" }] }),
  component: Page,
});

function Page() {
  const { token } = Route.useParams();
  const form = useApi(() => getIntakeForm(token), [token]);
  useEffect(() => {
    void markIntakeOpened(token);
  }, [token]);
  const d = form.data;
  return (
    <CareersShell ctx={d ? { candidateId: d.candidateId, recruitmentId: d.recruitmentId } : null}>
      {form.error ? (
        <CareersError message={form.error.message} />
      ) : !d ? (
        <CareersLoading />
      ) : (
        <>
          <RoleHero eyebrow="Application form" role={d.role} company={d.company} site={d.site} />
          {d.status === "submitted" ? (
            <Done icon={<CheckCircle2 />} title={`Thank you, ${d.firstName}`}>
              <p>
                We received your application form
                {d.submittedAt ? ` on ${fmtDate(d.submittedAt)}` : ""}. Next is a short video
                assessment: three questions, two minutes each.
              </p>
              {d.assessmentToken ? (
                <Button asChild>
                  <Link to="/careers/assessment/$token" params={{ token: d.assessmentToken }}>
                    Start the video assessment <ArrowRight />
                  </Link>
                </Button>
              ) : (
                <p className="flex items-center justify-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin text-primary" /> Sending the assessment
                  link to your email…
                </p>
              )}
            </Done>
          ) : d.status === "closed" ? (
            <CareersError message="This application is closed. Thank you for your interest in SBP Group." />
          ) : (
            <IntakeFormBody d={d} token={token} />
          )}
        </>
      )}
    </CareersShell>
  );
}

function Chip({
  on,
  children,
  onClick,
}: {
  on: boolean;
  children: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        "rounded-full border px-3 py-1.5 text-sm transition-colors",
        on
          ? "border-primary bg-magenta-soft font-medium text-primary"
          : "bg-card text-foreground hover:border-primary/40",
      )}
    >
      {children}
    </button>
  );
}

function QuestionField({
  q,
  value,
  onChange,
  file,
  onFile,
}: {
  q: IntakeQuestion;
  value: string | string[] | undefined;
  onChange: (v: string | string[]) => void;
  file: Uploaded | null;
  onFile: (f: Uploaded | null) => void;
}) {
  const id = `q-${q.index}`;
  const str = typeof value === "string" ? value : "";
  const arr = Array.isArray(value) ? value : [];
  let control: React.ReactNode;
  switch (q.type) {
    case "title":
    case "email":
    case "url":
    case "number":
    case "date":
      control = (
        <Input
          id={id}
          type={q.type === "title" ? "text" : q.type}
          inputMode={q.type === "number" ? "numeric" : undefined}
          value={str}
          min={q.type === "number" ? 0 : undefined}
          onChange={(e) => onChange(e.target.value)}
          placeholder={q.placeholder}
          className="h-11"
        />
      );
      break;
    case "rich_text":
      control = (
        <Textarea
          id={id}
          value={str}
          onChange={(e) => onChange(e.target.value)}
          placeholder={q.placeholder}
          className="min-h-[110px]"
        />
      );
      break;
    case "rating":
      control = (
        <div className="grid grid-cols-10 gap-1" role="radiogroup" aria-label={q.label}>
          {Array.from({ length: 10 }, (_, i) => String(i + 1)).map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={str === n}
              onClick={() => onChange(n)}
              className={cn(
                "h-10 rounded-lg border text-sm font-medium tabular transition-colors",
                str === n
                  ? "border-primary bg-primary text-white"
                  : "bg-card hover:border-primary/40",
              )}
            >
              {n}
            </button>
          ))}
        </div>
      );
      break;
    case "select":
      control = (
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={q.label}>
          {q.options.map((o) => (
            <Chip key={o} on={str === o} onClick={() => onChange(o)}>
              {o}
            </Chip>
          ))}
        </div>
      );
      break;
    case "multi_select":
      control = (
        <div className="flex flex-wrap gap-2">
          {q.options.map((o) => (
            <Chip
              key={o}
              on={arr.includes(o)}
              onClick={() => onChange(arr.includes(o) ? arr.filter((x) => x !== o) : [...arr, o])}
            >
              {o}
            </Chip>
          ))}
        </div>
      );
      break;
    case "files":
      control = (
        <UploadBox
          id={id}
          value={file}
          onChange={onFile}
          accept="image/*"
          image
          hint="JPG or PNG, a clear front-facing photo"
        />
      );
      break;
  }
  return (
    <div>
      <FieldLabel htmlFor={id} required={q.required} help={q.type === "files" ? undefined : q.help}>
        {q.label}
      </FieldLabel>
      {control}
    </div>
  );
}

function IntakeFormBody({ d, token }: { d: IntakeForm; token: string }) {
  const [answers, setAnswers] = useState<Record<number, string | string[]>>({});
  const [files, setFiles] = useState<Record<number, Uploaded | null>>({});
  const [core, setCore] = useState(d.core);
  const [cv, setCv] = useState<Uploaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const seeded = useRef(false);
  const submit = useMutation(submitIntakeForm);

  useEffect(() => {
    if (seeded.current) return;
    seeded.current = true;
    setAnswers(d.prefill);
    setCore(d.core);
  }, [d]);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    for (const q of d.questions) {
      if (!q.required) continue;
      const v = q.type === "files" ? files[q.index]?.name : answers[q.index];
      if (Array.isArray(v) ? !v.length : !String(v ?? "").trim()) {
        setError(`Please answer "${q.label}".`);
        document
          .getElementById(`q-${q.index}`)
          ?.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }
    }
    try {
      await submit.run(token, {
        answers,
        files: Object.fromEntries(
          Object.entries(files)
            .filter(([, f]) => f)
            .map(([k, f]) => [Number(k), { name: f!.name, url: f!.url }]),
        ),
        birthDate: core.birthDate,
        phone: core.phone,
        city: core.city,
        currentSalary: core.currentSalary ? Number(core.currentSalary) : null,
        expectedSalary: Number(core.expectedSalary || 0),
        cv: cv ? { name: cv.name, url: cv.url } : null,
      });
      toast.success("Application form sent");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const [first, rest] = [d.questions.slice(0, 3), d.questions.slice(3)];
  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <p className="text-sm text-muted-foreground">
        {d.source === "jobstreet" || d.source === "linkedin" || d.source === "threads"
          ? `Hi ${d.firstName}, thanks for applying through ${SOURCE_LABEL[d.source]}.`
          : `Hi ${d.firstName}, we'd like to consider you for the ${d.role} role at ${d.company}.`}{" "}
        We pre-filled what we could from your CV, so check each answer and fill in the rest. It
        takes about five minutes.
      </p>
      <CareersCard title="About you">
        <div className="space-y-4">
          {first.map((q) => (
            <QuestionField
              key={q.index}
              q={q}
              value={answers[q.index]}
              onChange={(v) => setAnswers((a) => ({ ...a, [q.index]: v }))}
              file={files[q.index] ?? null}
              onFile={(f) => setFiles((x) => ({ ...x, [q.index]: f }))}
            />
          ))}
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <FieldLabel htmlFor="birthDate" required>
                Date of birth
              </FieldLabel>
              <Input
                id="birthDate"
                type="date"
                value={core.birthDate}
                onChange={(e) => setCore({ ...core, birthDate: e.target.value })}
                className="h-11"
              />
            </div>
            <div>
              <FieldLabel htmlFor="phone" required>
                Phone or WhatsApp
              </FieldLabel>
              <Input
                id="phone"
                type="tel"
                value={core.phone}
                onChange={(e) => setCore({ ...core, phone: e.target.value })}
                className="h-11"
              />
            </div>
          </div>
          <div>
            <FieldLabel htmlFor="city" required>
              City you live in
            </FieldLabel>
            <Input
              id="city"
              value={core.city}
              onChange={(e) => setCore({ ...core, city: e.target.value })}
              className="h-11"
            />
          </div>
        </div>
      </CareersCard>

      <CareersCard title="Your experience" description={`Questions about the ${d.role} role.`}>
        <div className="space-y-5">
          {rest.map((q) => (
            <QuestionField
              key={q.index}
              q={q}
              value={answers[q.index]}
              onChange={(v) => setAnswers((a) => ({ ...a, [q.index]: v }))}
              file={files[q.index] ?? null}
              onFile={(f) => setFiles((x) => ({ ...x, [q.index]: f }))}
            />
          ))}
        </div>
      </CareersCard>

      <CareersCard title="Salary and CV">
        <div className="space-y-4">
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <FieldLabel htmlFor="currentSalary" help="Leave empty if you're not working now.">
                Current salary a month (Rp)
              </FieldLabel>
              <Input
                id="currentSalary"
                type="number"
                inputMode="numeric"
                min={0}
                step={50000}
                value={core.currentSalary}
                onChange={(e) => setCore({ ...core, currentSalary: e.target.value })}
                className="h-11"
              />
              {Number(core.currentSalary) > 0 ? (
                <p className="mt-1.5 text-xs text-muted-foreground tabular">
                  {idr(Number(core.currentSalary))} a month
                </p>
              ) : null}
            </div>
            <div>
              <FieldLabel htmlFor="expectedSalary" required help="Gross, before tax.">
                Expected salary a month (Rp)
              </FieldLabel>
              <Input
                id="expectedSalary"
                type="number"
                inputMode="numeric"
                min={0}
                step={50000}
                value={core.expectedSalary}
                onChange={(e) => setCore({ ...core, expectedSalary: e.target.value })}
                className="h-11"
              />
              {Number(core.expectedSalary) > 0 ? (
                <p className="mt-1.5 text-xs text-muted-foreground tabular">
                  {idr(Number(core.expectedSalary))} a month
                </p>
              ) : null}
            </div>
          </div>
          <div>
            <FieldLabel htmlFor="cv" required={!d.cvFileName}>
              CV
            </FieldLabel>
            <UploadBox
              id="cv"
              value={cv}
              onChange={setCv}
              accept=".pdf,.doc,.docx,image/*"
              hint="PDF or Word, up to 5 MB"
              existing={d.cvFileName}
            />
          </div>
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
        {submit.pending ? <Loader2 className="animate-spin" /> : <Send />} Submit application
      </Button>
      <p className="text-center text-xs text-muted-foreground">
        By submitting, you agree that SBP Group processes your data for this recruitment, under UU
        PDP No. 27/2022.
      </p>
    </form>
  );
}
