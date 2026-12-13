import { createFileRoute, redirect } from "@tanstack/react-router";

/**
 * Salary & Components left the Payroll menu: components and salary structure are
 * setup (Settings › Payroll), a person's salary is changed from their profile.
 */
export const Route = createFileRoute("/_app/payroll/components")({
  validateSearch: (s: Record<string, unknown>): { tab?: string; employee?: string } => ({
    tab: typeof s.tab === "string" ? s.tab : undefined,
    employee: typeof s.employee === "string" ? s.employee : undefined,
  }),
  beforeLoad: ({ search }) => {
    if (search.employee)
      throw redirect({
        to: "/employees/$employeeId",
        params: { employeeId: search.employee },
        replace: true,
      });
    if (search.tab === "structure")
      throw redirect({ to: "/settings/salary-structure", replace: true });
    if (search.tab === "salaries")
      throw redirect({ to: "/reports", search: { tab: "payroll" }, replace: true });
    throw redirect({ to: "/settings/pay-components", replace: true });
  },
});
