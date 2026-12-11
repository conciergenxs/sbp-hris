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
import type { IllustratedKey } from "@/components/mobile/illustrated-icons";
import type { InboxCategory, InboxItem } from "@/mocks/inbox";

export interface RequestType {
  key: string;
  icon: LucideIcon;
  /** Full-colour icon (see illustrated-icons.tsx); `icon` stays for small inline glyphs. */
  art: IllustratedKey;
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
  { key: "leave", icon: TreePalm, art: "leave", tone: "blue", to: "/app/cuti/baru", group: "main" },
  {
    key: "overtime",
    icon: Timer,
    art: "overtime",
    tone: "violet",
    to: "/app/lembur/baru",
    group: "main",
  },
  {
    key: "correction",
    icon: CalendarClock,
    art: "correction",
    tone: "orange",
    to: "/app/kehadiran/koreksi/baru",
    group: "main",
  },
  {
    key: "shift",
    icon: Repeat2,
    art: "shift",
    tone: "teal",
    to: "/app/jadwal/tukar",
    group: "main",
  },
  {
    key: "reimburse",
    icon: ReceiptText,
    art: "reimburse",
    tone: "green",
    to: "/app/reimburse/baru",
    group: "main",
  },
  {
    key: "dataChange",
    icon: UserPen,
    art: "dataChange",
    tone: "slate",
    to: "/app/profil/ubah-data",
    group: "main",
  },
  { key: "resign", icon: DoorOpen, art: "resign", tone: "rose", to: "/app/resign", group: "other" },
].map((r) => ({
  ...r,
  labelKey: `request.${r.key}`,
  hintKey: `request.${r.key}.hint`,
})) as RequestType[];

export interface CategoryMeta {
  icon: LucideIcon;
  art: IllustratedKey;
  tone: TileTone;
  /** i18n key of the short label ("Cuti", "Lembur"). */
  labelKey: string;
}

export const CATEGORY_META: Record<InboxCategory, CategoryMeta> = {
  "Time off": { icon: TreePalm, art: "leave", tone: "blue", labelKey: "request.leave" },
  Overtime: { icon: Timer, art: "overtime", tone: "violet", labelKey: "request.overtime" },
  Attendance: {
    icon: CalendarClock,
    art: "correction",
    tone: "orange",
    labelKey: "request.correction",
  },
  "Change shift": { icon: Repeat2, art: "shift", tone: "teal", labelKey: "request.shift" },
  Reimbursement: {
    icon: ReceiptText,
    art: "reimburse",
    tone: "green",
    labelKey: "request.reimburse",
  },
  "Cash advance": {
    icon: HandCoins,
    art: "cashAdvance",
    tone: "amber",
    labelKey: "request.cashAdvance",
  },
  Loan: { icon: Landmark, art: "loan", tone: "slate", labelKey: "request.loan" },
  "Employee data": {
    icon: UserPen,
    art: "dataChange",
    tone: "slate",
    labelKey: "request.dataChange",
  },
  Resignation: { icon: DoorOpen, art: "resign", tone: "rose", labelKey: "request.resign" },
  Transfer: { icon: ArrowRightLeft, art: "org", tone: "plum", labelKey: "request.transfer" },
  "Manpower planning": { icon: Users, art: "team", tone: "plum", labelKey: "request.mpp" },
  Payroll: { icon: Wallet, art: "payday", tone: "magenta", labelKey: "request.payroll" },
  Recruitment: {
    icon: BriefcaseBusiness,
    art: "colleagues",
    tone: "plum",
    labelKey: "request.recruitment",
  },
};

/** Detail screen of one of MY requests. */
export function myRequestPath(item: Pick<InboxItem, "id" | "sourceKey" | "recordId">): string {
  const id = encodeURIComponent(item.recordId);
  switch (item.sourceKey) {
    case "time-off":
      return `/app/cuti/${id}`;
    case "overtime":
      return `/app/lembur/${id}`;
    case "attendance":
      return `/app/kehadiran/koreksi/${id}`;
    case "change-shift":
      return `/app/jadwal/pengajuan/${id}`;
    case "reimbursement":
      return `/app/reimburse/${id}`;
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
