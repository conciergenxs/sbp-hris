import {
  Home,
  Inbox,
  Users,
  Clock,
  Wallet,
  Receipt,
  BriefcaseBusiness,
  ChartColumn,
  FileStack,
  Settings,
  type LucideIcon,
} from "lucide-react";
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
  icon: LucideIcon;
  /** Single destination (no children). */
  to?: string;
  children?: NavLeaf[];
  /** Reached from the header (the notification bell), not the sidebar. Still searchable. */
  headerOnly?: boolean;
}

/** Pages that belong to Employee list (its org chart view, add/import and profiles). */
export const EMPLOYEE_LIST_PAGES = [
  "/employees/org-chart",
  "/employees/new",
  "/employees/import",
  "/employees/bulk-update",
  "/employees/emp-",
];

/** The sidebar. Every `to` here has a route file under src/routes. */
export const NAV: NavGroup[] = [
  { key: "home", label: "Home", icon: Home, to: "/" },
  { key: "inbox", label: "Inbox", icon: Inbox, to: "/inbox", headerOnly: true },
  {
    key: "employees",
    label: "Employees",
    icon: Users,
    children: [
      { label: "Employee list", to: "/employees", also: EMPLOYEE_LIST_PAGES },
      { label: "Employee transfer", to: "/employees/transfers" },
      { label: "Mass resignation", to: "/employees/mass-resign" },
      { label: "Import/export prorate", to: "/employees/prorate" },
      { label: "PTKP status adjustment", to: "/employees/ptkp-adjustment" },
      // Manpower planning is hidden for now (page still at /employees/manpower-planning).
      { label: "Onboarding", to: "/employees/onboarding" },
      { label: "Offboarding", to: "/employees/offboarding" },
      { label: "Reprimand", to: "/employees/reprimands" },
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
      { label: "Time off requests", to: "/time/time-off" },
      { label: "Time off transaction", to: "/time/time-off/transactions" },
      { label: "Balance history", to: "/time/time-off/balance-history" },
      // Roster leave is hidden for now (page still at /time/time-off/roster-leave).
      { label: "Calendar", to: "/time/calendar" },
    ],
  },
  {
    key: "payroll",
    label: "Payroll",
    icon: Wallet,
    children: [
      { label: "Payroll runs", to: "/payroll" },
      { label: "Salary & components", to: "/payroll/components" },
      { label: "THR", to: "/payroll/thr" },
      { label: "Tax & BPJS", to: "/payroll/compliance" },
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
  {
    key: "recruitment",
    label: "Recruitment",
    icon: BriefcaseBusiness,
    children: [
      { label: "Hiring end to end", to: "/recruitment" },
      { label: "SBP Database", to: "/recruitment/candidates" },
    ],
  },
  {
    key: "productivity",
    label: "Forms & letters",
    icon: FileStack,
    children: [
      { label: "Forms & surveys", to: "/forms" },
      { label: "Document templates", to: "/document-templates" },
    ],
  },
  { key: "reports", label: "Reports", icon: ChartColumn, to: "/reports" },
  { key: "settings", label: "Settings", icon: Settings, to: "/settings" },
];

/** The group a pathname belongs to. */
export function groupForPath(pathname: string): NavGroup | undefined {
  if (pathname === "/") return NAV[0];
  return NAV.find((g) => {
    if (g.to && g.to !== "/" && pathname.startsWith(g.to)) return true;
    return g.children?.some((c) => pathname === c.to || pathname.startsWith(c.to + "/"));
  });
}
