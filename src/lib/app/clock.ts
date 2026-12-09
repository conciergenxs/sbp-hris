/**
 * The app's clock: the demo clock the attendance data runs on
 * (`attendanceNow()`), so the status bar, the Today card and greetings always
 * agree with the data. It ticks normally from a working-hours start time.
 */
import { useEffect, useState } from "react";
import { attendanceNow } from "@/mocks/dates";

export function appNow(): Date {
  return attendanceNow();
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
