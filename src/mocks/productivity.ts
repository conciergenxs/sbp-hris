/**
 * Productivity (Talenta's Productivity menu): forms and surveys, and
 * document templates. Seeded relative to today so every screen opens full:
 * surveys mid-run, a closed one with results, a draft.
 */
import { day, parseYmd } from "@/mocks/dates";
import { createRng } from "@/mocks/rng";
import { employees, people, type Employee } from "@/mocks/data/employees";

// ── Forms and surveys ──────────────────────────────────────────────────────

export type QuestionType = "text" | "long" | "option" | "checkboxes" | "scale" | "date" | "number";

export interface FormQuestion {
  id: string;
  text: string;
  type: QuestionType;
  options?: string[];
  required: boolean;
}

export type FormStatus = "Draft" | "Open" | "Closed";

export interface Form {
  id: string;
  name: string;
  description: string;
  status: FormStatus;
  /** Site ids; empty = everyone. */
  branchIds: string[];
  /** Specific people instead of sites (exit interviews). */
  employeeIds?: string[];
  /** Who those people are, for lists ("New joiners"); defaults to leavers. */
  audienceLabel?: string;
  needsApproval: boolean;
  deadline: string | null;
  createdById: string;
  createdAt: string;
  questions: FormQuestion[];
}

export type Answer = string | number | string[];

export interface Submission {
  id: string;
  formId: string;
  employeeId: string;
  submittedAt: string;
  status: "Submitted" | "Approved" | "Rejected";
  answers: Record<string, Answer>;
}

const q = (
  id: string,
  text: string,
  type: QuestionType,
  options?: string[],
  required = true,
): FormQuestion => ({ id, text, type, options, required });

export const FORM_TEMPLATES: {
  key: string;
  name: string;
  description: string;
  questions: FormQuestion[];
}[] = [
  {
    key: "satisfaction",
    name: "Employee satisfaction survey",
    description: "How people feel about their work, team and the company.",
    questions: [
      q("q1", "How satisfied are you with your job overall?", "scale"),
      q("q2", "My manager gives me useful feedback.", "scale"),
      q("q3", "I have the tools I need to do my job.", "scale"),
      q("q4", "Would you recommend SBP Group as a place to work?", "option", [
        "Yes",
        "Maybe",
        "No",
      ]),
      q("q5", "What is one thing we should change?", "long", undefined, false),
    ],
  },
  {
    key: "exit",
    name: "Exit interview",
    description: "Why people leave, asked before their last day.",
    questions: [
      q("q1", "Main reason for leaving", "option", [
        "Better pay elsewhere",
        "Career growth",
        "Relocation",
        "Work schedule",
        "Personal or family",
        "Other",
      ]),
      q("q2", "How would you rate your time at SBP Group?", "scale"),
      q("q3", "Would you come back in the future?", "option", ["Yes", "Maybe", "No"]),
      q("q4", "Anything else you'd like to tell HR?", "long", undefined, false),
    ],
  },
  {
    key: "rsvp",
    name: "Event RSVP",
    description: "Who's coming, and what they need.",
    questions: [
      q("q1", "Will you attend?", "option", ["Yes", "No"]),
      q("q2", "Meal preference", "option", ["Regular", "Vegetarian", "No beef"]),
      q("q3", "Bringing a plus one?", "option", ["Yes", "No"]),
    ],
  },
  {
    key: "training",
    name: "Training needs",
    description: "What people want to learn next year.",
    questions: [
      q("q1", "Which topics interest you?", "checkboxes", [
        "Excel and reporting",
        "Leadership",
        "Product knowledge",
        "K3 and safety",
        "English",
      ]),
      q("q2", "Preferred format", "option", ["Classroom", "Online", "On the job"]),
      q("q3", "Anything specific?", "long", undefined, false),
    ],
  },
  {
    key: "pulse",
    name: "Pulse poll",
    description: "One quick question to check the mood.",
    questions: [q("q1", "How was your week?", "scale")],
  },
  {
    key: "onboarding",
    name: "Onboarding feedback",
    description: "New joiners rate their first month.",
    questions: [
      q("q1", "Was your first day well organised?", "scale"),
      q("q2", "Did you get your equipment on time?", "option", ["Yes", "Partly", "No"]),
      q("q3", "What would have helped you settle in?", "long", undefined, false),
    ],
  },
];

