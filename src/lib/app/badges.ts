/**
 * Tab-bar badge counts. Kotak masuk = unread notifications in the feed
 * (`src/lib/api/app-inbox.ts`), which include new requests waiting on a
 * manager. The tab bar and Beranda's bell only call the hook.
 */
import { useApi } from "@/lib/use-api";
import { unreadCount } from "@/lib/api/app-inbox";

export function inboxBadge(employeeId: string) {
  return unreadCount(employeeId);
}

export function useInboxBadge(employeeId: string | undefined): number {
  const { data } = useApi(
    () => (employeeId ? inboxBadge(employeeId) : Promise.resolve(0)),
    [employeeId],
  );
  return data ?? 0;
}
