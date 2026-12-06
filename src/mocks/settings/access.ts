/**
 * Who can sign in to the admin console, with which role, over which
 * companies, and what each role may do per module.
 */
import { accounts, ROLES, type RoleKey } from "@/mocks/data/users";
import { employees, people, type Employee } from "@/mocks/data/employees";

export type PermAction = "view" | "edit" | "approve" | "export" | "delete";
export const PERM_ACTIONS: { key: PermAction; label: string }[] = [
  { key: "view", label: "View" },
  { key: "edit", label: "Create and edit" },
  { key: "approve", label: "Approve" },
  { key: "export", label: "Export" },
  { key: "delete", label: "Delete" },
];

export interface PermModule {
  key: string;
  label: string;
  description: string;
  /** Actions that apply to this module. */
  actions: PermAction[];
  /** Module key in the app navigation, for system roles. */
  nav?: string;
}

export const PERM_MODULES: PermModule[] = [
  {
    key: "employees",
    label: "Employees",
    description: "Directory, profiles, transfers, onboarding and offboarding",
    actions: ["view", "edit", "approve", "export", "delete"],
    nav: "employees",
  },
  {
    key: "time",
    label: "Time and attendance",
    description: "Attendance, schedules, overtime and time off",
    actions: ["view", "edit", "approve", "export"],
    nav: "time",
  },
  {
    key: "payroll",
    label: "Payroll",
    description: "Payroll runs, components, THR, tax and BPJS",
    actions: ["view", "edit", "approve", "export"],
    nav: "payroll",
  },
  {
    key: "finance",
    label: "Finance",
    description: "Reimbursement, cash advance and loans",
    actions: ["view", "edit", "approve", "export"],
    nav: "finance",
  },
  {
    key: "recruitment",
    label: "Recruitment",
    description: "Job openings, candidates and interviews",
    actions: ["view", "edit", "approve", "export", "delete"],
    nav: "recruitment",
  },
  {
    key: "performance",
    label: "Performance",
    description: "Goals, KPI and review cycles",
    actions: ["view", "edit", "approve", "export"],
    nav: "performance",
  },
  {
    key: "insights",
    label: "Insights",
    description: "Workforce analytics and dashboards",
    actions: ["view", "export"],
    nav: "insights",
  },
  {
    key: "settings",
    label: "Settings",
    description: "Company setup, users, security and integrations",
    actions: ["view", "edit", "delete"],
    nav: "settings",
  },
];

export type SensitiveField = "salary" | "nik" | "bank" | "npwp";
export const SENSITIVE_FIELDS: { key: SensitiveField; label: string; example: string }[] = [
  { key: "salary", label: "Salary and compensation", example: "Rp ••.•••.000" },
  { key: "nik", label: "NIK (KTP number)", example: "3173 •••• •••• 0012" },
  { key: "bank", label: "Bank account number", example: "•••• •••• 4821" },
  { key: "npwp", label: "NPWP", example: "09.•••.•••.•-031.000" },
];

export interface AccessRole {
  key: string;
  name: string;
  description: string;
  system: boolean;
  /** System roles can't be edited; Super Admin is always full access. */
  locked: boolean;
  /** For roles that map onto how the app enforces access. */
  base: RoleKey;
  permissions: Record<string, Partial<Record<PermAction, boolean>>>;
  /** Sensitive fields this role sees unmasked. */
  unmasked: SensitiveField[];
  /** Data restriction, shown on the role card. */
  dataScope: string;
}

function fromModules(
  mods: string[],
  extra: (m: PermModule) => Partial<Record<PermAction, boolean>> = () => ({}),
) {
  return Object.fromEntries(
    PERM_MODULES.map((m) => {
      const on = mods.includes(m.nav ?? m.key);
      const p: Partial<Record<PermAction, boolean>> = {};
      for (const a of m.actions)
        p[a] = on && (a === "view" || a === "export" || a === "edit" || a === "approve");
      if (m.actions.includes("delete")) p.delete = false;
      return [m.key, { ...p, ...(on ? extra(m) : {}) }];
    }),
  );
}

const sys = (k: RoleKey) => ROLES.find((r) => r.key === k)!;

