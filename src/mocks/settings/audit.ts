/**
 * The audit trail: every admin action, with who did it, from where, and
 * what changed. Seeded with the last 30 days of activity across modules;
 * settings and company mutations made in the session append to it.
 */
import { createRng } from "@/mocks/rng";
import { at, monthKey, monthLabel } from "@/mocks/dates";
import { accounts } from "@/mocks/data/users";
import { employees, employeeById, people, type Employee } from "@/mocks/data/employees";
import { entities, entityById, levelById, positionById } from "@/mocks/data/company";

export type AuditModule =
  | "Authentication"
  | "Employees"
  | "Time"
  | "Payroll"
  | "Finance"
  | "Recruitment"
  | "Performance"
  | "Settings"
  | "Security";

export const AUDIT_MODULES: AuditModule[] = [
  "Authentication",
  "Employees",
  "Time",
  "Payroll",
  "Finance",
  "Recruitment",
  "Performance",
  "Settings",
  "Security",
];

export type AuditSeverity = "Info" | "Notice" | "Critical";
export type AuditResult = "Success" | "Failed" | "Blocked";

export interface AuditChange {
  field: string;
  before: string;
  after: string;
}

export interface AuditEntry {
  id: string;
  at: string;
  actorId: string;
  ip: string;
  device: string;
  location: string;
  module: AuditModule;
  action: string;
  target: string;
  summary: string;
  changes: AuditChange[];
  severity: AuditSeverity;
  result: AuditResult;
}

const rng = createRng(90_417);

/** Network origin of each admin, so the same person keeps a believable IP. */
const ORIGINS: Record<string, { ip: string; device: string; location: string }[]> = {};

const OFFICE = [
  { ip: "103.28.52.14", location: "Jakarta Barat, ID (Head Office Asemka)" },
  { ip: "103.28.52.31", location: "Jakarta Barat, ID (Head Office Asemka)" },
];
const SITE_IP: Record<string, { ip: string; location: string }> = {
  "br-cikupa": { ip: "180.252.118.6", location: "Kabupaten Tangerang, ID (Factory Cikupa)" },
  "br-cikarang": { ip: "36.89.214.40", location: "Kabupaten Bekasi, ID (Plant Cikarang)" },
  "br-kapuk": { ip: "103.28.53.9", location: "Jakarta Utara, ID (Distribution Center Kapuk)" },
  "br-kalideres": { ip: "103.28.54.22", location: "Jakarta Barat, ID (Workshop Kalideres)" },
};
const DEVICES = [
  "Chrome 131 on Windows 11",
  "Edge 131 on Windows 11",
  "Chrome 131 on macOS 15",
  "Safari 18 on macOS 15",
];
const MOBILE = "SBP People app 4.12 on Android 14";

function originsOf(e: Employee) {
  if (!ORIGINS[e.id]) {
    const site = SITE_IP[e.branchId];
    const desk = DEVICES[(Number(e.id.replace(/\D/g, "")) || 1) % DEVICES.length]!;
    ORIGINS[e.id] = [
      site
        ? { ip: site.ip, location: site.location, device: desk }
        : { ...OFFICE[(e.id.length + 1) % 2]!, device: desk },
      {
        ip: `114.124.${rng.int(130, 250)}.${rng.int(2, 250)}`,
        location: "Jakarta, ID (Telkomsel mobile)",
        device: MOBILE,
      },
    ];
  }
  return ORIGINS[e.id]!;
}

export function originFor(actorId: string) {
  const e = employeeById(actorId);
  return e
    ? originsOf(e)[0]!
    : { ip: "103.28.52.14", location: "Jakarta Barat, ID", device: DEVICES[0]! };
}

let seq = 0;
function nextId() {
  seq += 1;
  return `aud-${String(seq).padStart(5, "0")}`;
}

