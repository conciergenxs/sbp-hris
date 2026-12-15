/**
 * What Talenta's onboarding carries beside the to-do list: forms the new
 * joiner fills in the app, documents generated and sent for signing, the
 * task template it was set up with, and reminders.
 */
import { employeeById, people } from "@/mocks/data/employees";
import { forms, docTemplates, submissions, type Form } from "@/mocks/productivity";
import { onboardings, rankOf, type Onboarding } from "@/mocks/employees/store";
import { createRng } from "@/mocks/rng";
import { day, parseYmd } from "@/mocks/dates";
import { ONBOARDING_QUESTIONS } from "@/mocks/recruitment/catalog";

export type OnbFormStatus = "Not sent" | "Sent" | "Submitted";
export type OnbDocStatus = "Not sent" | "Sent for signing" | "Signed" | "Uploaded";

export interface OnbForm {
  formId: string;
  status: OnbFormStatus;
  at: string | null;
}

export interface OnbDoc {
  templateId: string;
  /** Set for a file HR uploaded (no template behind it). */
  name?: string;
  status: OnbDocStatus;
  at: string | null;
  path: string | null;
}

export interface OnbExtras {
  templateKey: OnboardingTemplateKey;
  forms: OnbForm[];
  documents: OnbDoc[];
  reminderAt: string | null;
  reminders: number;
  /** Set for someone hired through Recruitment: where the hire came from. */
  fromRecruitment?: { candidateId: string; recruitmentId: string; hiredAt: string };
}

export type OnboardingTemplateKey = "factory" | "office";

export const ONBOARDING_TEMPLATES: {
  key: OnboardingTemplateKey;
  name: string;
  description: string;
}[] = [
  {
    key: "factory",
    name: "Factory and warehouse staff",
    description: "Uniform and PPE, K3 safety induction, face enrolment, BPJS",
  },
  {
    key: "office",
    name: "Office staff",
    description: "Laptop and access card, company orientation, ESS, BPJS",
  },
];

export const ONB_FORM_IDS = ["frm-onb-data", "frm-onb-feedback"];
/** The employee data form a new hire fills in during Recruitment, before the profile exists. */
export const RECRUITMENT_FORM_ID = "frm-recruit-data";
export const ONB_DOC_IDS = ["dt-pkwt", "dt-pp"];

export const onboardingExtras = new Map<string, OnbExtras>();

export const defaultTemplate = (employeeId: string): OnboardingTemplateKey => {
  const e = employeeById(employeeId);
  return e && rankOf(e) <= 7 ? "office" : "factory";
};

const hc = people.hcManager();
const isoDaysAgo = (n: number, h = 10) =>
  new Date(parseYmd(day(-n)).getTime() + h * 3_600_000).toISOString();

forms.push(
  {
    id: "frm-onb-data",
    name: "New joiner data form",
    description: "Personal details, bank account, BPJS and uniform sizes, filled before day one.",
    status: "Open",
    branchIds: [],
    employeeIds: [],
    audienceLabel: "New joiners",
    needsApproval: true,
    deadline: null,
    createdById: hc.id,
    createdAt: isoDaysAgo(210),
    questions: [
      { id: "q1", text: "Bank account number for salary", type: "text", required: true },
      { id: "q2", text: "BPJS Kesehatan number, if you have one", type: "text", required: false },
      {
        id: "q3",
        text: "Shirt size",
        type: "option",
        options: ["S", "M", "L", "XL", "XXL"],
        required: true,
      },
      { id: "q4", text: "Shoe size", type: "number", required: true },
      { id: "q5", text: "Emergency contact name and phone", type: "text", required: true },
    ],
  },
  {
    id: "frm-onb-feedback",
    name: "First-month feedback",
    description: "New joiners rate their first weeks so HR can fix what slowed them down.",
    status: "Open",
    branchIds: [],
    employeeIds: [],
    audienceLabel: "New joiners",
    needsApproval: false,
    deadline: null,
    createdById: hc.id,
    createdAt: isoDaysAgo(180),
    questions: [
      { id: "q1", text: "Was your first day well organised?", type: "scale", required: true },
      {
        id: "q2",
        text: "Did you get your uniform, ID card and tools on time?",
        type: "option",
        options: ["Yes", "Partly", "No"],
        required: true,
      },
      {
        id: "q3",
        text: "What would have helped you settle in?",
        type: "long",
        required: false,
      },
    ],
  },
);

// The same questions as the form on the careers site, so Employee 360 can show the answers.
forms.push({
  id: RECRUITMENT_FORM_ID,
  name: "Employee data form",
  description:
    "Filled in by the new hire during Recruitment, after the signed offer letter is in. It sets up the employee profile.",
  status: "Closed",
  branchIds: [],
  employeeIds: [],
  audienceLabel: "New hires from Recruitment",
  needsApproval: false,
  deadline: null,
  createdById: hc.id,
  createdAt: isoDaysAgo(240),
  questions: ONBOARDING_QUESTIONS.map((x) => ({
    id: x.key,
    text: x.label,
    type: x.type === "select" ? "option" : x.type,
    options: x.options,
    required: x.required,
  })),
});

