import {
  Home,
  Inbox,
  Users,
  Clock,
  Wallet,
  Receipt,
  BriefcaseBusiness,
  Target,
  Building2,
  ChartColumn,
  Settings,
  type LucideIcon,
} from "lucide-react";
import type { ModuleKey } from "@/mocks/data/users";

export interface NavLeaf {
  label: string;
  to: string;
}

export interface NavGroup {
  key: ModuleKey;
  label: string;
  icon: LucideIcon;
  /** Single destination (no children). */
  to?: string;
  children?: NavLeaf[];
}

/** The sidebar. Every `to` here has a route file under src/routes. */
export const NAV: NavGroup[] = [
  { key: "home", label: "Home", icon: Home, to: "/" },
  { key: "inbox", label: "Inbox", icon: Inbox, to: "/inbox" },
  {
    key: "employees",
    label: "Employees",
    icon: Users,
    children: [
      { label: "Directory", to: "/employees" },
      { label: "Organization chart", to: "/employees/org-chart" },
      { label: "Transfers", to: "/employees/transfers" },
      { label: "Onboarding", to: "/employees/onboarding" },
      { label: "Offboarding", to: "/employees/offboarding" },
      { label: "Manpower planning", to: "/employees/manpower-planning" },
    ],
  },
  {
    key: "time",
    label: "Time",
    icon: Clock,
    children: [
      { label: "Attendance", to: "/time/attendance" },
      { label: "Live attendance", to: "/time/live-attendance" },
      { label: "Schedules", to: "/time/schedules" },
      { label: "Overtime", to: "/time/overtime" },
      { label: "Time off", to: "/time/time-off" },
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
      { label: "Reports", to: "/payroll/reports" },
    ],
  },
  {
    key: "finance",
    label: "Finance",
    icon: Receipt,
    children: [
      { label: "Reimbursement", to: "/finance/reimbursement" },
      { label: "Cash advance", to: "/finance/cash-advance" },
      { label: "Loans", to: "/finance/loans" },
    ],
  },
  {
    key: "recruitment",
    label: "Recruitment",
    icon: BriefcaseBusiness,
    children: [
      { label: "Job openings", to: "/recruitment" },
      { label: "Candidates", to: "/recruitment/candidates" },
      { label: "Talent pool", to: "/recruitment/talent-pool" },
      { label: "Interviews", to: "/recruitment/interviews" },
      { label: "Reports", to: "/recruitment/reports" },
    ],
  },
  {
    key: "performance",
    label: "Performance",
    icon: Target,
    children: [
      { label: "Overview", to: "/performance" },
      { label: "Goals & KPI", to: "/performance/goals" },
      { label: "Review cycles", to: "/performance/reviews" },
      { label: "Talent mapping", to: "/performance/talent" },
      { label: "Reports", to: "/performance/reports" },
    ],
  },
  {
    key: "company",
    label: "Company",
    icon: Building2,
    children: [
      { label: "Announcements", to: "/company/announcements" },
      { label: "Assets", to: "/company/assets" },
      { label: "Files", to: "/company/files" },
    ],
  },
  { key: "insights", label: "Insights", icon: ChartColumn, to: "/insights" },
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
