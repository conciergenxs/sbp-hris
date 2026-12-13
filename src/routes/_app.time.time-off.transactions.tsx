/**
 * Time off transaction is folded into Balance history (adjustments show in the
 * log); this keeps old links working.
 */
import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_app/time/time-off/transactions")({
  beforeLoad: () => {
    throw redirect({
      to: "/time/time-off/balance-history",
      search: { tab: "log" },
      replace: true,
    });
  },
});