docTemplates.push(
  {
    id: "dt-pkwt",
    name: "Employment agreement",
    description: "Perjanjian kerja (PKWT or PKWTT) signed by the new joiner on or before day one.",
    category: "Employee",
    numberFormat: "[increment]/PK/HC-SBP/[month_roman]/[year]",
    reset: "year",
    nextNumber: 87,
    fileCategory: "Other",
    updatedAt: isoDaysAgo(95),
    generated: 86,
    body: `PERJANJIAN KERJA
No. [document_number]

This agreement is made between [company_name], represented by [hr_manager], and:

Name: [employee_name]
NIK: [nik]
Position: [job_position], [department]
Site: [branch]

The employee is hired as [employment_status] staff from [join_date] with a basic salary of [basic_salary] a month. Working hours, leave and other terms follow the Company Regulations (Peraturan Perusahaan) and Law No. 13/2003 as amended.

Jakarta, [today_date]
[hr_manager]                [employee_name]`,
  },
  {
    id: "dt-pp",
    name: "Company regulations acknowledgement",
    description: "The new joiner confirms they received and read the Peraturan Perusahaan.",
    category: "Employee",
    numberFormat: "[increment]/PP/HC-SBP/[month_roman]/[year]",
    reset: "year",
    nextNumber: 85,
    fileCategory: "Other",
    updatedAt: isoDaysAgo(120),
    generated: 84,
    body: `ACKNOWLEDGEMENT OF COMPANY REGULATIONS
No. [document_number]

I, [employee_name] ([employee_id]), [job_position] at [branch], confirm that I have received, read and understood the Company Regulations (Peraturan Perusahaan) of [company_name], including working hours, attendance, leave, the code of conduct and disciplinary steps (SP1 to SP3).

Jakarta, [today_date]
[employee_name]`,
  },
);

const onbForm = (id: string) => forms.find((f) => f.id === id) as Form;

/** Keeps the onboarding forms addressed to everyone with an onboarding plan. */
export function syncOnboardingAudience() {
  const ids = onboardings.map((o) => o.employeeId);
  for (const id of ONB_FORM_IDS) onbForm(id).employeeIds = ids;
}

export function blankExtras(o: Pick<Onboarding, "employeeId">): OnbExtras {
  return {
    templateKey: defaultTemplate(o.employeeId),
    forms: ONB_FORM_IDS.map((formId) => ({ formId, status: "Not sent", at: null })),
    documents: ONB_DOC_IDS.map((templateId) => ({
      templateId,
      status: "Not sent",
      at: null,
      path: null,
    })),
    reminderAt: null,
    reminders: 0,
  };
}

function seed() {
  const r = createRng(20261210);
  for (const o of onboardings) {
    const x = blankExtras(o);
    const e = employeeById(o.employeeId);
    if (!e || o.status === "Not started") {
      onboardingExtras.set(o.id, x);
      continue;
    }
    const started = o.startedAt ?? o.createdAt;
    const age = Math.max(0, Math.round((Date.now() - new Date(started).getTime()) / 86_400_000));
    const done = o.status === "Completed";
    // Forms and letters go out when onboarding starts.
    x.forms[0] = {
      formId: "frm-onb-data",
      status: done || age > 3 ? "Submitted" : "Sent",
      at: started,
    };
    x.forms[1] = {
      formId: "frm-onb-feedback",
      status: done ? "Submitted" : age > 26 ? "Sent" : "Not sent",
      at: done || age > 26 ? started : null,
    };
    x.documents = x.documents.map((d, i) => ({
      ...d,
      // The agreement is signed on day one; the regulations a few days later.
      status: done || age > (i === 0 ? 1 : 5) ? "Signed" : "Sent for signing",
      at: started,
      path: `/docs/onboarding-doc/${o.id}-${d.templateId}`,
    }));
    if (!done && r.chance(0.5)) {
      x.reminderAt = new Date(Date.now() - r.int(4, 70) * 3_600_000).toISOString();
      x.reminders = r.int(1, 2);
    }
    onboardingExtras.set(o.id, x);
    for (const f of x.forms.filter((f) => f.status === "Submitted")) {
      submissions.push({
        id: `sub-${o.id}-${f.formId}`,
        formId: f.formId,
        employeeId: e.id,
        submittedAt: new Date(new Date(started).getTime() + r.int(4, 40) * 3_600_000).toISOString(),
        status: f.formId === "frm-onb-data" ? "Approved" : "Submitted",
        answers:
          f.formId === "frm-onb-data"
            ? {
                q1: e.bank.accountNumber,
                q2: e.bpjsKesehatan || "",
                q3: r.pick(["S", "M", "L", "XL"]),
                q4: r.int(37, 44),
                q5: `${e.emergencyContact.name}, ${e.emergencyContact.phone}`,
              }
            : {
                q1: r.pick([4, 5, 5, 4, 3]),
                q2: r.pick(["Yes", "Yes", "Partly"]),
                q3: r.pick([
                  "A map of the factory and where to collect PPE on day one.",
                  "Meeting my line leader before the first shift.",
                  "Getting the ESS app set up on the first day, not the second.",
                  "",
                ]),
              },
      });
    }
  }
  syncOnboardingAudience();
}
seed();
