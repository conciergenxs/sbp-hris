/**
 * Tab-bar badges. Kotak masuk = unread notifications in the feed
 * (`src/lib/api/app-inbox.ts`), which include new requests waiting on a
 * manager; Kehadiran = a dot while today's clock-in is flagged. The tab bar
 * and Beranda's bell only call the hooks.
 */
import { useApi } from "@/lib/use-api";
import { unreadCount } from "@/lib/api/app-inbox";
import { getTodayCard } from "@/lib/api/app";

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

/**
 * Kehadiran's dot: today's clock-in is flagged and waiting for HR's review.
 * Refetches with every mutation, so it clears as soon as HR accepts it.
 */
export function useAttendanceDot(employeeId: string | undefined): boolean {
  const { data } = useApi(
    () => (employeeId ? getTodayCard(employeeId) : Promise.resolve(null)),
    [employeeId],
  );
  return data?.state === "flagged";
}
