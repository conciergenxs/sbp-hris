import {
  Briefcase,
  ChartPieSlice,
  Clock,
  GearSix,
  House,
  Receipt,
  Tray,
  UsersThree,
  Wallet,
  type Icon,
} from "@phosphor-icons/react";
import type { ModuleKey } from "@/mocks/data/users";

export interface NavLeaf {
  label: string;
  to: string;
  /** Other paths (prefixes) that belong to this page, e.g. its sub-pages and detail pages. */
  also?: string[];
}

export interface NavGroup {
  key: ModuleKey;
  label: string;
  /** Phosphor icon: outline at rest, filled when its section is open. */
  icon: Icon;
  /** Single destination (no children). */
  to?: string;
  children?: NavLeaf[];
  /** Reached from the header (the notification bell), not the sidebar. Still searchable. */
  headerOnly?: boolean;
}

/** Pages that belong to Employee List (its org chart view, add/import and profiles). */
export const EMPLOYEE_LIST_PAGES = [
  "/employees/mass-resign",
  "/employees/org-chart",
  "/employees/new",
  "/employees/import",
  "/employees/bulk-update",
  "/employees/emp-",
];

/** The sidebar. Every `to` here has a route file under src/routes. */
export const NAV: NavGroup[] = [
  { key: "home", label: "Home", icon: House, to: "/" },
  { key: "inbox", label: "Inbox", icon: Tray, to: "/inbox", headerOnly: true },
  {
    key: "employees",
    label: "Employee 360",
    icon: UsersThree,
    children: [
      { label: "Employee Directory", to: "/employees", also: EMPLOYEE_LIST_PAGES },
      { label: "Employee Transfer", to: "/employees/transfers" },
      // Mass resignation is reached from the employee list (select people, Resign).
      { label: "Tax Status Adjustment", to: "/employees/ptkp-adjustment" },
      // Manpower planning is hidden for now (page still at /employees/manpower-planning).
      { label: "Onboarding", to: "/employees/onboarding" },
      { label: "Offboarding", to: "/employees/offboarding" },
      { label: "Reprimand", to: "/employees/reprimands" },
    ],
  },
  {
    key: "recruitment",
    label: "Recruitment",
    icon: Briefcase,
    children: [
      { label: "Hiring End to End", to: "/recruitment" },
      { label: "SBP Database", to: "/recruitment/candidates" },
    ],
  },
  {
    key: "time",
    label: "Time",
    icon: Clock,
    children: [
      { label: "Attendance", to: "/time/attendance" },
      { label: "Schedules", to: "/time/schedules" },
      { label: "Overtime", to: "/time/overtime" },
      // Overtime planning is hidden for now (page still at /time/overtime-planning).
      { label: "Time Off Requests", to: "/time/time-off" },
      { label: "Balance History", to: "/time/time-off/balance-history" },
      // Roster leave is hidden for now (page still at /time/time-off/roster-leave).
      { label: "Calendar", to: "/time/calendar" },
    ],
  },
  {
    key: "payroll",
    label: "Payroll",
    icon: Wallet,
    children: [
      // THR runs live under Payroll Runs (THR view) and share the run page layout.
      { label: "Payroll Runs", to: "/payroll", also: ["/payroll/run"] },
      { label: "THR", to: "/payroll/thr" },
    ],
  },
  {
    key: "finance",
    label: "Finance",
    icon: Receipt,
    children: [
      { label: "Reimbursement", to: "/finance/reimbursement" },
      { label: "Loans", to: "/finance/loans" },
    ],
  },
  { key: "reports", label: "Reports", icon: ChartPieSlice, to: "/reports" },
  { key: "settings", label: "Settings", icon: GearSix, to: "/settings" },
];

/** The group a pathname belongs to. */
export function groupForPath(pathname: string): NavGroup | undefined {
  if (pathname === "/") return NAV[0];
  return NAV.find((g) => {
    if (g.to && g.to !== "/" && pathname.startsWith(g.to)) return true;
    return g.children?.some((c) => pathname === c.to || pathname.startsWith(c.to + "/"));
  });
}
