/**
 * The app's clock. The attendance data runs on `attendanceNow()`, which
 * holds at 10:30 before 10:30 so a demo in the early morning still shows a
 * working day in progress. The app shows the same time everywhere (status
 * bar, Today card, greetings): real time, shifted by that offset once at
 * load, so it ticks normally and always agrees with the data.
 */
import { useEffect, useState } from "react";
import { attendanceNow } from "@/mocks/dates";

const OFFSET = attendanceNow().getTime() - Date.now();

export function appNow(): Date {
  return new Date(Date.now() + OFFSET);
}

/** Re-renders every `intervalMs` with the app time. */
export function useAppNow(intervalMs = 1000): Date {
  const [now, setNow] = useState(appNow);
  useEffect(() => {
    const id = window.setInterval(() => setNow(appNow()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}
