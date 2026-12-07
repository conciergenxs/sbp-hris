import { createFileRoute, redirect } from "@tanstack/react-router";

/** Payroll reports moved to the central Reports page. */
export const Route = createFileRoute("/_app/payroll/reports")({
  beforeLoad: () => {
    throw redirect({ to: "/reports", search: { tab: "payroll" }, replace: true });
  },
});
