/**
 * Onboarding beyond the task list (Talenta: Employees › Onboarding): set up
 * with a task template and PICs, forms and documents that go out when
 * onboarding starts, reminders, and the work location from live attendance.
 */
import { fail, mockRequest, must, newId } from "@/mocks/runtime";
import { registerMockFile } from "@/mocks/files";
import { fmtDate } from "@/lib/format";
import { employeeById, type Employee } from "@/mocks/data/employees";
import { branchById, entityById } from "@/mocks/data/company";
import {
  gaFor,
  hrFor,
  managerOf,
  onboardings,
  onboardingTasks,
  uploadedDocuments,
  type ChecklistTask,
  type EmployeeDocument,
  type Onboarding,
} from "@/mocks/employees/store";
import {
  blankExtras,
  RECRUITMENT_FORM_ID,
  ONBOARDING_TEMPLATES,
  onboardingExtras,
  syncOnboardingAudience,
  type OnbExtras,
  type OnboardingTemplateKey,
} from "@/mocks/employees/onboarding-extra";
import { docTemplates, forms, submissions } from "@/mocks/productivity";
import { checksFor, siteCenter } from "@/mocks/time/geo";
import { scheduleName } from "@/mocks/employees/labels";
import {
  formatDocNumber,
  generateDocuments,
  renderTemplate,
  shortcodeValues,
} from "@/lib/api/productivity";
import { startOnboarding } from "@/lib/api/employees";
import { hireTasks } from "@/mocks/employees/hire-tasks";

export { ONBOARDING_TEMPLATES, RECRUITMENT_FORM_ID, type OnboardingTemplateKey, type OnbExtras };

/** Letters sent before this session, so their links open. */
for (const [id, x] of onboardingExtras) {
  const o = onboardings.find((y) => y.id === id);
  const e = employeeById(o?.employeeId);
  if (!o || !e) continue;
  x.documents.forEach((d, i) => {
    const t = docTemplates.find((y) => y.id === d.templateId);
    if (!d.path || !t) return;
    const number = formatDocNumber(t.numberFormat, t.nextNumber - 20 - i);
    registerMockFile(d.path, () => {
      const lines = renderTemplate(t.body, shortcodeValues(e, number)).split("\n");
      return {
        kind: "pdf" as const,
        title: lines[0] ?? t.name,
        subtitle: entityById(e.entityId)?.legalName,
        sections: [{ lines: lines.slice(1).filter((l, k, a) => l || a[k - 1]) }],
      };
    });
  });
}

export interface OnboardingPics {
  hrId: string;
  gaId: string;
  buddyId: string;
}

/** Who picks up tasks by default: site HR, site GA and the manager as buddy. */
export function defaultPics(employeeId: string): OnboardingPics {
  const e = must(employeeById(employeeId), "Employee");
  const hr = hrFor(e);
  return { hrId: hr.id, gaId: gaFor(e).id, buddyId: (managerOf(e) ?? hr).id };
}

/** The tasks a template gives this employee, with the PICs filled in. */
export function templateTasks(
  e: Employee,
  key: OnboardingTemplateKey,
  pics?: Partial<OnboardingPics>,
): ChecklistTask[] {
  const base = defaultPics(e.id);
  const office = key === "office";
  return onboardingTasks(e).map((t) => {
    let title = t.title;
    if (t.category === "Assets")
      title = office
        ? "Hand over laptop, ID card and access card"
        : "Hand over uniform, ID card and PPE";
    if (t.title.startsWith("Company orientation"))
      title = office ? "Company orientation" : "Company orientation and K3 safety induction";
    const assigneeId =
      t.assigneeId === e.id
        ? e.id
        : t.assigneeId === base.hrId
          ? (pics?.hrId ?? base.hrId)
          : t.assigneeId === base.gaId
            ? (pics?.gaId ?? base.gaId)
            : (pics?.buddyId ?? base.buddyId);
    return { ...t, title, assigneeId };
  });
}

