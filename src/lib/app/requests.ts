/**
 * One registry for every request type in the app: icon, tile tone, label
 * key and routes. The Ajukan sheet, Beranda's pending list, Kotak masuk and
 * the approval screens all read it, so a type looks the same everywhere.
 */
import {
  ArrowRightLeft,
  BriefcaseBusiness,
  CalendarClock,
  DoorOpen,
  HandCoins,
  Landmark,
  ReceiptText,
  Repeat2,
  Timer,
  TreePalm,
  UserPen,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import type { TileTone } from "@/components/mobile/icon-tile";
import type { InboxCategory, InboxItem } from "@/mocks/inbox";

export interface RequestType {
  key: string;
  icon: LucideIcon;
  tone: TileTone;
  /** i18n keys: `request.<key>` (label) and `request.<key>.hint`. */
  labelKey: string;
  hintKey: string;
  /** Route of the request form. */
  to: string;
  group: "main" | "other";
}

/** The Ajukan (+) sheet, in order of how often factory staff use them. */
export const REQUEST_TYPES: RequestType[] = [
  { key: "leave", icon: TreePalm, tone: "blue", to: "/app/cuti/baru", group: "main" },
  { key: "overtime", icon: Timer, tone: "violet", to: "/app/lembur/baru", group: "main" },
  {
    key: "correction",
    icon: CalendarClock,
    tone: "orange",
    to: "/app/kehadiran/koreksi/baru",
    group: "main",
  },
  { key: "shift", icon: Repeat2, tone: "teal", to: "/app/jadwal/tukar", group: "main" },
  { key: "reimburse", icon: ReceiptText, tone: "green", to: "/app/reimburse/baru", group: "main" },
  { key: "cashAdvance", icon: HandCoins, tone: "amber", to: "/app/kasbon/baru", group: "main" },
  { key: "dataChange", icon: UserPen, tone: "slate", to: "/app/profil/ubah-data", group: "other" },
  { key: "resign", icon: DoorOpen, tone: "rose", to: "/app/resign", group: "other" },
].map((r) => ({
  ...r,
  labelKey: `request.${r.key}`,
  hintKey: `request.${r.key}.hint`,
})) as RequestType[];

export interface CategoryMeta {
  icon: LucideIcon;
  tone: TileTone;
  /** i18n key of the short label ("Cuti", "Lembur"). */
  labelKey: string;
}

export const CATEGORY_META: Record<InboxCategory, CategoryMeta> = {
  "Time off": { icon: TreePalm, tone: "blue", labelKey: "request.leave" },
  Overtime: { icon: Timer, tone: "violet", labelKey: "request.overtime" },
  Attendance: { icon: CalendarClock, tone: "orange", labelKey: "request.correction" },
  "Change shift": { icon: Repeat2, tone: "teal", labelKey: "request.shift" },
  Reimbursement: { icon: ReceiptText, tone: "green", labelKey: "request.reimburse" },
  "Cash advance": { icon: HandCoins, tone: "amber", labelKey: "request.cashAdvance" },
  Loan: { icon: Landmark, tone: "slate", labelKey: "request.loan" },
  "Employee data": { icon: UserPen, tone: "slate", labelKey: "request.dataChange" },
  Resignation: { icon: DoorOpen, tone: "rose", labelKey: "request.resign" },
  Transfer: { icon: ArrowRightLeft, tone: "plum", labelKey: "request.transfer" },
  "Manpower planning": { icon: Users, tone: "plum", labelKey: "request.mpp" },
  Payroll: { icon: Wallet, tone: "magenta", labelKey: "request.payroll" },
  Recruitment: { icon: BriefcaseBusiness, tone: "plum", labelKey: "request.recruitment" },
};

/** Detail screen of one of MY requests. */
export function myRequestPath(item: Pick<InboxItem, "id" | "sourceKey" | "recordId">): string {
  const id = encodeURIComponent(item.recordId);
  switch (item.sourceKey) {
    case "time-off":
      return `/app/cuti/${id}`;
    case "overtime":
      return `/app/lembur/${id}`;
    case "overtime-plan":
      return `/app/lembur/ditugaskan/${id}`;
    case "attendance":
      return `/app/kehadiran/koreksi/${id}`;
    case "change-shift":
      return `/app/jadwal/pengajuan/${id}`;
    case "reimbursement":
      return `/app/reimburse/${id}`;
    case "cash-advance":
      return `/app/kasbon/${id}`;
    case "loan":
      return `/app/pinjaman/${id}`;
    case "emp-resign":
      return `/app/resign/status`;
    default:
      return `/app/kotak-masuk/${encodeURIComponent(item.id)}`;
  }
}

/** Approval detail (manager) for an inbox item. */
export function approvalPath(item: Pick<InboxItem, "id">): string {
  return `/app/persetujuan/${encodeURIComponent(item.id)}`;
}
