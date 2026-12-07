/** Non-component helpers for the Ajukan screens. */
import { useEffect, useRef, useState } from "react";
import { resolveMockFileUrl } from "@/mocks/files";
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

/** Opens a generated document (receipt, agreement, letter) in a new tab. */
export function openDoc(path: string) {
  const tab = window.open("about:blank", "_blank");
  void resolveMockFileUrl(path).then((url) => {
    if (tab) tab.location.href = url;
    else window.location.href = url;
  });
}

/** Maps a finance status to the Inbox status (for timelines). */
export function inboxStatusOf(s: string): InboxStatus {
  if (s === "Pending") return "pending";
  if (s === "Rejected") return "rejected";
  if (s === "Cancelled" || s === "Terminated") return "cancelled";
  return "approved";
}
