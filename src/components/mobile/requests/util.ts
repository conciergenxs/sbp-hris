/** Non-component helpers for the Ajukan screens. */
import { useEffect, useRef, useState } from "react";
import { useCanGoBack } from "@tanstack/react-router";
import type { InboxStatus } from "@/mocks/inbox";

/** Tracks the step direction for StepPane. */
export function useStepDirection(step: number): 1 | -1 {
  const prev = useRef(step);
  const [dir, setDir] = useState<1 | -1>(1);
  useEffect(() => {
    if (step !== prev.current) setDir(step > prev.current ? 1 : -1);
    prev.current = step;
  }, [step]);
  return dir;
}

/** Maps a finance status to the Inbox status (for timelines). */
export function inboxStatusOf(s: string): InboxStatus {
  if (s === "Pending") return "pending";
  if (s === "Rejected") return "rejected";
  if (s === "Cancelled" || s === "Terminated") return "cancelled";
  return "approved";
}

/**
 * Back for a guided form (`?step=`). With history, Back pops to the previous
 * step (each step is a history entry), so the Header's own back is right.
 * Opened from a deep link part-way through, it goes to the previous step
 * instead of leaving the form.
 */
export function useStepBack(
  step: number,
  first: number,
  go: (step: number, replace?: boolean) => void,
): (() => void) | undefined {
  const canGoBack = useCanGoBack();
  if (canGoBack || step <= first) return undefined;
  return () => go(step - 1, true);
}
