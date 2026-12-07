/** A short vibration on devices that support it (Android Chrome). */
export function haptic(kind: "tap" | "success" | "error" = "tap") {
  try {
    const pattern = kind === "tap" ? 8 : kind === "success" ? [12, 40, 18] : [30, 40, 30];
    navigator.vibrate?.(pattern);
  } catch {
    /* ignore */
  }
}
