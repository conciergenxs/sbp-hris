/**
 * The candidate-facing side of recruitment (SBP Careers): the intake form,
 * the recorded video assessment, the offer letter and the employee data form.
 * Every link carries a one-time token; submitting moves the candidate on
 * exactly as the automatic flow would.
 */
import { fail, mockRequest } from "@/mocks/runtime";
import { branchById, entityById } from "@/mocks/data/company";
import { fmtDate } from "@/lib/format";
import {
  ANSWER_SECONDS,
  assessmentQuestions,
  INTAKE_CORE_FIELDS,
  intakeQuestions,
  ONBOARDING_QUESTIONS,
} from "@/mocks/recruitment/catalog";
import { answersFromProfile } from "@/mocks/recruitment/seed";
import {
  completeAssessment,
  db,
  log,
  nowIso,
  offerLetterPath,
  receiveSignedOffer,
  recruitmentOf,
  submitIntake,
} from "@/mocks/recruitment/store";
import { registerMockFile } from "@/mocks/files";
import type {
  Source,
  Candidate,
  IntakeAnswer,
  IntakeQuestion,
  Offer,
  OnboardingDocKey,
  OnboardingQuestion,
  RecordedAnswer,
} from "@/mocks/recruitment/types";

export { ANSWER_SECONDS };

interface Header {
  candidateId: string;
  recruitmentId: string | null;
  name: string;
  firstName: string;
  role: string;
  company: string;
  site: string;
  siteAddress: string;
}

function header(c: Candidate): Header {
  const rec = recruitmentOf(c.recruitmentId);
  const br = rec ? branchById(rec.branchId) : null;
  return {
    candidateId: c.id,
    recruitmentId: c.recruitmentId,
    name: c.name,
    firstName: c.name.split(" ")[0]!,
    role: c.appliedFor,
    company: rec ? (entityById(rec.entityId)?.legalName ?? "SBP Group") : "SBP Group",
    site: br ? `${br.name}, ${br.city}` : "",
    siteAddress: br?.address ?? "",
  };
}

const byIntake = (t: string) => db.candidates.find((c) => c.intake?.token === t);
const byAssessment = (t: string) => db.candidates.find((c) => c.assessment?.token === t);
const byOffer = (t: string) => db.candidates.find((c) => c.offer?.token === t);
const byOnboarding = (t: string) => db.candidates.find((c) => c.onboarding?.formToken === t);

function expired(): never {
  return fail("This link is no longer valid. Check your email for the latest one.", 404);
}

// ── Intake ─────────────────────────────────────────────────────────────────
export interface IntakeForm extends Header {
  status: "open" | "submitted" | "closed";
  questions: IntakeQuestion[];
  coreFields: (typeof INTAKE_CORE_FIELDS)[number][];
  prefill: Record<number, string | string[]>;
  core: {
    birthDate: string;
    phone: string;
    city: string;
    currentSalary: string;
    expectedSalary: string;
  };
  cvFileName: string | null;
  submittedAt: string | null;
  /** Set once the assessment link has been sent after submitting. */
  assessmentToken: string | null;
  /** Where the candidate came from, for the greeting. */
  source: Source;
}

export function getIntakeForm(token: string): Promise<IntakeForm> {
  return mockRequest(() => {
    const c = byIntake(token) ?? expired();
    const answers = answersFromProfile(c);
    const prefill: Record<number, string | string[]> = {};
    for (const a of answers) if (a.type !== "files") prefill[a.index] = a.value;
    return {
      ...header(c),
      status: c.intake!.status === "submitted" ? "submitted" : c.excluded ? "closed" : "open",
      source: c.source,
      questions: intakeQuestions(c.positionId),
      coreFields: [...INTAKE_CORE_FIELDS],
      prefill,
      core: {
        birthDate: c.birthDate ?? "",
        phone: c.phone ?? "",
        city: c.city ?? "",
        currentSalary: c.currentSalary ? String(c.currentSalary) : "",
        expectedSalary: c.expectedSalary ? String(c.expectedSalary) : "",
      },
      cvFileName: c.cv?.fileName ?? null,
      submittedAt: c.intake!.submittedAt,
      assessmentToken:
        c.assessment?.invite.status === "sent" && c.assessment.status !== "completed"
          ? c.assessment.token
          : null,
    };
  });
}

export function markIntakeOpened(token: string): Promise<void> {
  return mockRequest(() => {
    const c = byIntake(token);
    if (c?.intake && !c.intake.openedAt) c.intake.openedAt = nowIso();
  });
}

export interface IntakeSubmission {
  answers: Record<number, string | string[]>;
  files: Record<number, { name: string; url: string }>;
  birthDate: string;
  phone: string;
  city: string;
  currentSalary: number | null;
  expectedSalary: number;
  cv: { name: string; url: string } | null;
}

