/**
 * Productivity API: forms and surveys, and document templates that generate
 * letters into employee files.
 */
import { fail, mockRequest, must, newId } from "@/mocks/runtime";
import { createRng } from "@/mocks/rng";
import { registerMockFile } from "@/mocks/files";
import { day } from "@/mocks/dates";
// Onboarding's forms and letters come from here; there is no separate page for them.
import "@/mocks/employees/onboarding-extra";
import { employeeById, employees, people, type Employee } from "@/mocks/data/employees";
import {
  branchById,
  departmentById,
  entityById,
  levelById,
  positionById,
} from "@/mocks/data/company";
import { uploadedDocuments } from "@/mocks/employees/store";
import {
  docTemplates,
  forms,
  generatedDocs,
  submissions,
  type DocTemplate,
  type Form,
  type FormQuestion,
  type FormStatus,
  type Submission,
  type TemplateCategory,
} from "@/mocks/productivity";
import { fmtDate, idr } from "@/lib/format";
// Exit interview answers for leavers whose interview task is done.
import "@/lib/api/employees-offboarding";

export type { DocTemplate, Form, FormQuestion, FormStatus, Submission, TemplateCategory };
export { FORM_TEMPLATES, SHORTCODES } from "@/mocks/productivity";

// ── Forms and surveys ──────────────────────────────────────────────────────

/** Who a form goes to. */
export function respondentsOf(f: Form): Employee[] {
  if (f.employeeIds?.length) return employees.filter((e) => f.employeeIds!.includes(e.id));
  if (f.employeeIds) return employees.filter((e) => !e.active || e.resignDate).slice(0, 14);
  return employees.filter(
    (e) => e.active && (!f.branchIds.length || f.branchIds.includes(e.branchId)),
  );
}

export interface FormRow extends Form {
  respondents: number;
  responses: number;
  lastResponseAt: string | null;
}

export function listForms() {
  return mockRequest(() =>
    forms.map((f): FormRow => {
      const subs = submissions.filter((s) => s.formId === f.id);
      return {
        ...f,
        respondents: respondentsOf(f).length,
        responses: subs.length,
        lastResponseAt: subs.reduce<string | null>(
          (m, s) => (!m || s.submittedAt > m ? s.submittedAt : m),
          null,
        ),
      };
    }),
  );
}

export function getFormDetail(id: string) {
  return mockRequest(() => {
    const f = must(
      forms.find((x) => x.id === id),
      "Form",
    );
    return {
      form: { ...f },
      respondents: respondentsOf(f).length,
      submissions: submissions
        .filter((s) => s.formId === id)
        .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt)),
    };
  });
}

export interface FormInput {
  name: string;
  description: string;
  branchIds: string[];
  deadline: string | null;
  needsApproval: boolean;
  questions: FormQuestion[];
  publish: boolean;
  createdById: string;
}

function checkForm(input: FormInput) {
  if (!input.name.trim()) fail("Give the form a name.");
  if (!input.questions.length) fail("Add at least one question.");
  const blank = input.questions.findIndex((x) => !x.text.trim());
  if (blank >= 0) fail(`Question ${blank + 1} needs its text.`);
  const few = input.questions.findIndex(
    (x) =>
      (x.type === "option" || x.type === "checkboxes") &&
      (x.options ?? []).filter(Boolean).length < 2,
  );
  if (few >= 0) fail(`Question ${few + 1} needs at least two options.`);
}

/** Saves a draft's changes; publishing opens it. */
export function updateForm(id: string, input: FormInput) {
  return mockRequest(() => {
    checkForm(input);
    const f = must(
      forms.find((x) => x.id === id),
      "Form",
    );
    if (f.status !== "Draft") fail("Only drafts can be edited.");
    Object.assign(f, {
      name: input.name.trim(),
      description: input.description.trim(),
      branchIds: input.branchIds,
      deadline: input.deadline,
      needsApproval: input.needsApproval,
      questions: input.questions.map((q) => ({ ...q, options: q.options?.filter(Boolean) })),
      status: input.publish ? "Open" : "Draft",
    });
    return { ...f };
  }, 300);
}

export function createForm(input: FormInput) {
  return mockRequest(() => {
    checkForm(input);
    const f: Form = {
      id: newId("frm"),
      name: input.name.trim(),
      description: input.description.trim(),
      status: input.publish ? "Open" : "Draft",
      branchIds: input.branchIds,
      needsApproval: input.needsApproval,
      deadline: input.deadline,
      createdById: input.createdById,
      createdAt: new Date().toISOString(),
      questions: input.questions.map((q) => ({ ...q, options: q.options?.filter(Boolean) })),
    };
    forms.unshift(f);
    return f;
  }, 300);
}

export function setFormStatus(id: string, status: FormStatus) {
  return mockRequest(() => {
    const f = must(
      forms.find((x) => x.id === id),
      "Form",
    );
    f.status = status;
  });
}

export function decideSubmission(id: string, status: "Approved" | "Rejected") {
  return mockRequest(() => {
    const s = must(
      submissions.find((x) => x.id === id),
      "Submission",
    );
    s.status = status;
  });
}

// ── Document templates ─────────────────────────────────────────────────────

const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];

export function formatDocNumber(format: string, n: number, on = new Date()) {
  return format
    .replaceAll("[increment]", String(n).padStart(3, "0"))
    .replaceAll("[month_roman]", ROMAN[on.getMonth()]!)
    .replaceAll("[month_MM]", String(on.getMonth() + 1).padStart(2, "0"))
    .replaceAll("[year]", String(on.getFullYear()));
}

