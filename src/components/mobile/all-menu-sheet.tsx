/**
 * "Semua": every shortcut in one sheet, in rows of four. Opened
 * from the last quick-action tile on Beranda; /app/menu shows the same list
 * as a page for deep links.
 */
import { useMemo } from "react";
import { useT } from "@/lib/app/i18n";
import { useMe } from "@/lib/app/session";
import { isManager } from "@/lib/api/app";
import { BottomSheet } from "@/components/mobile/bottom-sheet";
import { AppLink } from "@/components/mobile/app-link";
import { IllustratedTile, type IllustratedKey } from "@/components/mobile/illustrated-icons";

type Item = [key: string, art: IllustratedKey, to: string];

export const MENU_GROUPS: { key: string; manager?: boolean; items: Item[] }[] = [
  {
    key: "attendance",
    items: [
      ["clock", "clock", "/app/kehadiran/lokasi"],
      ["history", "history", "/app/kehadiran/riwayat"],
      ["correction", "correction", "/app/kehadiran/koreksi"],
    ],
  },
  {
    key: "leaveOt",
    items: [
      ["leave", "leave", "/app/cuti"],
      ["overtime", "overtime", "/app/lembur"],
      ["shift", "shift", "/app/jadwal/pengajuan"],
    ],
  },
  {
    key: "finance",
    items: [
      ["payslip", "payslip", "/app/slip-gaji"],
      ["reimburse", "reimburse", "/app/reimburse"],
      ["loan", "loan", "/app/pinjaman"],
    ],
  },
  {
    key: "company",
    items: [
      ["task", "task", "/app/tugas"],
      ["announcements", "announcements", "/app/pengumuman"],
      ["calendar", "calendar", "/app/kalender"],
      ["colleagues", "colleagues", "/app/org/rekan-kerja"],
    ],
  },
  {
    key: "manager",
    manager: true,
    items: [
      ["team", "team", "/app/tim"],
      ["approvals", "approvals", "/app/persetujuan"],
      ["teamCalendar", "teamCalendar", "/app/tim/kalender"],
    ],
  },
];

export function useMenuGroups() {
  const me = useMe();
  const manager = useMemo(() => isManager(me.id), [me.id]);
  return MENU_GROUPS.filter((g) => !g.manager || manager);
}

/**
 * Every shortcut in one even grid, four to a row, in the order of the groups
 * (attendance, time off, money, company, then the manager's): no headings.
 * Used by the sheet and the page.
 */
export function MenuGroups() {
  const { t } = useT();
  const items = useMenuGroups().flatMap((g) => g.items);
  return (
    <div className="grid grid-cols-4 gap-y-5">
      {items.map(([key, art, to]) => (
        <AppLink
          key={key}
          to={to}
          className="app-press flex min-w-0 flex-col items-center gap-2 rounded-[18px] py-1 outline-none focus-visible:ring-4 focus-visible:ring-app-magenta/20"
        >
          <IllustratedTile name={art} size={54} />
          <span className="w-full truncate text-center text-[12.5px] leading-4 font-medium tracking-[-0.02em] text-app-ink">
            {t(`menu.${key}`)}
          </span>
        </AppLink>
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
