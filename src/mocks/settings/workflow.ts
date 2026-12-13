/**
 * Approval chains per request type, connected systems (job boards,
 * attendance devices, bank, tax, ERP) and notification routing.
 */
import { createRng } from "@/mocks/rng";
import { at } from "@/mocks/dates";
import { employees, people } from "@/mocks/data/employees";

// ── Approval rules ─────────────────────────────────────────────────────────

export const REQUEST_TYPES = [
  "Time off",
  "Overtime",
  "Attendance correction",
  "Change shift",
  "Reimbursement",
  "Cash advance",
  "Loan",
  "Employee data change",
  "Transfer",
  "Resignation",
  "Payroll",
  "Manpower planning",
] as const;
export type RequestType = (typeof REQUEST_TYPES)[number];

export type ApproverKind =
  "direct-manager" | "next-level-manager" | "department-head" | "hr" | "finance" | "specific";

export const APPROVER_KINDS: { key: ApproverKind; label: string; description: string }[] = [
  { key: "direct-manager", label: "Direct manager", description: "The requester's line manager" },
  { key: "next-level-manager", label: "Next-level manager", description: "The manager's manager" },
  {
    key: "department-head",
    label: "Department head",
    description: "Head of the requester's department",
  },
  {
    key: "hr",
    label: "HR of the site",
    description: "HR supervisor of the requester's site, or Human Capital at head office",
  },
  { key: "finance", label: "Finance", description: "Finance and Accounting Manager" },
  { key: "specific", label: "Specific person", description: "A named approver" },
];

export interface ApprovalStep {
  id: string;
  kind: ApproverKind;
  personId: string | null;
}

export type ConditionKind = "always" | "amount-above" | "hours-above" | "days-above";
export type AutoKind = "amount-up-to" | "hours-up-to" | "days-up-to" | "no-response";

export interface ApprovalRule {
  id: string;
  requestType: RequestType;
  name: string;
  entityIds: string[] | "all";
  condition: { kind: ConditionKind; value: number };
  steps: ApprovalStep[];
  autoApprove: { enabled: boolean; kind: AutoKind; value: number };
  escalateAfterDays: number;
  skipDuplicateApprover: boolean;
  allowDelegation: boolean;
  active: boolean;
  updatedAt: string;
  updatedById: string;
}

const rina = people.hcManager();
const dewi = people.payroll();
const ceo = people.ceo();
const finMgr = people.financeManager();

let stepSeq = 0;
export function step(kind: ApproverKind, personId: string | null = null): ApprovalStep {
  stepSeq += 1;
  return { id: `stp-${stepSeq}`, kind, personId };
}

const R = (
  id: string,
  requestType: RequestType,
  name: string,
  steps: ApprovalStep[],
  opts: Partial<Omit<ApprovalRule, "id" | "requestType" | "name" | "steps">> = {},
): ApprovalRule => ({
  id,
  requestType,
  name,
  entityIds: "all",
  condition: { kind: "always", value: 0 },
  steps,
  autoApprove: { enabled: false, kind: "no-response", value: 3 },
  escalateAfterDays: 2,
  skipDuplicateApprover: true,
  allowDelegation: true,
  active: true,
  updatedAt: at(-40, 10),
  updatedById: rina.id,
  ...opts,
});

