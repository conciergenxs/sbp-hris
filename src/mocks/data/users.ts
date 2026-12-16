import { people, type Employee } from "@/mocks/data/employees";

export type ModuleKey =
  | "home"
  | "inbox"
  | "employees"
  | "time"
  | "payroll"
  | "finance"
  | "recruitment"
  | "reports"
  | "settings";

export type RoleKey = "super-admin" | "hr-admin" | "finance";

export interface Role {
  key: RoleKey;
  name: string;
  description: string;
  modules: ModuleKey[];
}

/**
 * Few roles on the admin web, on purpose. HR Admin runs the day-to-day work;
 * Super Admin sees everything, owns settings and gives the final approval;
 * Finance signs off payroll before the money leaves the company account.
 * Line managers approve their team's requests from the mobile app through
 * the approval line, so they don't need an admin role.
 */
export const ROLES: Role[] = [
  {
    key: "super-admin",
    name: "Super Admin",
    description:
      "Full access to every module and company, owns settings and access, and gives the final approval.",
    modules: [
      "home",
      "inbox",
      "employees",
      "time",
      "payroll",
      "finance",
      "recruitment",
      "reports",
      "settings",
    ],
  },
  {
    key: "hr-admin",
    name: "HR Admin",
    description:
      "Runs daily HR: employees, attendance, payroll, finance, hiring and reports for assigned companies.",
    modules: ["home", "inbox", "employees", "time", "payroll", "finance", "recruitment", "reports"],
  },
  {
    key: "finance",
    name: "Finance",
    description:
      "Sees every page HR does. Approves payroll and THR runs, then downloads the BCA file and marks them paid.",
    modules: ["home", "inbox", "employees", "time", "payroll", "finance", "recruitment", "reports"],
  },
];

export interface UserAccount {
  id: string;
  employeeId: string;
  role: RoleKey;
  /** Entity ids this account can see; "all" for group-wide access. */
  entityScope: string[] | "all";
  lastLoginAt: string;
}

function account(
  e: Employee,
  role: RoleKey,
  entityScope: string[] | "all",
  lastLoginHoursAgo: number,
): UserAccount {
  return {
    id: `usr-${e.id}`,
    employeeId: e.id,
    role,
    entityScope,
    lastLoginAt: new Date(Date.now() - lastLoginHoursAgo * 3_600_000).toISOString(),
  };
}

/** Accounts that can sign in to SBP People (admin web). */
export const accounts: UserAccount[] = [
  account(people.hcManager(), "super-admin", "all", 1),
  account(people.payroll(), "hr-admin", "all", 5),
  account(people.hrDadap(), "hr-admin", ["ent-bka"], 20),
  account(people.financeManager(), "finance", "all", 8),
];

export const roleByKey = (k: RoleKey) => ROLES.find((r) => r.key === k)!;