const tpl = (key: string) =>
  FORM_TEMPLATES.find((t) => t.key === key)!.questions.map((x) => ({ ...x }));

const HO = "br-asemka";
const hc = people.hcManager();

export const forms: Form[] = [
  {
    id: "frm-ess",
    name: "Employee satisfaction survey 2026",
    description: "Ten minutes, anonymous to your manager. Results shape next year's plans.",
    status: "Open",
    branchIds: [],
    needsApproval: false,
    deadline: day(8),
    createdById: hc.id,
    createdAt: new Date(parseYmd(day(-9)).getTime() + 9 * 3_600_000).toISOString(),
    questions: tpl("satisfaction"),
  },
  {
    id: "frm-rsvp",
    name: "Year-end gathering RSVP",
    description: "Friday 19 December, 17:00, Head Office rooftop.",
    status: "Open",
    branchIds: [HO],
    needsApproval: false,
    deadline: day(5),
    createdById: hc.id,
    createdAt: new Date(parseYmd(day(-4)).getTime() + 10 * 3_600_000).toISOString(),
    questions: tpl("rsvp"),
  },
  {
    id: "frm-exit",
    name: "Exit interview",
    description: "Sent to everyone on their last two weeks.",
    status: "Open",
    branchIds: [],
    employeeIds: [],
    needsApproval: true,
    deadline: null,
    createdById: hc.id,
    createdAt: new Date(parseYmd(day(-120)).getTime()).toISOString(),
    questions: tpl("exit"),
  },
  {
    id: "frm-training",
    name: "Training needs 2027",
    description: "Pick the topics you want; HR plans the 2027 calendar from this.",
    status: "Closed",
    branchIds: [],
    needsApproval: false,
    deadline: day(-12),
    createdById: hc.id,
    createdAt: new Date(parseYmd(day(-40)).getTime()).toISOString(),
    questions: tpl("training"),
  },
  {
    id: "frm-uniform",
    name: "Uniform size update",
    description: "New factory uniforms arrive in January.",
    status: "Draft",
    branchIds: ["br-cikupa", "br-cikarang"],
    needsApproval: false,
    deadline: null,
    createdById: hc.id,
    createdAt: new Date(Date.now() - 2 * 86_400_000).toISOString(),
    questions: [
      q("q1", "Shirt size", "option", ["S", "M", "L", "XL", "XXL"]),
      q("q2", "Trouser waist (cm)", "number"),
    ],
  },
];

export const submissions: Submission[] = [];
let subSeq = 1;

const LONG_ANSWERS = [
  "More training for new supervisors, especially on handling overtime requests.",
  "A shuttle from Kosambi to Gudang Dadap would save a lot of us an hour a day.",
  "Plan overtime earlier before peak season so we can arrange childcare.",
  "Reimbursements take two weeks to be approved. Faster would help.",
  "The canteen menu at Pabrik BTP could change more often.",
  "Keep the monthly town halls, they help us know what is going on.",
  "Better ventilation in the plating area during the afternoon shift.",
  "Clear career paths for operators who want to become line leaders.",
  "Payslips in the app are great. Please add the THR breakdown too.",
  "More lockers near the production floor.",
  "Rotate weekend shifts more fairly between lines.",
  "Faster laptop replacement for the design team.",
  "Team outings once a quarter would be nice.",
  "Clearer targets for the e-commerce team before each campaign.",
];

function answerFor(qq: FormQuestion, r: ReturnType<typeof createRng>, mood: number): Answer | null {
  if (!qq.required && !r.chance(0.35)) return null;
  switch (qq.type) {
    case "scale":
      return Math.max(1, Math.min(5, Math.round(mood + r.int(-1, 1))));
    case "option": {
      const opts = qq.options ?? ["Yes"];
      // Yes / Maybe / No style answers follow the person's mood.
      if (opts[0] === "Yes" && opts.length === 3) {
        const want = mood >= 4 ? 0 : mood === 3 ? 1 : 2;
        return r.chance(0.8) ? opts[want]! : r.pick(opts);
      }
      return r.pick(opts);
    }
    case "checkboxes":
      return r.shuffle([...(qq.options ?? [])]).slice(0, r.int(1, 3));
    case "number":
      return r.int(70, 100);
    case "long":
      return r.pick(LONG_ANSWERS);
    default:
      return "";
  }
}

