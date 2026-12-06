import { people, type Employee } from "@/mocks/data/employees";

export type ModuleKey =
  | "home"
  | "inbox"
  | "employees"
  | "time"
  | "payroll"
  | "finance"
  | "recruitment"
  | "performance"
  | "company"
  | "insights"
  | "settings";

export type RoleKey = "super-admin" | "hr-admin" | "payroll-admin" | "manager";

export interface Role {
  key: RoleKey;
  name: string;
  description: string;
  modules: ModuleKey[];
}

export const ROLES: Role[] = [
  {
    key: "super-admin",
    name: "Super Admin",
    description: "Full access to every module and every company in the group.",
    modules: ["home", "inbox", "employees", "time", "payroll", "finance", "recruitment", "performance", "company", "insights", "settings"],
  },
  {
    key: "payroll-admin",
    name: "Payroll Admin",
    description: "Runs payroll, manages compensation, reimbursements and loans.",
    modules: ["home", "inbox", "employees", "time", "payroll", "finance", "insights"],
  },
  {
    key: "hr-admin",
    name: "HR Admin",
    description: "Manages employees, attendance, hiring and reviews for assigned companies.",
    modules: ["home", "inbox", "employees", "time", "recruitment", "performance", "company", "insights"],
  },
  {
    key: "manager",
    name: "Manager",
    description: "Approves requests and reviews the performance of direct and indirect reports.",
    modules: ["home", "inbox", "employees", "time", "recruitment", "performance"],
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

function account(e: Employee, role: RoleKey, entityScope: string[] | "all", lastLoginHoursAgo: number): UserAccount {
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
  account(people.payroll(), "payroll-admin", "all", 5),
  account(people.hrCikupa(), "hr-admin", ["ent-bka"], 20),
  account(people.prodManagerCikupa(), "manager", ["ent-bka"], 48),
  account(people.hrCikarang(), "hr-admin", ["ent-btg"], 30),
  account(people.recruiter(), "hr-admin", "all", 3),
];

export const roleByKey = (k: RoleKey) => ROLES.find((r) => r.key === k)!;