export interface SetUpInput {
  employeeIds: string[];
  /** Leave empty to match each person's role. */
  templateKey?: OnboardingTemplateKey;
  /** Only for a single new joiner; otherwise each gets their site's PICs. */
  pics?: Partial<OnboardingPics>;
  formIds: string[];
  documentIds: string[];
}

export function setUpOnboardingWith(input: SetUpInput): Promise<number> {
  return mockRequest(() => {
    if (!input.employeeIds.length) fail("Pick at least one new joiner.");
    let n = 0;
    for (const id of input.employeeIds) {
      const e = employeeById(id);
      if (!e || onboardings.some((o) => o.employeeId === id)) continue;
      const key =
        input.templateKey ?? (blankExtras({ employeeId: id }).templateKey as OnboardingTemplateKey);
      const o: Onboarding = {
        id: `onb-${id}`,
        employeeId: id,
        status: "Not started",
        createdAt: new Date().toISOString(),
        startedAt: null,
        completedAt: null,
        tasks: templateTasks(e, key, input.employeeIds.length === 1 ? input.pics : undefined),
      };
      onboardings.push(o);
      onboardingExtras.set(o.id, {
        ...blankExtras(o),
        templateKey: key,
        forms: input.formIds.map((formId) => ({ formId, status: "Not sent", at: null })),
        documents: input.documentIds.map((templateId) => ({
          templateId,
          status: "Not sent",
          at: null,
          path: null,
        })),
      });
      n += 1;
    }
    syncOnboardingAudience();
    return n;
  }, 300);
}

const extrasOf = (id: string) => {
  const o = must(
    onboardings.find((x) => x.id === id),
    "Onboarding",
  );
  if (!onboardingExtras.has(id)) onboardingExtras.set(id, blankExtras(o));
  return { o, x: onboardingExtras.get(id)! };
};

export interface OnboardingDetail {
  extras: OnbExtras;
  location: {
    site: string;
    address: string;
    lat: number;
    lng: number;
    radius: number;
    schedule: string;
  } | null;
}

export function getOnboardingDetail(id: string): Promise<OnboardingDetail> {
  return mockRequest(() => {
    const { o, x } = extrasOf(id);
    const e = employeeById(o.employeeId);
    const br = e ? branchById(e.branchId) : undefined;
    const pin = br ? siteCenter(br.id) : null;
    return {
      extras: structuredClone(x),
      location:
        br && pin && br.lat !== undefined
          ? {
              site: br.name,
              address: br.address,
              lat: pin.lat,
              lng: pin.lng,
              radius: checksFor(br.id).radius,
              schedule: scheduleName(e?.scheduleId),
            }
          : null,
    };
  });
}

/** Forms and letter templates that can be added to an onboarding. */
export function onboardingCatalog() {
  return {
    forms: forms
      .filter((f) => f.status !== "Closed")
      .map((f) => ({ id: f.id, name: f.name, description: f.description })),
    documents: docTemplates
      .filter((t) => t.category === "Employee")
      .map((t) => ({ id: t.id, name: t.name, description: t.description })),
  };
}

export function addOnboardingItem(
  id: string,
  kind: "form" | "document",
  itemId: string,
): Promise<void> {
  return mockRequest(() => {
    const { o, x } = extrasOf(id);
    if (o.status === "Completed") fail("This onboarding is completed.");
    if (kind === "form") {
      if (x.forms.some((f) => f.formId === itemId)) fail("That form is already on the list.");
      // Added after the start, it goes out right away.
      const live = o.status === "In progress";
      x.forms.push({
        formId: itemId,
        status: live ? "Sent" : "Not sent",
        at: live ? new Date().toISOString() : null,
      });
    } else {
      if (x.documents.some((d) => d.templateId === itemId))
        fail("That document is already on the list.");
      x.documents.push({ templateId: itemId, status: "Not sent", at: null, path: null });
    }
  });
}