function seedSubmissions(form: Form, pool: Employee[], count: number, from: number, to: number) {
  const r = createRng(form.id.length * 7919 + count);
  for (const e of r.shuffle([...pool]).slice(0, count)) {
    const mood = r.weighted([
      [5, 22],
      [4, 40],
      [3, 26],
      [2, 9],
      [1, 3],
    ] as const);
    const answers: Record<string, Answer> = {};
    for (const qq of form.questions) {
      const a = answerFor(qq, r, mood);
      if (a !== null) answers[qq.id] = a;
    }
    // Never in the future: today's answers stop an hour before now.
    const at = new Date(
      Math.min(
        parseYmd(day(r.int(from, to))).getTime() + r.int(7, 20) * 3_600_000 + r.int(0, 59) * 60_000,
        Date.now() - r.int(60, 600) * 60_000,
      ),
    );
    submissions.push({
      id: `sub-${subSeq++}`,
      formId: form.id,
      employeeId: e.id,
      submittedAt: at.toISOString(),
      status: form.needsApproval ? (r.chance(0.7) ? "Approved" : "Submitted") : "Submitted",
      answers,
    });
  }
}

const everyone = employees.filter((e) => e.active);
seedSubmissions(forms[0]!, everyone, 214, -9, 0);
seedSubmissions(
  forms[1]!,
  everyone.filter((e) => e.branchId === HO),
  41,
  -4,
  0,
);
seedSubmissions(
  forms[2]!,
  employees.filter((e) => !e.active || e.resignDate),
  9,
  -60,
  -1,
);
seedSubmissions(forms[3]!, everyone, 168, -40, -12);

// ── Document templates ─────────────────────────────────────────────────────

export type TemplateCategory = "Employee" | "Overtime request" | "Employee transfer";

export interface DocTemplate {
  id: string;
  name: string;
  description: string;
  category: TemplateCategory;
  /** e.g. "[increment]/SKK/HC-SBP/[month_roman]/[year]" */
  numberFormat: string;
  reset: "never" | "month" | "year";
  nextNumber: number;
  body: string;
  /** Generated letters are filed in the employee's documents under this category. */
  fileCategory: "Certificate" | "Decree (SK)" | "Other";
  updatedAt: string;
  generated: number;
}

export interface GeneratedDoc {
  id: string;
  templateId: string;
  employeeId: string;
  number: string;
  at: string;
  byId: string;
  path: string;
}

export const SHORTCODES: { group: string; codes: { code: string; label: string }[] }[] = [
  {
    group: "Employee",
    codes: [
      { code: "employee_name", label: "Full name" },
      { code: "employee_id", label: "Employee ID" },
      { code: "nik", label: "NIK" },
      { code: "job_position", label: "Job position" },
      { code: "job_level", label: "Job level" },
      { code: "department", label: "Department" },
      { code: "branch", label: "Site" },
      { code: "join_date", label: "Join date" },
      { code: "employment_status", label: "Employment status" },
      { code: "basic_salary", label: "Basic salary" },
    ],
  },
  {
    group: "Company",
    codes: [
      { code: "company_name", label: "Company name" },
      { code: "company_address", label: "Company address" },
      { code: "hr_manager", label: "HR manager" },
    ],
  },
  {
    group: "Document",
    codes: [
      { code: "document_number", label: "Document number" },
      { code: "today_date", label: "Today's date" },
    ],
  },
  {
    group: "Overtime request",
    codes: [
      { code: "overtime_date", label: "Overtime date" },
      { code: "overtime_hours", label: "Overtime hours" },
    ],
  },
  {
    group: "Employee transfer",
    codes: [
      { code: "new_position", label: "New position" },
      { code: "new_branch", label: "New site" },
      { code: "effective_date", label: "Effective date" },
    ],
  },
];