export function submitIntakeForm(token: string, input: IntakeSubmission): Promise<void> {
  return mockRequest(() => {
    const c = byIntake(token) ?? expired();
    if (c.intake!.status === "submitted") fail("You've already submitted this form.");
    if (c.excluded) fail("This application is closed.");
    const qs = intakeQuestions(c.positionId);
    for (const q of qs) {
      const v = q.type === "files" ? input.files[q.index]?.name : input.answers[q.index];
      const empty = Array.isArray(v) ? v.length === 0 : !String(v ?? "").trim();
      if (q.required && empty) fail(`Answer "${q.label}".`);
    }
    if (!input.phone.trim()) fail("Enter your phone number.");
    if (!input.expectedSalary) fail("Enter your expected salary.");
    if (!input.cv && !c.cv) fail("Upload your CV.");
    const answers: IntakeAnswer[] = qs.map((q) => ({
      index: q.index,
      label: q.label,
      type: q.type,
      value:
        q.type === "files" ? (input.files[q.index]?.name ?? "") : (input.answers[q.index] ?? ""),
      fileUrl: q.type === "files" ? input.files[q.index]?.url : undefined,
    }));
    const get = (field: string) => {
      const q = qs.find((x) => x.mapsTo === field);
      return q ? (input.answers[q.index] as string | undefined) : undefined;
    };
    const photoQ = qs.find((q) => q.mapsTo === "photo");
    submitIntake(c, answers, {
      name: get("name"),
      email: get("email"),
      expectedJoin: get("expectedJoin"),
      phone: input.phone.trim(),
      city: input.city.trim(),
      birthDate: input.birthDate,
      currentSalary: input.currentSalary,
      expectedSalary: input.expectedSalary,
      photoUrl: photoQ ? (input.files[photoQ.index]?.url ?? null) : null,
      cv: input.cv ? { fileName: input.cv.name, url: input.cv.url } : undefined,
    });
  }, 600);
}

// ── Assessment ─────────────────────────────────────────────────────────────
export interface AssessmentSession extends Header {
  status: "not-started" | "in-progress" | "completed" | "closed";
  total: number;
  answered: number;
  /** The question being answered now; hidden until the candidate starts. */
  current: { index: number; question: string } | null;
  seconds: number;
}

export function getAssessment(token: string): Promise<AssessmentSession> {
  return mockRequest(() => {
    const c = byAssessment(token) ?? expired();
    const a = c.assessment!;
    const qs = assessmentQuestions(c.positionId);
    const answered = a.status === "completed" ? qs.length : a.answers.length;
    return {
      ...header(c),
      status: c.excluded && a.status !== "completed" ? "closed" : a.status,
      total: qs.length,
      answered,
      current:
        a.status === "in-progress" && answered < qs.length
          ? { index: answered, question: qs[answered]! }
          : null,
      seconds: ANSWER_SECONDS,
    };
  });
}

export function markAssessmentOpened(token: string): Promise<void> {
  return mockRequest(() => {
    const c = byAssessment(token);
    if (c?.assessment && !c.assessment.openedAt) c.assessment.openedAt = nowIso();
  });
}

export function startAssessment(token: string): Promise<void> {
  return mockRequest(() => {
    const c = byAssessment(token) ?? expired();
    const a = c.assessment!;
    if (a.status === "completed") fail("You've already completed this assessment.");
    a.openedAt = a.openedAt ?? nowIso();
    if (a.status === "not-started") {
      a.status = "in-progress";
      a.startedAt = nowIso();
      a.answers = [];
    }
  });
}

export function saveAnswer(
  token: string,
  input: { index: number; url: string; durationSec: number; method: RecordedAnswer["method"] },
): Promise<{ done: boolean }> {
  return mockRequest(() => {
    const c = byAssessment(token) ?? expired();
    const a = c.assessment!;
    if (a.status !== "in-progress") fail("This assessment isn't in progress.");
    const qs = assessmentQuestions(c.positionId);
    if (input.index !== a.answers.length) fail("Answer the questions in order.");
    a.answers.push({
      index: input.index,
      question: qs[input.index]!,
      url: input.url,
      durationSec: Math.max(1, Math.min(ANSWER_SECONDS, Math.round(input.durationSec))),
      recordedAt: nowIso(),
      method: input.method,
    });
    if (a.answers.length >= qs.length) {
      completeAssessment(c, a.answers);
      return { done: true };
    }
    return { done: false };
  }, 500);
}

// ── Offer ──────────────────────────────────────────────────────────────────
export interface OfferView extends Header {
  status: Offer["status"] | "closed";
  offer: Offer;
  letterPath: string;
  onboardingToken: string | null;
  onboardingSent: boolean;
}