export const roles: AccessRole[] = [
  {
    key: "super-admin",
    name: "Super Admin",
    description: sys("super-admin").description,
    system: true,
    locked: true,
    base: "super-admin",
    permissions: fromModules(sys("super-admin").modules, (m) =>
      Object.fromEntries(m.actions.map((a) => [a, true])),
    ),
    unmasked: ["salary", "nik", "bank", "npwp"],
    dataScope: "All companies, all employees",
  },
  {
    key: "payroll-admin",
    name: "Payroll Admin",
    description: sys("payroll-admin").description,
    system: true,
    locked: false,
    base: "payroll-admin",
    permissions: fromModules(sys("payroll-admin").modules, (m) =>
      m.key === "employees" ? { edit: false, approve: false } : {},
    ),
    unmasked: ["salary", "bank", "npwp"],
    dataScope: "Assigned companies",
  },
  {
    key: "hr-admin",
    name: "HR Admin",
    description: sys("hr-admin").description,
    system: true,
    locked: false,
    base: "hr-admin",
    permissions: fromModules(sys("hr-admin").modules),
    unmasked: ["nik"],
    dataScope: "Assigned companies",
  },
  {
    key: "manager",
    name: "Manager",
    description: sys("manager").description,
    system: true,
    locked: false,
    base: "manager",
    permissions: fromModules(sys("manager").modules, (m) => ({
      edit: m.key === "performance" || m.key === "recruitment" ? true : false,
      export: false,
    })),
    unmasked: [],
    dataScope: "Direct and indirect reports",
  },
  {
    key: "site-hr",
    name: "Site HR Supervisor",
    description:
      "Runs daily HR at one site: attendance, overtime, time off and new joiners. No payroll access.",
    system: false,
    locked: false,
    base: "hr-admin",
    permissions: fromModules(["employees", "time", "recruitment"], (m) =>
      m.key === "employees" ? { approve: false } : {},
    ),
    unmasked: [],
    dataScope: "One site",
  },
  {
    key: "finance-viewer",
    name: "Finance Viewer",
    description: "Read-only access to payroll and finance for month-end reconciliation and audits.",
    system: false,
    locked: false,
    base: "payroll-admin",
    permissions: fromModules(["payroll", "finance", "insights"], () => ({
      edit: false,
      approve: false,
    })),
    unmasked: ["salary"],
    dataScope: "All companies",
  },
];

export type UserStatus = "Active" | "Invited" | "Deactivated";
export type TwoFactorMethod = "Authenticator app" | "SMS" | "Not set up";

export interface AdminUser {
  id: string;
  employeeId: string;
  roleKey: string;
  entityScope: string[] | "all";
  status: UserStatus;
  twoFactor: TwoFactorMethod;
  sso: boolean;
  lastLoginAt: string | null;
  invitedAt: string;
  invitedById: string;
  /** Links to the sign-in account in src/mocks/data/users.ts, when there is one. */
  accountId: string | null;
}

const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();
const daysAgo = (d: number) => hoursAgo(d * 24);
const rina = people.hcManager();
const byPos = (pos: string, branch?: string) =>
  employees.find((e) => e.active && e.positionId === pos && (!branch || e.branchId === branch));

function fromAccount(i: number, twoFactor: TwoFactorMethod, invitedDays: number): AdminUser {
  const a = accounts[i]!;
  return {
    id: a.id,
    employeeId: a.employeeId,
    roleKey: a.role,
    entityScope: a.entityScope,
    status: "Active",
    twoFactor,
    sso: true,
    lastLoginAt: a.lastLoginAt,
    invitedAt: daysAgo(invitedDays),
    invitedById: rina.id,
    accountId: a.id,
  };
}

function extra(
  e: Employee | undefined,
  roleKey: string,
  scope: string[] | "all",
  status: UserStatus,
  twoFactor: TwoFactorMethod,
  lastLoginH: number | null,
  invitedDays: number,
): AdminUser[] {
  if (!e) return [];
  return [
    {
      id: `usr-x-${e.id}`,
      employeeId: e.id,
      roleKey,
      entityScope: scope,
      status,
      twoFactor,
      sso: status === "Active",
      lastLoginAt: lastLoginH === null ? null : hoursAgo(lastLoginH),
      invitedAt: daysAgo(invitedDays),
      invitedById: rina.id,
      accountId: null,
    },
  ];
}

const leaver =
  employees.find((e) => !e.active && e.positionId === "pos-hr-staff") ??
  employees.find((e) => !e.active && e.levelId <= "lv-7");

export const adminUsers: AdminUser[] = [
  ...accounts.map((_, i) => fromAccount(i, i === 3 ? "SMS" : "Authenticator app", 400 - i * 40)),
  ...extra(byPos("pos-it-mgr"), "super-admin", "all", "Active", "Authenticator app", 6, 410),
  ...extra(byPos("pos-fin-mgr"), "finance-viewer", "all", "Active", "Authenticator app", 26, 210),
  ...extra(people.plantGm(), "manager", ["ent-bka"], "Active", "Authenticator app", 52, 300),
  ...extra(byPos("pos-prod-mgr", "br-cikarang"), "manager", ["ent-btg"], "Active", "SMS", 30, 280),
  ...extra(
    byPos("pos-prod-spv", "br-kalideres"),
    "manager",
    ["ent-bdn"],
    "Active",
    "Not set up",
    140,
    90,
  ),
  ...extra(
    byPos("pos-qc-spv", "br-cikupa"),
    "manager",
    ["ent-bka"],
    "Active",
    "Authenticator app",
    75,
    120,
  ),
  ...extra(
    people.warehouseManager(),
    "manager",
    ["ent-sbp"],
    "Active",
    "Authenticator app",
    9,
    260,
  ),
  ...extra(byPos("pos-hr-staff", "br-kapuk"), "site-hr", ["ent-sbp"], "Active", "SMS", 4, 150),
  ...extra(
    byPos("pos-hr-staff", "br-kalideres"),
    "site-hr",
    ["ent-bdn"],
    "Invited",
    "Not set up",
    null,
    2,
  ),
  ...extra(byPos("pos-it-sys"), "hr-admin", "all", "Invited", "Not set up", null, 5),
  ...extra(leaver, "hr-admin", ["ent-sbp"], "Deactivated", "Authenticator app", 24 * 70, 500),
];
