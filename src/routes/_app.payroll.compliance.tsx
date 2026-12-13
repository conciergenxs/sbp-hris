import { createFileRoute, redirect } from "@tanstack/react-router";

/**
 * Tax & BPJS is no longer a page: deposits are Finance's job. The e-Bupot file
 * is in each payroll run's ⋯ menu and 1721-A1 lives in Reports › Payroll.
 */
export const Route = createFileRoute("/_app/payroll/compliance")({
  beforeLoad: () => {
    throw redirect({ to: "/reports", search: { tab: "payroll" }, replace: true });
  },
});