export const approvalRules: ApprovalRule[] = [
  R("apr-timeoff", "Time off", "Time off, all companies", [step("direct-manager"), step("hr")], {
    autoApprove: { enabled: true, kind: "days-up-to", value: 0.5 },
    updatedAt: at(-30, 11),
  }),
  R("apr-ot", "Overtime", "Overtime up to 3 hours", [step("direct-manager")], {
    autoApprove: { enabled: false, kind: "hours-up-to", value: 1 },
    updatedAt: at(-4, 10),
  }),
  R("apr-ot-long", "Overtime", "Overtime above 3 hours", [step("direct-manager"), step("hr")], {
    condition: { kind: "hours-above", value: 3 },
    updatedAt: at(-4, 10),
  }),
  R(
    "apr-att",
    "Attendance correction",
    "Attendance correction",
    [step("direct-manager"), step("hr")],
    {
      escalateAfterDays: 1,
    },
  ),
  R("apr-shift", "Change shift", "Change shift, factory sites", [step("direct-manager")], {
    entityIds: ["ent-bka", "ent-bdn", "ent-btg"],
    autoApprove: { enabled: true, kind: "no-response", value: 2 },
  }),
  R(
    "apr-reimb",
    "Reimbursement",
    "Reimbursement up to Rp 2.000.000",
    [step("direct-manager"), step("specific", dewi.id)],
    {
      autoApprove: { enabled: true, kind: "amount-up-to", value: 250_000 },
    },
  ),
  R(
    "apr-reimb-high",
    "Reimbursement",
    "Reimbursement above Rp 2.000.000",
    [step("direct-manager"), step("department-head"), step("finance")],
    {
      condition: { kind: "amount-above", value: 2_000_000 },
    },
  ),
  R("apr-ca", "Cash advance", "Cash advance", [step("direct-manager"), step("finance")], {
    escalateAfterDays: 1,
  }),
  R(
    "apr-loan",
    "Loan",
    "Employee loan",
    [step("direct-manager"), step("hr"), step("specific", finMgr.id)],
    {
      allowDelegation: false,
      escalateAfterDays: 3,
    },
  ),
  R("apr-data", "Employee data change", "Personal data change", [step("hr")], {
    escalateAfterDays: 2,
  }),
  R(
    "apr-transfer",
    "Transfer",
    "Transfer, promotion and demotion",
    [step("direct-manager"), step("next-level-manager"), step("specific", rina.id)],
    {
      allowDelegation: false,
      escalateAfterDays: 3,
    },
  ),
  R("apr-resign", "Resignation", "Resignation", [step("direct-manager"), step("hr")], {
    escalateAfterDays: 2,
  }),
  R(
    "apr-payroll",
    "Payroll",
    "Payroll run sign-off",
    // Payroll supervisor checks, HC manager signs off, Finance releases the money.
    // Payroll runs read this chain when they're submitted for approval.
    [step("specific", dewi.id), step("specific", rina.id), step("specific", finMgr.id)],
    {
      allowDelegation: false,
      escalateAfterDays: 1,
      skipDuplicateApprover: false,
    },
  ),
  R(
    "apr-mpp",
    "Manpower planning",
    "Headcount request",
    [step("department-head"), step("specific", rina.id), step("specific", ceo.id)],
    {
      escalateAfterDays: 5,
    },
  ),
];

// ── Integrations ───────────────────────────────────────────────────────────

export type IntegrationStatus = "Connected" | "Not connected" | "Needs attention";

export interface Integration {
  id: string;
  name: string;
  vendor: string;
  category:
    | "Recruitment"
    | "Attendance"
    | "Payroll and banking"
    | "Tax"
    | "Accounting"
    | "Identity"
    | "Messaging";
  description: string;
  status: IntegrationStatus;
  connectedAt: string | null;
  connectedById: string | null;
  lastSyncAt: string | null;
  account: string;
  /** Short facts shown on the card. */
  details: { label: string; value: string }[];
  scopes: string[];
}

const kevin = employees.find((e) => e.positionId === "pos-it-mgr") ?? rina;
const nabila = people.recruiter();
const minsAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();