export function getOffer(token: string): Promise<OfferView> {
  return mockRequest(() => {
    const c = byOffer(token) ?? expired();
    const o = c.offer!;
    if (o.status === "generating" || o.status === "awaiting-hr") expired();
    return {
      ...header(c),
      status: c.excluded ? "closed" : o.status,
      offer: o,
      letterPath: offerLetterPath(c),
      onboardingToken: c.onboarding?.formSent ? c.onboarding.formToken : null,
      onboardingSent: !!c.onboarding?.formSent,
    };
  });
}

export function markOfferOpened(token: string): Promise<void> {
  return mockRequest(() => {
    const c = byOffer(token);
    if (c?.offer && c.offer.status === "sent" && !c.offer.openedAt) c.offer.openedAt = nowIso();
  });
}

/**
 * The candidate signed the printed letter and uploads a scan or photo of it.
 * That accepts the offer: they move to Onboarding and get the data form.
 */
export function uploadSignedOffer(
  token: string,
  file: { fileName: string; bytes: number; url: string },
): Promise<void> {
  return mockRequest(() => {
    const c = byOffer(token) ?? expired();
    const o = c.offer!;
    if (o.status === "signed") fail("You've already sent your signed offer.");
    if (o.status !== "sent" || c.excluded) fail("This offer is no longer open.");
    if (!file.fileName) fail("Upload the signed offer letter.");
    if (file.bytes > 10 * 1024 * 1024) fail("Files can be up to 10 MB.");
    const path = `/files/recruitment-offer/${c.id}/${encodeURIComponent(file.fileName)}`;
    registerMockFile(path, { kind: "custom", build: () => fetch(file.url).then((r) => r.blob()) });
    receiveSignedOffer(c, { fileName: file.fileName, url: path });
  }, 700);
}

// ── Employee data form ────────────────────────────────────────────────────────
export interface OnboardingFormView extends Header {
  status: "open" | "submitted";
  questions: OnboardingQuestion[];
  prefill: Record<string, string>;
  documents: { key: OnboardingDocKey; fileName: string }[];
  startDate: string | null;
  /** Already known from the application and the offer, shown instead of asked. */
  known: { label: string; value: string }[];
}

export function getOnboardingForm(token: string): Promise<OnboardingFormView> {
  return mockRequest(() => {
    const c = byOnboarding(token) ?? expired();
    const ob = c.onboarding!;
    if (!ob.formSent) expired();
    return {
      ...header(c),
      status: ob.formSubmittedAt ? "submitted" : "open",
      questions: ONBOARDING_QUESTIONS,
      prefill: {
        birthDate: c.birthDate ?? "",
        children: "0",
        ...ob.formAnswers,
      },
      documents: ob.documents.map((d) => ({ key: d.key, fileName: d.fileName })),
      startDate: c.offer?.startDate ?? null,
      known: [
        { label: "Full name", value: c.name },
        { label: "Email", value: c.email ?? "-" },
        { label: "Phone", value: c.phone ?? "-" },
        { label: "Education", value: c.education || "-" },
        { label: "Role", value: c.appliedFor },
        { label: "First day", value: c.offer?.startDate ? fmtDate(c.offer.startDate) : "-" },
      ],
    };
  });
}

export function markOnboardingOpened(token: string): Promise<void> {
  return mockRequest(() => {
    const c = byOnboarding(token);
    if (c?.onboarding && !c.onboarding.formOpenedAt) c.onboarding.formOpenedAt = nowIso();
  });
}

export function submitOnboardingForm(
  token: string,
  input: {
    answers: Record<string, string>;
    documents: { key: OnboardingDocKey; fileName: string; url: string }[];
  },
): Promise<void> {
  return mockRequest(() => {
    const c = byOnboarding(token) ?? expired();
    const ob = c.onboarding!;
    if (ob.formSubmittedAt) fail("You've already submitted this form.");
    for (const q of ONBOARDING_QUESTIONS) {
      if (q.required && !String(input.answers[q.key] ?? "").trim()) fail(`Answer "${q.label}".`);
    }
    if (!/^\d{16}$/.test(input.answers.nik ?? "")) fail("NIK must be 16 digits.");
    if (!input.documents.some((d) => d.key === "ktp")) fail("Upload your KTP.");
    if (!input.documents.some((d) => d.key === "kk")) fail("Upload your Kartu Keluarga.");
    ob.formAnswers = { ...input.answers };
    ob.documents = input.documents;
    ob.formSubmittedAt = nowIso();
    ob.formOpenedAt = ob.formOpenedAt ?? nowIso();
    log("Employee data form submitted", `${c.name}, ${c.appliedFor}`, c.recruitmentId, c.id);
  }, 600);
}