/** A document HR uploads as a file (a signed letter, a certificate): it's filed as is. */
export function uploadOnboardingDocument(
  id: string,
  input: { name: string; fileName: string; bytes: number; url: string },
): Promise<void> {
  return mockRequest(() => {
    const { o, x } = extrasOf(id);
    if (o.status === "Completed") fail("This onboarding is completed.");
    if (!input.name.trim()) fail("Give the document a name.");
    if (!input.fileName) fail("Choose a file to upload.");
    if (input.bytes > 10 * 1024 * 1024) fail("Files can be up to 10 MB.");
    const docId = newId("onbdoc");
    const path = `/files/onboarding/${docId}/${encodeURIComponent(input.fileName)}`;
    registerMockFile(path, { kind: "custom", build: () => fetch(input.url).then((r) => r.blob()) });
    x.documents.push({
      templateId: `upload-${docId}`,
      name: input.name.trim(),
      status: "Uploaded",
      at: new Date().toISOString(),
      path,
    });
  }, 400);
}

/** Like tasks, forms and documents can only be removed before onboarding starts. */
export function removeOnboardingItem(
  id: string,
  kind: "form" | "document",
  itemId: string,
): Promise<void> {
  return mockRequest(() => {
    const { o, x } = extrasOf(id);
    if (o.status !== "Not started") fail("Items can only be removed before onboarding starts.");
    if (kind === "form") x.forms = x.forms.filter((f) => f.formId !== itemId);
    else x.documents = x.documents.filter((d) => d.templateId !== itemId);
  });
}

/** Starts onboarding and sends its forms, and its letters for signing. */
export async function startOnboardingAndSend(id: string, byId: string): Promise<void> {
  const { o, x } = extrasOf(id);
  await startOnboarding(id);
  const now = new Date().toISOString();
  x.forms = x.forms.map((f) => (f.status === "Not sent" ? { ...f, status: "Sent", at: now } : f));
  for (const d of x.documents.filter((y) => y.status === "Not sent")) {
    await sendOnboardingDocument(id, d.templateId, byId, o.employeeId);
  }
}

/** Generates the letter from its template, files it and sends it for signing. */
export async function sendOnboardingDocument(
  id: string,
  templateId: string,
  byId: string,
  employeeId?: string,
): Promise<void> {
  const { o, x } = extrasOf(id);
  const [g] = await generateDocuments(templateId, [employeeId ?? o.employeeId], byId);
  const d = x.documents.find((y) => y.templateId === templateId);
  if (d && g) Object.assign(d, { status: "Sent for signing", at: g.at, path: g.path });
}

/** Marks a sent document as signed (the new joiner signed it in ESS or on paper). */
export function markOnboardingDocumentSigned(id: string, templateId: string): Promise<void> {
  return mockRequest(() => {
    const { x } = extrasOf(id);
    const d = must(
      x.documents.find((y) => y.templateId === templateId),
      "Document",
    );
    if (d.status !== "Sent for signing") fail("Send the document first.");
    d.status = "Signed";
    d.at = new Date().toISOString();
  });
}

/** Talenta's Set reminder: nudges the new joiner and every PIC with open tasks. */
export function sendOnboardingReminder(id: string): Promise<{ people: number; tasks: number }> {
  return mockRequest(() => {
    const { o, x } = extrasOf(id);
    if (o.status !== "In progress") fail("Reminders go out while onboarding is in progress.");
    const open = o.tasks.filter((t) => t.status !== "Done");
    const formsOpen = x.forms.filter((f) => f.status === "Sent").length;
    if (!open.length && !formsOpen) fail("Nothing is open, so there's nobody to remind.");
    x.reminderAt = new Date().toISOString();
    x.reminders += 1;
    const people = new Set(open.map((t) => t.assigneeId));
    if (formsOpen) people.add(o.employeeId);
    return { people: people.size, tasks: open.length };
  });
}