const admins = accounts.map((a) => employeeById(a.employeeId)!).filter(Boolean);
const rina = people.hcManager();
const dewi = people.payroll();
const nabila = people.recruiter();
const agus = people.hrCikupa();
const yuli = people.hrCikarang();
const hendra = people.prodManagerCikupa();

const pickEmp = (filter?: (e: Employee) => boolean) =>
  rng.pick(employees.filter((e) => e.active && (!filter || filter(e))));
const masked = (n: number) =>
  `Rp ${"•".repeat(2)}.${String(n).slice(-6, -3)}.${String(n).slice(-3)}`;

type Template = (d: number) => Omit<AuditEntry, "id" | "at" | "ip" | "device" | "location"> & {
  mobile?: boolean;
  hour?: number;
};

const TEMPLATES: [Template, number][] = [
  // Sign-ins dominate the trail.
  [
    () => {
      const a = rng.pick(admins);
      return {
        actorId: a.id,
        module: "Authentication",
        action: "Signed in",
        target: a.email,
        summary: "Signed in with password and authenticator code",
        changes: [],
        severity: "Info",
        result: "Success",
        mobile: rng.chance(0.15),
      };
    },
    30,
  ],
  [
    () => {
      const a = rng.pick(admins);
      return {
        actorId: a.id,
        module: "Authentication",
        action: "Failed sign-in",
        target: a.email,
        summary: rng.pick([
          "Incorrect password",
          "Authenticator code expired",
          "Incorrect authenticator code",
        ]),
        changes: [],
        severity: "Notice",
        result: "Failed",
      };
    },
    4,
  ],
  [
    () => {
      const e = pickEmp((x) => x.entityId !== "ent-sbp");
      return {
        actorId: e.id,
        module: "Security",
        action: "Sign-in blocked",
        target: e.email,
        summary: "Admin console access attempted from an IP address outside the allowlist",
        changes: [],
        severity: "Critical",
        result: "Blocked",
      };
    },
    1,
  ],
  [
    () => {
      const e = pickEmp();
      const before = e.basicSalary - rng.step(250_000, 900_000, 50_000);
      return {
        actorId: dewi.id,
        module: "Payroll",
        action: "Salary updated",
        target: `${e.fullName} (${e.employeeId})`,
        summary: "Basic salary changed after annual review",
        changes: [
          { field: "Basic salary", before: masked(before), after: masked(e.basicSalary) },
          { field: "Effective date", before: "-", after: "1st of next month" },
        ],
        severity: "Notice",
        result: "Success",
      };
    },
    5,
  ],
  [
    () => {
      const e = pickEmp();
      return {
        actorId: rng.pick([dewi, rina]).id,
        module: "Employees",
        action: "Bank account changed",
        target: `${e.fullName} (${e.employeeId})`,
        summary: "Payroll bank account updated, verified against the account holder name",
        changes: [
          { field: "Bank", before: rng.pick(["BCA", "Mandiri", "BRI"]), after: e.bank.name },
          {
            field: "Account number",
            before: `•••• ${rng.digits(4)}`,
            after: `•••• ${e.bank.accountNumber.slice(-4)}`,
          },
        ],
        severity: "Notice",
        result: "Success",
      };
    },
    3,
  ],
  [
    () => {
      const e = pickEmp();
      const actor = e.entityId === "ent-bka" ? agus : e.entityId === "ent-btg" ? yuli : rina;
      return {
        actorId: actor.id,
        module: "Employees",
        action: "Employee added",
        target: `${e.fullName} (${e.employeeId})`,
        summary: `${positionById(e.positionId)?.name} at ${entityById(e.entityId)?.shortName}, ${e.status}`,
        changes: [
          { field: "Status", before: "-", after: e.status },
          { field: "Job level", before: "-", after: levelById(e.levelId)?.name ?? "-" },
        ],
        severity: "Info",
        result: "Success",
      };
    },
    6,
  ],
  [
    () => {
      const e = pickEmp();
      const field = rng.pick([
        "Phone number",
        "Address",
        "Emergency contact",
        "Marital status",
        "PTKP status",
      ]);
      return {
        actorId: rng.pick([rina, agus, yuli, nabila]).id,
        module: "Employees",
        action: "Employee data updated",
        target: `${e.fullName} (${e.employeeId})`,
        summary: `${field} updated from an approved change request`,
        changes: [
          field === "PTKP status"
            ? { field, before: "TK/0", after: e.ptkp }
            : field === "Marital status"
              ? { field, before: "Single", after: e.maritalStatus }
              : { field, before: "Previous value", after: "New value" },
        ],
        severity: "Info",
        result: "Success",
      };
    },
    10,
  ],
  [
    () => {
      const e = pickEmp((x) => x.status === "Contract");
      return {
        actorId: rng.pick([agus, yuli, rina]).id,
        module: "Employees",
        action: "Contract extended",
        target: `${e.fullName} (${e.employeeId})`,
        summary: "PKWT extended for 12 months",
        changes: [{ field: "Contract end", before: "End of this month", after: "12 months later" }],
        severity: "Info",
        result: "Success",
      };
    },
    3,
  ],
  [
    () => {
      const e = pickEmp((x) => x.entityId === "ent-bka" || x.entityId === "ent-btg");
      return {
        actorId: hendra.id,
        module: "Time",
        action: "Overtime approved",
        target: `${e.fullName} (${e.employeeId})`,
        summary: `${rng.int(1, 4)} hours overtime approved`,
        changes: [{ field: "Status", before: "Pending", after: "Approved" }],
        severity: "Info",
        result: "Success",
        mobile: rng.chance(0.6),
      };
    },
    8,
  ],
  [
    () => {
      const e = pickEmp();
      return {
        actorId: rng.pick([agus, yuli, rina]).id,
        module: "Time",
        action: "Attendance corrected",
        target: `${e.fullName} (${e.employeeId})`,
        summary: "Missing clock-out added from the face recognition device log",
        changes: [
          {
            field: "Clock out",
            before: "-",
            after: `${rng.int(16, 22)}:${String(rng.int(0, 59)).padStart(2, "0")}`,
          },
        ],
        severity: "Info",
        result: "Success",
      };
    },
    6,
  ],
  [
    () => {
      const e = pickEmp();
      return {
        actorId: rng.pick([rina, agus, yuli]).id,
        module: "Time",
        action: "Time off approved",
        target: `${e.fullName} (${e.employeeId})`,
        summary: `${rng.pick(["Annual leave", "Sick leave", "Marriage leave", "Maternity leave"])} approved`,
        changes: [{ field: "Status", before: "Pending", after: "Approved" }],
        severity: "Info",
        result: "Success",
      };
    },
    7,
  ],
  [
    () => {
      const e = pickEmp();
      return {
        actorId: dewi.id,
        module: "Finance",
        action: "Reimbursement paid",
        target: `${e.fullName} (${e.employeeId})`,
        summary: `Medical reimbursement of Rp ${rng.int(2, 18)}${rng.pick(["5", "0"])}0.000 marked as paid`,
        changes: [{ field: "Status", before: "Approved", after: "Paid" }],
        severity: "Info",
        result: "Success",
      };
    },
    4,
  ],
  [
    () => ({
      actorId: nabila.id,
      module: "Recruitment",
      action: "Candidate moved",
      target: rng.pick([
        "Production Operator, Factory Cikupa",
        "Sewing Operator, Plant Cikarang",
        "Marketplace Specialist, Head Office",
      ]),
      summary: `Candidate moved to ${rng.pick(["Interview", "Offer", "Hired", "Psychotest"])}`,
      changes: [],
      severity: "Info",
      result: "Success",
    }),
    5,
  ],
  [
    () => ({
      actorId: rina.id,
      module: "Performance",
      action: "Review cycle updated",
      target: "Year-end review",
      summary: "Calibration deadline moved",
      changes: [{ field: "Calibration deadline", before: "15 Dec", after: "19 Dec" }],
      severity: "Info",
      result: "Success",
    }),
    1,
  ],
  [
    () => ({
      actorId: rng.pick(admins).id,
      module: "Employees",
      action: "Data exported",
      target: rng.pick([
        "Employee directory",
        "Attendance summary",
        "Overtime report",
        "Payroll summary",
      ]),
      summary: "Export downloaded as CSV with sensitive fields masked",
      changes: [],
      severity: "Notice",
      result: "Success",
    }),
    4,
  ],
];

