/**
 * On-device settings for the money and profile area: clock-in reminders,
 * notification categories and auto-lock (per employee, in localStorage),
 * plus which announcements have been read.
 */
import { useCallback, useSyncExternalStore } from "react";

export interface AppPrefs {
  reminders: { clockIn: boolean; clockOut: boolean; minutes: 5 | 10 | 15 | 30 };
  notifications: Record<NotifyKey, boolean>;
  autoLock: 0 | 1 | 5 | 15;
}

export const NOTIFY_KEYS = [
  "approvals",
  "payslip",
  "attendance",
  "announcements",
  "birthdays",
] as const;
export type NotifyKey = (typeof NOTIFY_KEYS)[number];

const DEFAULTS: AppPrefs = {
  reminders: { clockIn: true, clockOut: false, minutes: 15 },
  notifications: {
    approvals: true,
    payslip: true,
    attendance: true,
    announcements: true,
    birthdays: false,
  },
  autoLock: 5,
};

const listeners = new Set<() => void>();
const cache = new Map<string, unknown>();

function read<T>(key: string, fallback: T): T {
  if (cache.has(key)) return cache.get(key) as T;
  let v = fallback;
  try {
    const raw = localStorage.getItem(key);
    if (raw) v = { ...fallback, ...JSON.parse(raw) } as T;
  } catch {
    /* ignore */
  }
  cache.set(key, v);
  return v;
}

function write(key: string, v: unknown) {
  cache.set(key, v);
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    /* ignore */
  }
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function useAppPrefs(employeeId: string): [AppPrefs, (p: AppPrefs) => void] {
  const key = `sbp.app.prefs.${employeeId}`;
  const prefs = useSyncExternalStore(
    subscribe,
    () => read(key, DEFAULTS),
    () => DEFAULTS,
  );
  const set = useCallback((p: AppPrefs) => write(key, p), [key]);
  return [prefs, set];
}

const EMPTY: { ids: string[] } = { ids: [] };

/** Announcement ids this employee has opened. */
export function useReadAnnouncements(employeeId: string) {
  const key = `sbp.app.annRead.${employeeId}`;
  const state = useSyncExternalStore(
    subscribe,
    () => read(key, EMPTY),
    () => EMPTY,
  );
  const markRead = useCallback(
    (id: string) => {
      const cur = read(key, EMPTY);
      if (cur.ids.includes(id)) return;
      write(key, { ids: [...cur.ids, id] });
    },
    [key],
  );
  const markAll = useCallback((ids: string[]) => write(key, { ids }), [key]);
  return { read: new Set(state.ids), markRead, markAll };
}
