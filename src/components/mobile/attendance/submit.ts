import { useCallback, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useMe } from "@/lib/app/session";
import { invalidate } from "@/lib/use-api";
import { submitPunch, type ClockError } from "@/lib/api/app-attendance";
import { haptic } from "@/components/mobile/haptics";
import type { FlowError } from "./error-sheet";
import { getFlow, updateFlow } from "./flow";

const KNOWN: ClockError[] = [
  "tooEarly",
  "tooLate",
  "outClosed",
  "dayOff",
  "onLeave",
  "alreadyDone",
  "noteRequired",
];

/**
 * Sends the punch in the current flow and goes straight to the result: no
 * in-between "checking" screen. On failure the error is returned for the
 * calling screen's sheet.
 */
export function usePunchSubmit() {
  const me = useMe();
  const navigate = useNavigate();
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<FlowError | null>(null);

  const send = useCallback(async () => {
    const flow = getFlow();
    if (!flow || sending) return;
    setSending(true);
    try {
      const result = await submitPunch({
        employeeId: me.id,
        kind: flow.kind,
        location: flow.location,
        selfie: flow.selfie?.blob ?? null,
        note: flow.note,
        dark: flow.selfie?.dark ?? false,
        overtime: flow.overtime ?? undefined,
      });
      updateFlow({ result });
      invalidate();
      navigate({ to: "/app/kehadiran/hasil", replace: true });
    } catch (e: unknown) {
      haptic("error");
      const msg = e instanceof Error ? e.message : "";
      setError((KNOWN as string[]).includes(msg) ? (msg as FlowError) : "generic");
      setSending(false);
    }
  }, [me.id, navigate, sending]);

  return { send, sending, error, clearError: () => setError(null) };
}