export const docTemplates: DocTemplate[] = [
  {
    id: "dt-skk",
    name: "Certificate of employment",
    description: "Surat keterangan kerja, for banks, visas and rental applications.",
    category: "Employee",
    numberFormat: "[increment]/SKK/HC-SBP/[month_roman]/[year]",
    reset: "year",
    nextNumber: 142,
    fileCategory: "Certificate",
    updatedAt: new Date(parseYmd(day(-34)).getTime()).toISOString(),
    generated: 141,
    body: `SURAT KETERANGAN KERJA
No. [document_number]

The undersigned, [hr_manager], Human Capital Manager of [company_name], states that:

Name: [employee_name]
Employee ID: [employee_id]
Position: [job_position], [department]
Work location: [branch]

has worked at [company_name] since [join_date] and is still employed as a [employment_status] employee.

This letter is issued for whatever lawful purpose it is needed.

Jakarta, [today_date]
[hr_manager]
Human Capital Manager`,
  },
  {
    id: "dt-st",
    name: "Assignment letter",
    description: "Surat tugas for business trips and work at another site.",
    category: "Employee",
    numberFormat: "[increment]/ST/HC-SBP/[month_roman]/[year]",
    reset: "month",
    nextNumber: 18,
    fileCategory: "Other",
    updatedAt: new Date(parseYmd(day(-60)).getTime()).toISOString(),
    generated: 233,
    body: `SURAT TUGAS
No. [document_number]

[company_name] assigns:

Name: [employee_name]
Position: [job_position]
Site: [branch]

to carry out the duties described by their manager. Travel and accommodation follow the company's travel policy.

Jakarta, [today_date]
[hr_manager]`,
  },
  {
    id: "dt-spl",
    name: "Overtime instruction",
    description: "Surat perintah lembur, signed before planned overtime.",
    category: "Overtime request",
    numberFormat: "[increment]/SPL/[month_roman]/[year]",
    reset: "month",
    nextNumber: 64,
    fileCategory: "Other",
    updatedAt: new Date(parseYmd(day(-15)).getTime()).toISOString(),
    generated: 512,
    body: `SURAT PERINTAH LEMBUR
No. [document_number]

[employee_name] ([employee_id]), [job_position], is instructed to work overtime on [overtime_date] for [overtime_hours] hours.

Overtime is paid under PP 35/2021.

[hr_manager]`,
  },
  {
    id: "dt-mutasi",
    name: "Transfer decree",
    description: "SK mutasi or promosi, issued when a transfer takes effect.",
    category: "Employee transfer",
    numberFormat: "[increment]/SK-MUT/HC-SBP/[year]",
    reset: "year",
    nextNumber: 37,
    fileCategory: "Decree (SK)",
    updatedAt: new Date(parseYmd(day(-90)).getTime()).toISOString(),
    generated: 36,
    body: `SURAT KEPUTUSAN
No. [document_number]

[company_name] decides that [employee_name] ([employee_id]) moves from [job_position], [branch] to [new_position], [new_branch], effective [effective_date].

Other terms of employment stay the same.

[hr_manager]`,
  },
  {
    id: "dt-income",
    name: "Income statement",
    description: "Surat keterangan penghasilan, for loan and KPR applications.",
    category: "Employee",
    numberFormat: "[increment]/SKP/HC-SBP/[month_roman]/[year]",
    reset: "year",
    nextNumber: 58,
    fileCategory: "Certificate",
    updatedAt: new Date(parseYmd(day(-21)).getTime()).toISOString(),
    generated: 57,
    body: `SURAT KETERANGAN PENGHASILAN
No. [document_number]

[company_name] states that [employee_name] ([employee_id]), [job_position], receives a monthly basic salary of [basic_salary].

Jakarta, [today_date]
[hr_manager]`,
  },
  {
    id: "dt-paklaring",
    name: "Experience letter (paklaring)",
    description: "Given on the last day, confirming the time worked.",
    category: "Employee",
    numberFormat: "[increment]/PKL/HC-SBP/[year]",
    reset: "year",
    nextNumber: 23,
    fileCategory: "Certificate",
    updatedAt: new Date(parseYmd(day(-48)).getTime()).toISOString(),
    generated: 22,
    body: `SURAT KETERANGAN PENGALAMAN KERJA
No. [document_number]

[employee_name] worked at [company_name] as [job_position] from [join_date]. During this time they carried out their duties well.

We thank them and wish them success.

Jakarta, [today_date]
[hr_manager]`,
  },
];

export const generatedDocs: GeneratedDoc[] = [];
