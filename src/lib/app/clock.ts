/**
 * The app's clock: the demo clock (`demoNow()`), so the status bar, the Today
 * card, greetings and the presenter's punches always agree. It ticks
 * normally from a working-hours start time.
 */
import { useEffect, useState } from "react";
import { demoNow } from "@/mocks/dates";

export function appNow(): Date {
  return demoNow();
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
