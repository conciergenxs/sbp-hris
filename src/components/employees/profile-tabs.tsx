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
import { FinanceTab } from "@/components/employees/tab-finance";
import { EmployeeTimeTab, EmployeePayslipsTab } from "@/components/employees/tab-crossmodule";

export type { ProfileTabContext } from "@/components/employees/profile-shared";

export interface EmployeeProfileTab {
  /** URL key, e.g. "personal" → `?tab=personal`. */
  key: string;
  label: string;
  /** Label in the tab row, where space is tight. Default: `label`. */
  short?: string;
  /** Shown as a sub-tab under this top tab instead of in the tab row. */
  parent?: string;
  /** Label of this tab in its sub-tab row (the top tab's own first sub-tab). */
  subLabel?: string;
  /** Hide the tab for some sessions (role, module access). Default: shown. */
  visible?: (ctx: ProfileTabContext) => boolean;
  render: (ctx: ProfileTabContext) => ReactNode;
}

export const employeeProfileTabs: EmployeeProfileTab[] = [
  {
    key: "personal",
    label: "Personal",
    subLabel: "Personal data",
    render: (ctx) => <PersonalTab {...ctx} />,
  },
  { key: "employment", label: "Employment", render: (ctx) => <EmploymentTab {...ctx} /> },
  {
    key: "family-education",
    label: "Family and education",
    parent: "personal",
    render: (ctx) => <BackgroundTab {...ctx} />,
  },
  {
    key: "time",
    label: "Attendance and leave",
    short: "Time",
    visible: (ctx) => ctx.session.can("time"),
    render: (ctx) => <EmployeeTimeTab {...ctx} />,
  },
  {
    key: "payroll-info",
    label: "Payroll info",
    short: "Payroll",
    subLabel: "Payroll setup",
    visible: (ctx) => ctx.canSeePayroll,
    render: (ctx) => <PayrollTab {...ctx} />,
  },
  {
    key: "payslips",
    label: "Payslips",
    parent: "payroll-info",
    visible: (ctx) => ctx.canSeePayroll,
    render: (ctx) => <EmployeePayslipsTab {...ctx} />,
  },
  {
    key: "finance",
    label: "Finance",
    visible: (ctx) =>
      ctx.session.can("finance") || ctx.session.employee.id === ctx.profile.employee.id,
    render: (ctx) => <FinanceTab {...ctx} />,
  },
  {
    key: "documents",
    label: "Documents",
    short: "Files",
    render: (ctx) => <DocumentsTab {...ctx} />,
  },
  { key: "history", label: "History", render: (ctx) => <HistoryTab {...ctx} /> },
];
