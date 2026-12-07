/**
 * Tab-bar badge counts. Kotak masuk = pending approvals + my requests decided
 * in the last 3 days (until the Inbox agent adds a real notification feed
 * with read state: replace `inboxBadge` then; the tab bar only calls the hook).
 */
import { useApi } from "@/lib/use-api";
import { mockRequest } from "@/mocks/runtime";
import "@/mocks/inbox-sources";
import { inboxSources } from "@/mocks/inbox";
import { myApprovalsSync } from "@/lib/api/app";

export function inboxBadge(employeeId: string) {
  return mockRequest(() => {
    const since = Date.now() - 3 * 86_400_000;
    const decided = inboxSources()
      .flatMap((s) => s.list())
      .filter(
        (i) =>
          i.employeeId === employeeId &&
          (i.status === "approved" || i.status === "rejected") &&
          i.steps.some((s) => s.actedAt && new Date(s.actedAt).getTime() > since),
      ).length;
    return myApprovalsSync(employeeId).length + decided;
  });
}

export function useInboxBadge(employeeId: string | undefined): number {
  const { data } = useApi(
    () => (employeeId ? inboxBadge(employeeId) : Promise.resolve(0)),
    [employeeId],
  );
  return data ?? 0;
}
