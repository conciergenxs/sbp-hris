import { createFileRoute } from "@tanstack/react-router";
import { useMemo } from "react";
import {
  CalendarClock,
  CalendarDays,
  CalendarRange,
  ClipboardCheck,
  FileText,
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
import {
  Header,
  QuickActionGrid,
  QuickActionTile,
  Screen,
  ScreenBody,
  SectionTitle,
  type TileTone,
} from "@/components/mobile";

export const Route = createFileRoute("/app/menu")({
  component: AllMenu,
});

type Item = [key: string, icon: LucideIcon, tone: TileTone, to: string];

const GROUPS: { key: string; manager?: boolean; items: Item[] }[] = [
  {
    key: "attendance",
    items: [
      ["clock", ScanLine, "magenta", "/app/kehadiran/scan"],
      ["history", History, "plum", "/app/kehadiran/riwayat"],
      ["correction", CalendarClock, "orange", "/app/kehadiran/koreksi"],
      ["schedule", CalendarDays, "teal", "/app/jadwal"],
      ["shift", Repeat2, "teal", "/app/jadwal/tukar"],
    ],
  },
  {
    key: "leaveOt",
    items: [
      ["leave", TreePalm, "blue", "/app/cuti"],
      ["overtime", Timer, "violet", "/app/lembur"],
      ["assigned", Timer, "violet", "/app/lembur/ditugaskan"],
    ],
  },
  {
    key: "finance",
    items: [
      ["reimburse", ReceiptText, "green", "/app/reimburse"],
      ["cashAdvance", HandCoins, "amber", "/app/kasbon"],
      ["loan", Landmark, "slate", "/app/pinjaman"],
    ],
  },
  {
    key: "pay",
    items: [
      ["payslip", Wallet, "magenta", "/app/slip-gaji"],
      ["tax", FileText, "magenta", "/app/slip-gaji/pajak"],
    ],
  },
  {
    key: "company",
    items: [
      ["announcements", Megaphone, "plum", "/app/pengumuman"],
      ["calendar", CalendarDays, "green", "/app/kalender"],
      ["colleagues", Users, "blue", "/app/org/rekan-kerja"],
      ["org", Network, "plum", "/app/org"],
      ["documents", FileText, "blue", "/app/dokumen"],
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

function AllMenu() {
  const { t } = useT();
  const me = useMe();
  const manager = useMemo(() => isManager(me.id), [me.id]);
  return (
    <Screen header={<Header title={t("menu.title")} large />}>
      <ScreenBody>
        {GROUPS.filter((g) => !g.manager || manager).map((g) => (
          <section key={g.key}>
            <SectionTitle title={t(`menu.${g.key}`)} />
            <QuickActionGrid>
              {g.items.map(([key, icon, tone, to]) => (
                <QuickActionTile
                  key={key}
                  icon={icon}
                  tone={tone}
                  label={t(`menu.${key}`)}
                  to={to}
                />
              ))}
            </QuickActionGrid>
          </section>
        ))}
      </ScreenBody>
    </Screen>
  );
}
