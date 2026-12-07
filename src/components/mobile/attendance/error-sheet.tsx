/**
 * The clock-in error catalogue (spec T6): each error is a sheet with one
 * sentence and one action.
 */
import { useNavigate } from "@tanstack/react-router";
import {
  CalendarCheck2,
  CalendarOff,
  CameraOff,
  Clock3,
  MapPinOff,
  QrCode,
  TimerOff,
  TreePalm,
  WifiOff,
  type LucideIcon,
} from "lucide-react";
import { useT } from "@/lib/app/i18n";
import type { ClockError } from "@/lib/api/app-attendance";
import { BottomSheet } from "@/components/mobile/bottom-sheet";
import { PillButton } from "@/components/mobile/pill-button";
import type { TileTone } from "@/components/mobile/icon-tile";

export type FlowError = ClockError | "camera" | "timeout" | "generic";

const META: Record<FlowError, { icon: LucideIcon; tone: TileTone }> = {
  notSbp: { icon: QrCode, tone: "rose" },
  expired: { icon: QrCode, tone: "rose" },
  inactive: { icon: MapPinOff, tone: "rose" },
  otherSite: { icon: MapPinOff, tone: "orange" },
  tooEarly: { icon: Clock3, tone: "amber" },
  tooLate: { icon: Clock3, tone: "orange" },
  outClosed: { icon: Clock3, tone: "orange" },
  dayOff: { icon: CalendarOff, tone: "green" },
  onLeave: { icon: TreePalm, tone: "blue" },
  alreadyDone: { icon: CalendarCheck2, tone: "plum" },
  camera: { icon: CameraOff, tone: "slate" },
  timeout: { icon: TimerOff, tone: "amber" },
  generic: { icon: WifiOff, tone: "slate" },
};

/** Errors fixed by scanning again (the sheet resumes the scanner). */
const RESCAN: FlowError[] = ["notSbp", "expired", "inactive", "otherSite"];

export function ClockErrorSheet({
  error,
  vars = {},
  onClose,
  onRetry,
}: {
  error: FlowError | null;
  vars?: Record<string, string>;
  /** Dismiss: resume scanning, or leave the flow. */
  onClose: () => void;
  /** For camera and network errors. */
  onRetry?: () => void;
}) {
  const { t } = useT();
  const navigate = useNavigate();
  const shown = error ?? "generic";
  const m = META[shown];
  const go = (to: string) => {
    onClose();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    navigate({ to: to as any, replace: true });
  };

  let primary: { label: string; onClick: () => void };
  let secondary: { label: string; onClick: () => void } | null = null;
  if (RESCAN.includes(shown) || shown === "timeout")
    primary = { label: t("err.rescan"), onClick: onClose };
  else if (shown === "tooLate" || shown === "outClosed") {
    primary = { label: t("err.correction"), onClick: () => go("/app/kehadiran/koreksi/baru") };
    secondary = { label: t("err.ok"), onClick: onClose };
  } else if (shown === "dayOff") {
    primary = { label: t("err.overtime"), onClick: () => go("/app/lembur/baru") };
    secondary = { label: t("err.ok"), onClick: onClose };
  } else if (shown === "camera" || shown === "generic") {
    primary = { label: t("common.retry"), onClick: onRetry ?? onClose };
    secondary =
      shown === "camera"
        ? { label: t("err.correction"), onClick: () => go("/app/kehadiran/koreksi/baru") }
        : null;
  } else primary = { label: t("err.ok"), onClick: onClose };

  return (
    <BottomSheet
      open={!!error}
      onOpenChange={(o) => !o && onClose()}
      icon={m.icon}
      tone={m.tone}
      title={t(`err.${shown}.title`)}
      description={t(`err.${shown}.body`, vars)}
      footer={
        <div className="flex flex-col gap-2">
          <PillButton block onClick={primary.onClick}>
            {primary.label}
          </PillButton>
          {secondary && (
            <PillButton block variant="ghost" onClick={secondary.onClick}>
              {secondary.label}
            </PillButton>
          )}
        </div>
      }
    />
  );
}
