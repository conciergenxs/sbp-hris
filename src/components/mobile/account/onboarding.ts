/** Onboarding task metadata for the app (J1–J3). */
import {
  BookOpenCheck,
  ClipboardList,
  FileSignature,
  IdCard,
  Landmark,
  Receipt,
  UserCheck,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { TFn } from "@/lib/app/i18n";
import type { JoinerTaskKind } from "@/lib/api/app-account";
import type { TileTone } from "@/components/mobile/icon-tile";
import { tOr } from "@/components/mobile/account/text";

export const JOINER_TASK: Record<
  JoinerTaskKind,
  { icon: LucideIcon; tone: TileTone; upload: boolean }
> = {
  ktp: { icon: IdCard, tone: "blue", upload: true },
  kk: { icon: Users, tone: "blue", upload: true },
  npwp: { icon: Receipt, tone: "amber", upload: true },
  bank: { icon: Landmark, tone: "slate", upload: true },
  regulations: { icon: BookOpenCheck, tone: "plum", upload: false },
  profile: { icon: UserCheck, tone: "teal", upload: false },
  form: { icon: ClipboardList, tone: "violet", upload: false },
};

export const CONTRACT_ICON = FileSignature;

export function isJoinerKind(s: string): s is JoinerTaskKind {
  return s in JOINER_TASK;
}

/** HR's onboarding task titles are stored in English; translate the known ones. */
export function taskTitle(title: string, t: TFn): string {
  const sign = title.match(/^Sign employment agreement \((PKWTT?)\)$/);
  if (sign) return t("onb.hr.sign", { type: sign[1]! });
  return tOr(t, `onb.hr.${title}`, title);
}