function weightedTemplate(): Template {
  const total = TEMPLATES.reduce((s, [, w]) => s + w, 0);
  let r = rng.next() * total;
  for (const [t, w] of TEMPLATES) {
    r -= w;
    if (r <= 0) return t;
  }
  return TEMPLATES[0]![0];
}

function stamp(
  partial: ReturnType<Template>,
  offset: number,
  hour: number,
  minute: number,
): AuditEntry {
  const actor = employeeById(partial.actorId);
  const origin = actor
    ? originsOf(actor)[partial.mobile ? 1 : 0]!
    : { ip: "103.28.52.14", device: DEVICES[0]!, location: "Jakarta Barat, ID" };
  const { mobile: _m, hour: _h, ...rest } = partial;
  return {
    id: "",
    at: at(offset, hour, minute),
    ip: origin.ip,
    device: origin.device,
    location: origin.location,
    ...rest,
  };
}

function seed(): AuditEntry[] {
  const out: AuditEntry[] = [];
  for (let d = -30; d <= 0; d++) {
    const dow = new Date(at(d)).getDay();
    const weekend = dow === 0 || dow === 6;
    const count = weekend ? rng.int(1, 3) : rng.int(6, 11);
    for (let i = 0; i < count; i++) {
      const hour = rng.int(7, d === 0 ? Math.max(7, Math.min(new Date().getHours(), 20)) : 20);
      out.push(stamp(weightedTemplate()(d), d, hour, rng.int(0, 59)));
    }
  }

  // Fixed milestones the story relies on.
  const lastMonth = monthLabel(monthKey(-1));
  const fixed: [number, number, Omit<AuditEntry, "id" | "at" | "ip" | "device" | "location">][] = [
    ...entities.map(
      (e, i): [number, number, Omit<AuditEntry, "id" | "at" | "ip" | "device" | "location">] => [
        -11 + i,
        16,
        {
          actorId: dewi.id,
          module: "Payroll",
          action: "Payroll locked",
          target: `${e.legalName}, ${lastMonth}`,
          summary: `Payroll for ${lastMonth} approved by Finance and locked. Payslips published to employees.`,
          changes: [{ field: "Status", before: "In review", after: "Locked" }],
          severity: "Critical",
          result: "Success",
        },
      ],
    ),
    [
      -9,
      10,
      {
        actorId: dewi.id,
        module: "Payroll",
        action: "Bank file generated",
        target: `BCA bulk payroll, ${lastMonth}`,
        summary: "KlikBCA Bisnis bulk transfer file generated for 4 companies",
        changes: [],
        severity: "Critical",
        result: "Success",
      },
    ],
    [
      -14,
      11,
      {
        actorId: rina.id,
        module: "Settings",
        action: "Role changed",
        target: `${agus.fullName} (${agus.employeeId})`,
        summary: "Access role changed and company scope narrowed",
        changes: [
          { field: "Role", before: "Super Admin", after: "HR Admin" },
          { field: "Company scope", before: "All companies", after: "PT Bintang Kreasi Aksesori" },
        ],
        severity: "Critical",
        result: "Success",
      },
    ],
    [
      -21,
      9,
      {
        actorId: rina.id,
        module: "Security",
        action: "Security policy updated",
        target: "Two-factor authentication",
        summary: "Two-factor authentication made mandatory for every admin account",
        changes: [{ field: "Enforcement", before: "Optional", after: "Required for admins" }],
        severity: "Critical",
        result: "Success",
      },
    ],
    [
      -21,
      9,
      {
        actorId: rina.id,
        module: "Security",
        action: "IP allowlist updated",
        target: "Factory Cikupa network",
        summary: "Added 180.252.118.0/24 to the admin console allowlist",
        changes: [{ field: "Allowlist", before: "3 ranges", after: "4 ranges" }],
        severity: "Critical",
        result: "Success",
      },
    ],
    [
      -18,
      14,
      {
        actorId: rina.id,
        module: "Security",
        action: "Field masking updated",
        target: "Salary and bank account",
        summary: "Salary and bank account numbers masked for HR Admin and Manager roles",
        changes: [
          { field: "Visible to", before: "All admin roles", after: "Super Admin, Payroll Admin" },
        ],
        severity: "Critical",
        result: "Success",
      },
    ],
    [
      -6,
      15,
      {
        actorId: rina.id,
        module: "Settings",
        action: "User invited",
        target: nabila.email,
        summary: "Invited as HR Admin for all companies",
        changes: [{ field: "Role", before: "-", after: "HR Admin" }],
        severity: "Notice",
        result: "Success",
      },
    ],
    [
      -4,
      10,
      {
        actorId: rina.id,
        module: "Settings",
        action: "Approval rule updated",
        target: "Overtime",
        summary: "Added HR as the final approver for overtime above 3 hours",
        changes: [
          { field: "Approval layers", before: "Direct manager", after: "Direct manager, then HR" },
        ],
        severity: "Notice",
        result: "Success",
      },
    ],
    [
      -1,
      9,
      {
        actorId: rina.id,
        module: "Security",
        action: "Session revoked",
        target: `${hendra.fullName}`,
        summary: "Signed out a session from an unrecognised device",
        changes: [],
        severity: "Critical",
        result: "Success",
      },
    ],
  ];
  for (const [d, h, entry] of fixed) out.push(stamp(entry, d, h, rng.int(0, 59)));
  // The current session's own sign-ins, so the newest entries are always recent.
  for (const [a, mins] of [
    [accounts[0], 58],
    [accounts[1], 290],
  ] as const) {
    if (!a) continue;
    const e = stamp(
      {
        actorId: a.employeeId,
        module: "Authentication",
        action: "Signed in",
        target: employeeById(a.employeeId)?.email ?? "",
        summary: "Signed in with Google Workspace",
        changes: [],
        severity: "Info",
        result: "Success",
      },
      0,
      0,
      0,
    );
    out.push({ ...e, at: new Date(Date.now() - mins * 60_000).toISOString() });
  }

  out.sort((a, b) => b.at.localeCompare(a.at));
  const now = Date.now();
  return out.filter((e) => new Date(e.at).getTime() <= now).map((e) => ({ ...e, id: nextId() }));
}

export const auditLog: AuditEntry[] = seed();

/** The signed-in admin, read from the stored session. */
export function currentActorId(): string {
  try {
    const id = localStorage.getItem("sbp.session");
    const acc = accounts.find((a) => a.id === id);
    if (acc) return acc.employeeId;
  } catch {
    /* ignore */
  }
  return rina.id;
}

export function recordAudit(entry: {
  module: AuditModule;
  action: string;
  target: string;
  summary: string;
  changes?: AuditChange[];
  severity?: AuditSeverity;
  result?: AuditResult;
  actorId?: string;
}): AuditEntry {
  const actorId = entry.actorId ?? currentActorId();
  const origin = originFor(actorId);
  const row: AuditEntry = {
    id: nextId(),
    at: new Date().toISOString(),
    actorId,
    ip: origin.ip,
    device: origin.device,
    location: origin.location,
    module: entry.module,
    action: entry.action,
    target: entry.target,
    summary: entry.summary,
    changes: entry.changes ?? [],
    severity: entry.severity ?? "Notice",
    result: entry.result ?? "Success",
  };
  auditLog.unshift(row);
  return row;
}
