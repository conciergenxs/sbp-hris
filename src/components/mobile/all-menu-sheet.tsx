/**
 * "Semua": every shortcut in one sheet, grouped in rows of four. Opened
 * from the last quick-action tile on Beranda; /app/menu shows the same list
 * as a page for deep links.
 */
import { useMemo } from "react";
import {
  CalendarClock,
  CalendarDays,
  CalendarRange,
  ClipboardCheck,
  ClipboardList,
  HandCoins,
  History,
  Landmark,
  Megaphone,
  Network,
  ReceiptText,
  Repeat2,
  ScanLine,
  Timer,
  TreePalm,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { useT } from "@/lib/app/i18n";
import { useMe } from "@/lib/app/session";
import { isManager } from "@/lib/api/app";
import { BottomSheet } from "@/components/mobile/bottom-sheet";
import { QuickActionTile } from "@/components/mobile/quick-action";
import type { TileTone } from "@/components/mobile/icon-tile";

type Item = [key: string, icon: LucideIcon, tone: TileTone, to: string];

export const MENU_GROUPS: { key: string; manager?: boolean; items: Item[] }[] = [
  {
    key: "attendance",
    items: [
      ["clock", ScanLine, "magenta", "/app/kehadiran/lokasi"],
      ["history", History, "plum", "/app/kehadiran/riwayat"],
      ["correction", CalendarClock, "orange", "/app/kehadiran/koreksi"],
      ["schedule", CalendarDays, "teal", "/app/jadwal"],
    ],
  },
  {
    key: "leaveOt",
    items: [
      ["leave", TreePalm, "blue", "/app/cuti"],
      ["overtime", Timer, "violet", "/app/lembur"],
      ["assigned", ClipboardList, "violet", "/app/lembur/ditugaskan"],
      ["shift", Repeat2, "teal", "/app/jadwal/tukar"],
    ],
  },
  {
    key: "finance",
    items: [
      ["payslip", Wallet, "magenta", "/app/slip-gaji"],
      ["reimburse", ReceiptText, "green", "/app/reimburse"],
      ["cashAdvance", HandCoins, "amber", "/app/kasbon"],
      ["loan", Landmark, "slate", "/app/pinjaman"],
    ],
  },
  {
    key: "company",
    items: [
      ["announcements", Megaphone, "plum", "/app/pengumuman"],
      ["calendar", CalendarDays, "green", "/app/kalender"],
      ["colleagues", Users, "blue", "/app/org/rekan-kerja"],
      ["org", Network, "plum", "/app/org"],
    ],
  },
  {
    key: "manager",
    manager: true,
    items: [
      ["team", Users, "plum", "/app/tim"],
      ["approvals", ClipboardCheck, "magenta", "/app/persetujuan"],
      ["teamCalendar", CalendarRange, "plum", "/app/tim/kalender"],
    ],
  },
];

export function useMenuGroups() {
  const me = useMe();
  const manager = useMemo(() => isManager(me.id), [me.id]);
  return MENU_GROUPS.filter((g) => !g.manager || manager);
}

/** The groups as plain grids (no cards): used by the sheet and the page. */
export function MenuGroups() {
  const { t } = useT();
  const groups = useMenuGroups();
  return (
    <div className="flex flex-col gap-6">
      {groups.map((g) => (
        <section key={g.key}>
          <p className="mb-3 px-1 text-[13px] font-semibold text-app-ink-3">{t(`menu.${g.key}`)}</p>
          <div className="grid grid-cols-4 gap-x-1 gap-y-4">
            {g.items.map(([key, icon, tone, to]) => (
              <QuickActionTile key={key} icon={icon} tone={tone} label={t(`menu.${key}`)} to={to} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

export function AllMenuSheet({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useT();
  return (
    <BottomSheet open={open} onOpenChange={onOpenChange} title={t("menu.title")}>
      <div className="pt-1 pb-2">
        <MenuGroups />
      </div>
    </BottomSheet>
  );
}
