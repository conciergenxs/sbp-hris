/**
 * Tabs on the employee profile. Other modules add their own tab by
 * appending to `employeeProfileTabs` (for example Time, Payroll history,
 * Performance), or the lead can insert entries here:
 *
 *   employeeProfileTabs.push({
 *     key: "time",
 *     label: "Time",
 *     visible: (ctx) => ctx.session.can("time"),
 *     render: (ctx) => <EmployeeTimeTab employeeId={ctx.profile.employee.id} />,
 *   });
 *
 * The active tab is kept in the URL (`/employees/:id?tab=time`), so other
 * pages can link straight to a tab.
 */
import type { ReactNode } from "react";
import type { ProfileTabContext } from "@/components/employees/profile-shared";
import { PersonalTab } from "@/components/employees/tab-personal";
import { EmploymentTab } from "@/components/employees/tab-employment";
import { PayrollTab } from "@/components/employees/tab-payroll";
import { BackgroundTab } from "@/components/employees/tab-background";
import { DocumentsTab } from "@/components/employees/tab-documents";
import { HistoryTab } from "@/components/employees/tab-history";
import {
  EmployeeTimeTab,
  EmployeePayslipsTab,
  EmployeePerformanceTab,
} from "@/components/employees/tab-crossmodule";

export type { ProfileTabContext } from "@/components/employees/profile-shared";

export interface EmployeeProfileTab {
  /** URL key, e.g. "personal" → `?tab=personal`. */
  key: string;
  label: string;
  /** Hide the tab for some sessions (role, module access). Default: shown. */
  visible?: (ctx: ProfileTabContext) => boolean;
  render: (ctx: ProfileTabContext) => ReactNode;
}

export const employeeProfileTabs: EmployeeProfileTab[] = [
  { key: "personal", label: "Personal", render: (ctx) => <PersonalTab {...ctx} /> },
  { key: "employment", label: "Employment", render: (ctx) => <EmploymentTab {...ctx} /> },
  {
    key: "payroll-info",
    label: "Payroll info",
    visible: (ctx) => ctx.session.role.key !== "manager",
    render: (ctx) => <PayrollTab {...ctx} />,
  },
  {
    key: "family-education",
    label: "Family and education",
    render: (ctx) => <BackgroundTab {...ctx} />,
  },
  {
    key: "time",
    label: "Attendance and leave",
    visible: (ctx) => ctx.session.can("time"),
    render: (ctx) => <EmployeeTimeTab {...ctx} />,
  },
  {
    key: "payslips",
    label: "Payslips",
    visible: (ctx) => ctx.canSeePayroll,
    render: (ctx) => <EmployeePayslipsTab {...ctx} />,
  },
  {
    key: "performance",
    label: "Performance",
    visible: (ctx) => ctx.session.can("performance"),
    render: (ctx) => <EmployeePerformanceTab {...ctx} />,
  },
  { key: "documents", label: "Documents", render: (ctx) => <DocumentsTab {...ctx} /> },
  { key: "history", label: "History", render: (ctx) => <HistoryTab {...ctx} /> },
];