/** Shortcode values for one employee. */
export function shortcodeValues(e: Employee, docNumber: string): Record<string, string> {
  const ent = entityById(e.entityId);
  const br = branchById(e.branchId);
  return {
    employee_name: e.fullName,
    employee_id: e.employeeId,
    nik: e.nik,
    job_position: positionById(e.positionId)?.name ?? "",
    job_level: levelById(e.levelId)?.name ?? "",
    department: departmentById(e.departmentId)?.name ?? "",
    branch: br?.name ?? "",
    join_date: fmtDate(e.joinDate),
    employment_status: e.status.toLowerCase(),
    basic_salary: idr(e.basicSalary),
    company_name: ent?.legalName ?? "SBP Group",
    company_address: br?.address ?? "",
    hr_manager: people.hcManager().fullName,
    document_number: docNumber,
    today_date: fmtDate(day(0)),
    overtime_date: fmtDate(day(2)),
    overtime_hours: "3",
    new_position: positionById(e.positionId)?.name ?? "",
    new_branch: br?.name ?? "",
    effective_date: fmtDate(day(7)),
  };
}

export function renderTemplate(body: string, values: Record<string, string>) {
  return body.replace(/\[([a-z_]+)\]/g, (m, k: string) => values[k] ?? m);
}

function letterFile(t: DocTemplate, e: Employee, number: string, on?: Date) {
  const values = shortcodeValues(e, number);
  if (on) values.today_date = fmtDate(on.toISOString());
  const lines = renderTemplate(t.body, values).split("\n");
  return {
    kind: "pdf" as const,
    title: lines[0] ?? t.name,
    subtitle: entityById(e.entityId)?.legalName,
    sections: [{ lines: lines.slice(1).filter((l, i, a) => l || a[i - 1]) }],
  };
}

// Letters issued before this session, so each template opens with a history.
{
  const r = createRng(20261212);
  const pool = employees.filter((e) => e.active);
  for (const t of docTemplates) {
    for (let i = 0; i < 6; i++) {
      const e = r.pick(pool);
      const at = new Date(
        Date.now() - (i * 3 + r.int(1, 2)) * 86_400_000 - r.int(1, 8) * 3_600_000,
      );
      const number = formatDocNumber(t.numberFormat, t.nextNumber - 1 - i, at);
      const id = `gen-seed-${t.id}-${i}`;
      const path = `/docs/doc-template/${id}`;
      registerMockFile(path, () => letterFile(t, e, number, at));
      generatedDocs.push({
        id,
        templateId: t.id,
        employeeId: e.id,
        number,
        at: at.toISOString(),
        byId: people.hcManager().id,
        path,
      });
    }
  }
}

export function getDocTemplate(id: string) {
  return mockRequest(() => ({
    ...must(
      docTemplates.find((t) => t.id === id),
      "Template",
    ),
  }));
}

export function listDocTemplates() {
  return mockRequest(() => docTemplates.map((t) => ({ ...t })));
}

export function recentGenerated(templateId: string) {
  return mockRequest(() =>
    generatedDocs
      .filter((g) => g.templateId === templateId)
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, 6),
  );
}

export interface TemplateInput {
  id?: string;
  name: string;
  description: string;
  category: TemplateCategory;
  numberFormat: string;
  reset: DocTemplate["reset"];
  body: string;
  fileCategory: DocTemplate["fileCategory"];
}

export function saveDocTemplate(input: TemplateInput) {
  return mockRequest(() => {
    if (!input.name.trim()) fail("Give the template a name.");
    if (
      docTemplates.some(
        (t) => t.id !== input.id && t.name.toLowerCase() === input.name.trim().toLowerCase(),
      )
    )
      fail("Template names must be unique.");
    if (!input.body.trim()) fail("Write the letter.");
    const existing = input.id ? docTemplates.find((t) => t.id === input.id) : undefined;
    if (existing) {
      Object.assign(existing, {
        ...input,
        name: input.name.trim(),
        updatedAt: new Date().toISOString(),
      });
      return { ...existing };
    }
    const t: DocTemplate = {
      ...input,
      id: newId("dt"),
      name: input.name.trim(),
      nextNumber: 1,
      updatedAt: new Date().toISOString(),
      generated: 0,
    };
    docTemplates.unshift(t);
    return t;
  });
}

/** Generates one letter per employee and files each in the employee's documents. */
export function generateDocuments(templateId: string, employeeIds: string[], byId: string) {
  return mockRequest(() => {
    const t = must(
      docTemplates.find((x) => x.id === templateId),
      "Template",
    );
    if (!employeeIds.length) fail("Pick at least one employee.");
    const out = [];
    for (const id of employeeIds) {
      const e = must(employeeById(id), "Employee");
      const number = formatDocNumber(t.numberFormat, t.nextNumber++);
      const docId = newId("gen");
      const path = `/docs/doc-template/${docId}`;
      registerMockFile(path, letterFile(t, e, number));
      uploadedDocuments.push({
        id: docId,
        employeeId: e.id,
        category: t.fileCategory,
        name: t.name,
        fileName: `${t.name.replace(/[^A-Za-z]+/g, "-")}_${e.employeeId}.pdf`,
        uploadedAt: new Date().toISOString(),
        uploadedById: byId,
        size: "84 KB",
        path,
        generated: true,
      });
      const g = {
        id: docId,
        templateId,
        employeeId: e.id,
        number,
        at: new Date().toISOString(),
        byId,
        path,
      };
      generatedDocs.push(g);
      t.generated++;
      out.push(g);
    }
    return out;
  }, 500);
}