export const integrations: Integration[] = [
  {
    id: "int-jobstreet",
    name: "JobStreet by SEEK",
    vendor: "SEEK",
    category: "Recruitment",
    description:
      "Publish job openings to JobStreet and pull applicants into the candidate pipeline.",
    status: "Connected",
    connectedAt: at(-210, 10),
    connectedById: nabila.id,
    lastSyncAt: minsAgo(14),
    account: "SBP Group (hirer ID 418823)",
    details: [
      { label: "Live job ads", value: "7" },
      { label: "Applicants imported this month", value: "312" },
    ],
    scopes: ["Post and close job ads", "Read applications", "Read candidate CVs"],
  },
  {
    id: "int-linkedin",
    name: "LinkedIn Pages",
    vendor: "LinkedIn",
    category: "Recruitment",
    description:
      "Post job openings on the SBP Group page, read their stats and comments, and reply to comments.",
    status: "Connected",
    connectedAt: at(-120, 14),
    connectedById: nabila.id,
    lastSyncAt: minsAgo(9),
    account: "SBP Group company page",
    details: [
      { label: "Live job posts", value: "2" },
      { label: "Comments answered by AI this month", value: "38" },
    ],
    scopes: ["Post as the company page", "Read post stats", "Read and reply to comments"],
  },
  {
    id: "int-threads",
    name: "Threads",
    vendor: "Meta",
    category: "Recruitment",
    description: "Post job openings from the SBP Group Threads account and read their comments.",
    status: "Connected",
    connectedAt: at(-60, 11),
    connectedById: nabila.id,
    lastSyncAt: minsAgo(22),
    account: "@sbpgroup.id",
    details: [{ label: "Live job posts", value: "1" }],
    scopes: ["Publish posts", "Read replies"],
  },
  {
    id: "int-ecommurz",
    name: "Ecommurz",
    vendor: "Ecommurz",
    category: "Recruitment",
    description:
      "Search Ecommurz's e-commerce talent community for profiles that match an open role.",
    status: "Connected",
    connectedAt: at(-45, 15),
    connectedById: nabila.id,
    lastSyncAt: minsAgo(40),
    account: "SBP Group talent search",
    details: [{ label: "Profiles found this month", value: "26" }],
    scopes: ["Search talent profiles", "Read public profile links"],
  },
  {
    id: "int-devices",
    name: "Face recognition attendance devices",
    vendor: "Hikvision",
    category: "Attendance",
    description: "Pull clock-ins from face recognition terminals at every site, every 5 minutes.",
    status: "Needs attention",
    connectedAt: at(-400, 9),
    connectedById: kevin.id,
    lastSyncAt: minsAgo(3),
    account: "11 devices at 5 sites",
    details: [
      { label: "Online", value: "10 of 11" },
      { label: "Punches today", value: "-" },
    ],
    scopes: ["Read attendance logs", "Push enrolled employees"],
  },
  {
    id: "int-bca",
    name: "BCA bulk payroll",
    vendor: "Bank Central Asia",
    category: "Payroll and banking",
    description:
      "Generate KlikBCA Bisnis bulk transfer files and confirm payment status after payroll is locked.",
    status: "Connected",
    connectedAt: at(-500, 10),
    connectedById: dewi.id,
    lastSyncAt: at(-9, 10, 12),
    account: "Corporate ID SBPGROUP01, 4 debit accounts",
    details: [
      { label: "Last file", value: "Payroll previous month, 4 companies" },
      { label: "File format", value: "KlikBCA Bisnis CSV, signed" },
    ],
    scopes: ["Create bulk transfer files", "Read transfer status"],
  },
  {
    id: "int-erp",
    name: "ERP journal export",
    vendor: "Accurate Online",
    category: "Accounting",
    description:
      "Post payroll, BPJS and PPh 21 journals to the general ledger by cost center after each payroll lock.",
    status: "Connected",
    connectedAt: at(-330, 14),
    connectedById: dewi.id,
    lastSyncAt: at(-9, 16, 40),
    account: "Database SBP-GROUP-2026",
    details: [
      { label: "Journal mapping", value: "38 accounts, 16 cost centers" },
      { label: "Last export", value: "4 journals, balanced" },
    ],
    scopes: ["Create journal vouchers", "Read chart of accounts"],
  },
  {
    id: "int-ebupot",
    name: "e-Bupot PPh 21 (DJP)",
    vendor: "Direktorat Jenderal Pajak",
    category: "Tax",
    description:
      "Prepare monthly PPh 21 withholding slips and the annual 1721-A1 for upload to Coretax.",
    status: "Connected",
    connectedAt: at(-300, 10),
    connectedById: dewi.id,
    lastSyncAt: at(-12, 9),
    account: "4 NPWP badan registered",
    details: [
      { label: "Last period", value: "Previous month, 4 companies" },
      { label: "Format", value: "Coretax XML" },
    ],
    scopes: ["Generate withholding slips", "Validate NPWP and NIK"],
  },
  {
    id: "int-google",
    name: "Google Workspace",
    vendor: "Google",
    category: "Identity",
    description: "Single sign-on for admins and employees with @sbpgroup.co.id accounts.",
    status: "Connected",
    connectedAt: at(-450, 11),
    connectedById: kevin.id,
    lastSyncAt: minsAgo(41),
    account: "sbpgroup.co.id",
    details: [
      { label: "Users matched", value: "96 of 98 office staff" },
      { label: "Protocol", value: "OpenID Connect" },
    ],
    scopes: ["Sign in with Google", "Read user profile and email"],
  },
  {
    id: "int-whatsapp",
    name: "WhatsApp notifications",
    vendor: "WhatsApp Business Platform",
    category: "Messaging",
    description:
      "Send approval reminders, payslip notices and shift changes to employees without company email.",
    status: "Connected",
    connectedAt: at(-150, 15),
    connectedById: kevin.id,
    lastSyncAt: minsAgo(6),
    account: "+62 811 1990 2026 (SBP People)",
    details: [
      { label: "Messages this month", value: "4.218" },
      { label: "Delivery rate", value: "98,6%" },
    ],
    scopes: ["Send template messages", "Read delivery status"],
  },
  {
    id: "int-bpjs",
    name: "BPJS Ketenagakerjaan SIPP Online",
    vendor: "BPJS Ketenagakerjaan",
    category: "Payroll and banking",
    description: "Export monthly contribution files and new member registrations in SIPP format.",
    status: "Not connected",
    connectedAt: null,
    connectedById: null,
    lastSyncAt: null,
    account: "",
    details: [],
    scopes: ["Export contribution files", "Register new members"],
  },
];

