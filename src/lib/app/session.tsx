/**
 * Employee app session, separate from the dashboard's (`sbp.session`).
 *
 * - `sbp.app.session` (localStorage): who is signed in, their 6-digit PIN and
 *   whether biometric unlock is on.
 * - `sbp.app.unlocked` (sessionStorage): set after the PIN or biometric
 *   check, so a reload in the same tab doesn't ask again; a new tab does.
 *
 * `useMe()` gives the signed-in Employee inside the authenticated screens.
 */
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { employeeById, type Employee } from "@/mocks/data/employees";

const SESSION_KEY = "sbp.app.session";
const UNLOCK_KEY = "sbp.app.unlocked";
/** Set when someone signs out in this tab, so the demo doesn't sign them straight back in. */
const SIGNED_OUT_KEY = "sbp.app.signedOut";

/**
 * Demo: the app opens straight on this employee's Beranda, with no sign-in
 * and no PIN (Wulan Santoso, office staff). Set to null to bring back the
 * sign-in and PIN screens. Signing out shows the sign-in screen (until
 * "Masuk" or a new tab); "Masuk" signs this employee in, no PIN.
 */
export const DEMO_EMPLOYEE: string | null = "emp-007";

function demoSession(): StoredAppSession | null {
  if (!DEMO_EMPLOYEE || !employeeById(DEMO_EMPLOYEE)) return null;
  try {
    if (sessionStorage.getItem(SIGNED_OUT_KEY)) return null;
  } catch {
    /* ignore */
  }
  const prev = read();
  const s: StoredAppSession =
    prev?.employeeId === DEMO_EMPLOYEE
      ? prev
      : {
          employeeId: DEMO_EMPLOYEE,
          pin: null,
          biometric: false,
          signedInAt: new Date().toISOString(),
        };
  write(s);
  try {
    sessionStorage.setItem(UNLOCK_KEY, DEMO_EMPLOYEE);
  } catch {
    /* ignore */
  }
  return s;
}

export interface StoredAppSession {
  employeeId: string;
  pin: string | null;
  biometric: boolean;
  signedInAt: string;
}

interface AppSessionState {
  session: StoredAppSession | null;
  employee: Employee | null;
  unlocked: boolean;
  signIn: (employeeId: string) => void;
  setPin: (pin: string) => void;
  setBiometric: (on: boolean) => void;
  unlock: () => void;
  lock: () => void;
  signOut: () => void;
}

const Ctx = createContext<AppSessionState | null>(null);

function read(): StoredAppSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as StoredAppSession;
    return employeeById(s.employeeId) ? s : null;
  } catch {
    return null;
  }
}

function write(s: StoredAppSession | null) {
  try {
    if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s));
    else localStorage.removeItem(SESSION_KEY);
  } catch {
    /* ignore */
  }
}

function readUnlocked(id: string | undefined): boolean {
  if (!id) return false;
  try {
    return sessionStorage.getItem(UNLOCK_KEY) === id;
  } catch {
    return false;
  }
}

export function AppSessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<StoredAppSession | null>(() =>
    typeof window === "undefined" ? null : (demoSession() ?? read()),
  );
  const [unlocked, setUnlocked] = useState(() =>
    typeof window === "undefined" ? false : readUnlocked(read()?.employeeId),
  );

  const update = useCallback((next: StoredAppSession | null) => {
    write(next);
    setSession(next);
  }, []);

  const signIn = useCallback(
    (employeeId: string) => {
      const prev = read();
      // Keep the PIN when the same person signs in again on this device.
      update({
        employeeId,
        pin: prev?.employeeId === employeeId ? prev.pin : null,
        biometric: prev?.employeeId === employeeId ? prev.biometric : false,
        signedInAt: new Date().toISOString(),
      });
      // The demo employee goes straight in, without a PIN.
      const demo = employeeId === DEMO_EMPLOYEE;
      setUnlocked(demo);
      try {
        sessionStorage.removeItem(SIGNED_OUT_KEY);
        if (demo) sessionStorage.setItem(UNLOCK_KEY, employeeId);
        else sessionStorage.removeItem(UNLOCK_KEY);
      } catch {
        /* ignore */
      }
    },
    [update],
  );

  const unlock = useCallback(() => {
    const s = read();
    if (!s) return;
    try {
      sessionStorage.setItem(UNLOCK_KEY, s.employeeId);
    } catch {
      /* ignore */
    }
    setUnlocked(true);
  }, []);

  const lock = useCallback(() => {
    try {
      sessionStorage.removeItem(UNLOCK_KEY);
    } catch {
      /* ignore */
    }
    setUnlocked(false);
  }, []);

  const value = useMemo<AppSessionState>(
    () => ({
      session,
      employee: session ? (employeeById(session.employeeId) ?? null) : null,
      unlocked,
      signIn,
      setPin: (pin) => session && update({ ...session, pin }),
      setBiometric: (on) => session && update({ ...session, biometric: on }),
      unlock,
      lock,
      signOut: () => {
        try {
          sessionStorage.setItem(SIGNED_OUT_KEY, "1");
        } catch {
          /* ignore */
        }
        update(null);
        lock();
      },
    }),
    [session, unlocked, signIn, update, unlock, lock],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAppSession(): AppSessionState {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useAppSession must be used inside the /app layout");
  return ctx;
}

/** The signed-in employee. Only call inside screens behind the PIN. */
export function useMe(): Employee {
  const { employee } = useAppSession();
  if (!employee) throw new Error("No app session");
  return employee;
}