/**
 * A new joiner's answers to one onboarding form. Shown inside onboarding;
 * there is no separate forms page.
 */
export function getOnboardingFormAnswers(formId: string, employeeId: string) {
  return mockRequest(() => {
    const f = must(
      forms.find((x) => x.id === formId),
      "Form not found.",
    );
    const sub = submissions.find((x) => x.formId === formId && x.employeeId === employeeId);
    const text = (a: (typeof sub & object)["answers"][string] | undefined) =>
      a === undefined || a === ""
        ? "-"
        : Array.isArray(a)
          ? a.join(", ")
          : /^\d{4}-\d{2}-\d{2}$/.test(String(a))
            ? fmtDate(String(a))
            : String(a);
    return {
      name: f.name,
      submittedAt: sub?.submittedAt ?? null,
      answers: f.questions.map((q) => ({
        id: q.id,
        question: q.text,
        answer: sub ? text(sub.answers[q.id]) : "-",
      })),
    };
  });
}

/**
 * Carries a Recruitment hire into Employee 360 onboarding, so nothing is asked
 * twice: the employee data form they filled in shows as submitted (with its
 * answers), and the signed offer letter and the KTP, KK and NPWP they uploaded
 * are filed as documents, on the onboarding and in the profile's Files.
 * The employment agreement isn't sent again: the signed offer letter is it.
 */
export function linkRecruitmentHire(
  employeeId: string,
  input: {
    candidateId: string;
    recruitmentId: string;
    formSubmittedAt: string | null;
    answers: Record<string, string>;
    documents: {
      name: string;
      fileName: string;
      url: string;
      at: string;
      category: EmployeeDocument["category"];
    }[];
  },
) {
  const o = onboardings.find((x) => x.employeeId === employeeId);
  if (!o) return;
  const e = must(employeeById(employeeId), "Employee");
  const ans = input.answers;
  o.tasks = hireTasks(e, o.tasks, {
    source: "recruitment",
    documents: input.documents,
    formSubmittedAt: input.formSubmittedAt,
    // The account and its invitation go out with the profile.
    invitedAt: new Date().toISOString(),
    married: ans.maritalStatus === "Married",
    children: Number(ans.children || 0),
    bpjsKetenagakerjaan: ans.bpjsKetenagakerjaan ?? "",
    bpjsKesehatan: ans.bpjsKesehatan ?? "",
  });
  const base = onboardingExtras.get(o.id) ?? blankExtras(o);
  const now = new Date().toISOString();
  if (input.formSubmittedAt) {
    submissions.push({
      id: `sub-${o.id}-${RECRUITMENT_FORM_ID}`,
      formId: RECRUITMENT_FORM_ID,
      employeeId,
      submittedAt: input.formSubmittedAt,
      status: "Approved",
      answers: { ...input.answers },
    });
  }
  onboardingExtras.set(o.id, {
    ...base,
    fromRecruitment: {
      candidateId: input.candidateId,
      recruitmentId: input.recruitmentId,
      hiredAt: now,
    },
    // Only the form they filled in during Recruitment: nothing else is asked of them.
    forms: input.formSubmittedAt
      ? [{ formId: RECRUITMENT_FORM_ID, status: "Submitted" as const, at: input.formSubmittedAt }]
      : [],
    documents: input.documents.map((d, i) => ({
      templateId: `recruit-${i}`,
      name: d.name,
      status: "Uploaded" as const,
      at: d.at,
      path: d.url,
    })),
  });
  input.documents.forEach((d, i) => {
    uploadedDocuments.push({
      id: newId("doc"),
      employeeId,
      category: d.category,
      name: d.name,
      fileName: d.fileName,
      uploadedAt: d.at,
      uploadedById: employeeId,
      size: `${180 + ((i * 53) % 170)} KB`,
      path: d.url,
      generated: false,
    });
  });
  syncOnboardingAudience();
}