export interface AttendanceDevice {
  id: string;
  name: string;
  branchId: string;
  model: string;
  serial: string;
  ip: string;
  status: "Online" | "Offline";
  lastSyncAt: string;
  enrolled: number;
  punchesToday: number;
  firmware: string;
}

const rng = createRng(48_201);
const DEVICE_PLAN: [string, string[]][] = [
  ["br-asemka", ["Lobby entrance", "Floor 3 entrance"]],
  ["br-kapuk", ["Main gate", "Loading dock"]],
  ["br-cikupa", ["Gate 1", "Production hall A", "Plating line"]],
  ["br-kalideres", ["Workshop entrance"]],
  ["br-cikarang", ["Main gate", "Sewing hall", "Canteen"]],
];

export const devices: AttendanceDevice[] = DEVICE_PLAN.flatMap(([branchId, names]) => {
  const headcount = employees.filter((e) => e.active && e.branchId === branchId).length;
  return names.map((name, i) => {
    const offline = branchId === "br-cikarang" && name === "Canteen";
    return {
      id: `dev-${branchId}-${i + 1}`,
      name,
      branchId,
      model: i === 0 ? "Hikvision DS-K1T671MF" : "Hikvision DS-K1T343EFWX",
      serial: `DS${rng.digits(9)}`,
      ip: `10.${10 + DEVICE_PLAN.findIndex(([b]) => b === branchId)}.1.${21 + i}`,
      status: offline ? "Offline" : "Online",
      lastSyncAt: offline
        ? new Date(Date.now() - 3 * 3_600_000 - 12 * 60_000).toISOString()
        : minsAgo(rng.int(0, 5)),
      enrolled: headcount,
      punchesToday: offline
        ? rng.int(10, 30)
        : Math.round((headcount / names.length) * (1.6 + rng.next() * 0.3)),
      firmware: offline ? "V3.2.30" : "V3.4.12",
    } satisfies AttendanceDevice;
  });
});

// ── Notifications ──────────────────────────────────────────────────────────

export type Recipient =
  "Employee" | "Direct manager" | "Approver" | "HR" | "Payroll" | "Super Admin";
export const RECIPIENTS: Recipient[] = [
  "Employee",
  "Direct manager",
  "Approver",
  "HR",
  "Payroll",
  "Super Admin",
];

export interface NotificationRule {
  id: string;
  group: "Requests and approvals" | "Employment" | "Payroll" | "Security";
  event: string;
  description: string;
  recipients: Recipient[];
  email: boolean;
  app: boolean;
  whatsapp: boolean;
  /** Security events can't be switched off entirely. */
  mandatory: boolean;
}

const N = (
  id: string,
  group: NotificationRule["group"],
  event: string,
  description: string,
  recipients: Recipient[],
  email: boolean,
  app: boolean,
  whatsapp: boolean,
  mandatory = false,
): NotificationRule => ({
  id,
  group,
  event,
  description,
  recipients,
  email,
  app,
  whatsapp,
  mandatory,
});

export const notificationRules: NotificationRule[] = [
  N(
    "ntf-req-new",
    "Requests and approvals",
    "Request needs approval",
    "Time off, overtime, attendance, reimbursement and other requests",
    ["Approver"],
    true,
    true,
    true,
  ),
  N(
    "ntf-req-reminder",
    "Requests and approvals",
    "Approval reminder",
    "Sent daily while a request waits longer than its escalation time",
    ["Approver"],
    false,
    true,
    true,
  ),
  N(
    "ntf-req-final",
    "Requests and approvals",
    "Request approved or rejected",
    "Final decision on a request",
    ["Employee"],
    true,
    true,
    false,
  ),
  N(
    "ntf-req-escalated",
    "Requests and approvals",
    "Request escalated",
    "A request passed its escalation time",
    ["Approver", "HR"],
    true,
    true,
    false,
  ),
  N(
    "ntf-clockin-review",
    "Requests and approvals",
    "Clock-in needs review",
    "A selfie fell below the site's face or background threshold",
    ["HR"],
    false,
    true,
    false,
  ),
  N(
    "ntf-clockin-rejected",
    "Requests and approvals",
    "Attendance rejected",
    "Asks the employee to submit an attendance correction",
    ["Employee", "Direct manager"],
    true,
    true,
    true,
  ),
  N(
    "ntf-contract",
    "Employment",
    "Contract ending",
    "Follows the reminder days of each employment status",
    ["Direct manager", "HR"],
    true,
    true,
    false,
  ),
  N(
    "ntf-probation",
    "Employment",
    "Probation ending",
    "Follows the reminder days of each employment status",
    ["Direct manager", "HR"],
    true,
    true,
    false,
  ),
  N(
    "ntf-birthday",
    "Employment",
    "Work anniversary and birthday",
    "Morning digest",
    ["Direct manager"],
    false,
    true,
    false,
  ),
  N(
    "ntf-new-joiner",
    "Employment",
    "New joiner starts",
    "Three days before the join date",
    ["Direct manager", "HR"],
    true,
    true,
    false,
  ),
  N(
    "ntf-shift",
    "Employment",
    "Shift changed by admin",
    "Roster changes for the coming week",
    ["Employee"],
    false,
    true,
    true,
  ),
  N(
    "ntf-payslip",
    "Payroll",
    "Payslip published",
    "When payroll is locked and payslips are released",
    ["Employee"],
    true,
    true,
    true,
  ),
  N(
    "ntf-payroll-review",
    "Payroll",
    "Payroll ready for review",
    "Draft payroll waiting for sign-off",
    ["Payroll", "Super Admin"],
    true,
    true,
    false,
  ),
  N(
    "ntf-payroll-locked",
    "Payroll",
    "Payroll locked",
    "Includes the bank file and journal export status",
    ["Payroll", "Super Admin"],
    true,
    true,
    false,
  ),
  N(
    "ntf-new-device",
    "Security",
    "Sign-in from a new device",
    "Sent to the account owner",
    ["Employee"],
    true,
    true,
    false,
    true,
  ),
  N(
    "ntf-lockout",
    "Security",
    "Account locked",
    "After repeated failed sign-ins",
    ["Employee", "Super Admin"],
    true,
    true,
    false,
    true,
  ),
  N(
    "ntf-role",
    "Security",
    "Role or permission changed",
    "Any change to a user's access",
    ["Super Admin"],
    true,
    true,
    false,
    true,
  ),
  N(
    "ntf-export",
    "Security",
    "Sensitive data exported",
    "Exports that include salary, NIK or bank fields",
    ["Super Admin"],
    true,
    false,
    false,
    true,
  ),
];
