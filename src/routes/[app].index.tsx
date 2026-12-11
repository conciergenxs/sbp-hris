import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useApi, invalidate } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { appNow } from "@/lib/app/clock";
import {
  getTodayCard,
  isManager,
  listAnnouncements,
  myApprovals,
  myRequests,
  teamToday,
} from "@/lib/api/app";
import { employeeTimeOffBalances } from "@/lib/api/time";
import { employeePayslips, nextPayday } from "@/lib/api/payroll";
import { employeeById } from "@/mocks/data/employees";
import { parseYmd, today } from "@/mocks/dates";
import {
  AppLink,
  Avatar,
  Screen,
  ScreenBody,
  SectionTitle,
  Skeleton,
  haptic,
} from "@/components/mobile";
import {
  AttendanceBackdrop,
  AttendanceBlock,
  AttendanceBlockSkeleton,
} from "@/components/mobile/attendance-block";
import { AllMenuSheet } from "@/components/mobile/all-menu-sheet";
import { RejectedAttendanceBanner } from "@/components/mobile/attendance/rejected-banner";
import { IllustratedTile, type IllustratedKey } from "@/components/mobile/illustrated-icons";
import { AnnouncementList, AnnouncementRow } from "@/components/mobile/account/announcement";
import { useReadAnnouncements } from "@/components/mobile/account/prefs";
import { annualFigures } from "@/components/mobile/requests/leave";

export const Route = createFileRoute("/app/")({
  component: Home,
});

function greetingKey(d = appNow()) {
  const h = d.getHours();
  if (h < 4) return "home.night";
  if (h < 11) return "home.morning";
  if (h < 15) return "home.afternoon";
  if (h < 18) return "home.evening";
  return "home.night";
}

/**
 * Beranda. A dark top holds only today's attendance (the shared
 * AttendanceBlock); a white sheet rises over it with the quick actions,
 * "Untuk Anda" (four cards) and announcements.
 */
function Home() {
  const me = useMe();
  const manager = useMemo(() => isManager(me.id), [me.id]);
  const today = useApi(() => getTodayCard(me.id), [me.id]);

  return (
    <Screen
      statusBar="light"
      background="surface"
      bleed
      onRefresh={async () => {
        invalidate();
        await today.reload();
      }}
    >
      <div className="relative overflow-hidden bg-[#1f0b1d] pb-12">
        <AttendanceBackdrop />
        <HomeHeader />
        <div className="relative mt-7 px-5">
          {today.data ? <AttendanceBlock card={today.data} /> : <AttendanceBlockSkeleton />}
        </div>
      </div>
      <div className="relative -mt-6 rounded-t-[28px] bg-app-surface">
        <ScreenBody className="gap-9 px-4 pt-6">
          <RejectedAttendanceBanner />
          <QuickActions />
          <ForYou manager={manager} />
          <Announcements />
        </ScreenBody>
      </div>
    </Screen>
  );
}

// ── Backdrop and header ─────────────────────────────────────────────────────

function HomeHeader() {
  const me = useMe();
  const { t } = useT();
  return (
    <header className="relative px-5 pt-[calc(max(var(--app-sat),12px)+10px)]">
      <AppLink
        to="/app/akun"
        aria-label={t("home.profile")}
        className="app-press inline-flex max-w-full items-center gap-2.5 rounded-full pr-2"
      >
        <Avatar employee={me} size={36} className="ring-2 ring-white/20" />
        <span className="min-w-0 leading-tight">
          <span className="block text-[12px] font-medium text-white/55">{t(greetingKey())}</span>
          <span className="block truncate text-[15px] font-bold text-white">{me.fullName}</span>
        </span>
      </AppLink>
    </header>
  );
}

// ── Quick actions ───────────────────────────────────────────────────────────

function QuickActions() {
  const { t } = useT();
  const [all, setAll] = useState(false);
  const items: { key: IllustratedKey; to?: string }[] = [
    { key: "leave", to: "/app/cuti" },
    { key: "overtime", to: "/app/lembur" },
    { key: "reimburse", to: "/app/reimburse" },
    { key: "payslip", to: "/app/slip-gaji" },
    { key: "loan", to: "/app/pinjaman" },
    { key: "colleagues", to: "/app/org/rekan-kerja" },
    { key: "correction", to: "/app/kehadiran/koreksi" },
    // "Semua" opens every shortcut in a sheet rather than a new page.
    { key: "all" },
  ];
  const cls =
    "app-press flex min-w-0 flex-col items-center gap-2 rounded-[20px] py-1 outline-none focus-visible:ring-4 focus-visible:ring-app-magenta/20";
  return (
    <>
      <div className="grid grid-cols-4 gap-x-1 gap-y-5">
        {items.map((i) => {
          const inner = (
            <>
              <IllustratedTile name={i.key} size={60} />
              <span className="w-full truncate text-center text-[14px] leading-[18px] font-medium text-app-ink">
                {t(`home.quick.${i.key}`)}
              </span>
            </>
          );
          return i.to ? (
            <AppLink key={i.key} to={i.to} className={cls}>
              {inner}
            </AppLink>
          ) : (
            <button
              key={i.key}
              type="button"
              className={cls}
              onClick={() => {
                haptic();
                setAll(true);
              }}
            >
              {inner}
            </button>
          );
        })}
      </div>
      <AllMenuSheet open={all} onOpenChange={setAll} />
    </>
  );
}

// ── Untuk Anda ──────────────────────────────────────────────────────────────

interface Card {
  key: string;
  to: string;
  label: string;
  icon: IllustratedKey;
  value: string;
  unit?: string;
  note: ReactNode;
  noteTone?: "warn" | "brand";
}

/**
 * Ringkasan (/board/ringkasan-3: B's payday card, A's cards). On top, a plum
 * card like OVO Cash: the next payday, with the latest payslip as a white
 * chip. Below, white cards with an illustrated icon, one number and one line.
 * Employees: their requests and leave. Managers: team requests, who's in,
 * leave and their own requests.
 */
function ForYou({ manager }: { manager: boolean }) {
  const me = useMe();
  const { t } = useT();
  const f = useFmt();
  const mine = useApi(() => myRequests(me.id, { pendingOnly: true }), [me.id]);
  const balances = useApi(() => employeeTimeOffBalances(me.id), [me.id]);
  const slips = useApi(() => employeePayslips(me.id), [me.id]);
  const payday = useApi(() => nextPayday(), []);
  const approvals = useApi(
    () => (manager ? myApprovals(me.id) : Promise.resolve(null)),
    [me.id, manager],
  );
  const team = useApi(() => (manager ? teamToday(me.id) : Promise.resolve(null)), [me.id, manager]);

  const annual = balances.data?.annual;
  const latest = slips.data?.find((p) => p.published);

  const leave: Card | null = annual
    ? (() => {
        // Only days over the carry-forward limit are lost on 31 December.
        const fig = annualFigures(annual);
        const expiresSoon =
          (parseYmd(annual.expiresOn).getTime() - today().getTime()) / 86_400_000 <= 60 &&
          fig.expiring > 0;
        return {
          key: "leave",
          to: "/app/cuti",
          label: t("home.leave"),
          icon: "leave",
          value: f.num(fig.available, 1),
          unit: t("home.leaveUnit"),
          note:
            annual.pending > 0
              ? t("home.leavePending", { n: f.num(annual.pending, 1) })
              : expiresSoon
                ? t("home.leaveExpires", { date: f.dayMonth(annual.expiresOn) })
                : t("home.leaveOf", { n: annual.entitlement }),
          noteTone: annual.pending === 0 && expiresSoon ? "warn" : undefined,
        };
      })()
    : null;

  const n = mine.data?.length ?? 0;
  const requests: Card | null = mine.data
    ? {
        key: "requests",
        to: "/app/kotak-masuk?tab=pengajuan",
        label: t("home.fy.requests"),
        icon: "requests",
        value: String(n),
        note: n ? t("home.fy.waiting") : t("home.fy.noneWaiting"),
      }
    : null;

  let cards: (Card | null)[];
  if (manager) {
    const waiting = approvals.data?.length ?? 0;
    const people = [...new Set((approvals.data ?? []).map((i) => i.employeeId))]
      .map((id) => employeeById(id))
      .filter((e): e is NonNullable<typeof e> => !!e)
      .slice(0, 3);
    const inToday = team.data ? team.data.counts.present + team.data.counts.late : 0;
    cards = [
      approvals.data
        ? {
            key: "approvals",
            to: "/app/persetujuan",
            label: t("home.fy.team"),
            icon: "team",
            value: String(waiting),
            note:
              waiting > 0 ? (
                <span className="flex items-center justify-between gap-2">
                  <span className="flex -space-x-1.5">
                    {people.map((p) => (
                      <Avatar key={p.id} employee={p} size={22} ring />
                    ))}
                  </span>
                  <span className="flex items-center gap-0.5 font-semibold text-app-magenta">
                    {t("home.review")}
                    <ChevronRight size={15} strokeWidth={2.4} />
                  </span>
                </span>
              ) : (
                t("home.fy.noneWaiting")
              ),
          }
        : null,
      team.data
        ? {
            key: "team",
            to: "/app/tim",
            label: t("home.fy.present"),
            icon: "schedule",
            value: String(inToday),
            unit: `/${team.data.total}`,
            note: team.data.counts.late
              ? t("home.fy.late", { n: team.data.counts.late })
              : t("home.fy.allOnTime"),
            noteTone: team.data.counts.late ? "warn" : undefined,
          }
        : null,
      leave,
      requests,
    ];
  } else {
    cards = [requests, leave];
  }

  return (
    <section>
      <SectionTitle title={t("home.forYou")} />
      <div className="flex flex-col gap-3">
        {payday.data && slips.data ? (
          <PaydayCard
            date={payday.data.date}
            daysUntil={payday.data.daysUntil}
            slipMonth={latest ? f.monthsShort[Number(latest.month.slice(5, 7)) - 1] : undefined}
          />
        ) : (
          <Skeleton className="h-[150px] rounded-[24px]" />
        )}
        <div className="grid grid-cols-2 gap-3">
          {cards.map((card, i) =>
            card ? (
              <SummaryCard key={card.key} card={card} />
            ) : (
              <Skeleton key={i} className="h-[148px] rounded-[22px]" />
            ),
          )}
        </div>
      </div>
    </section>
  );
}

/** The plum card: next payday, and the latest payslip as a chip. */
function PaydayCard({
  date,
  daysUntil,
  slipMonth,
}: {
  date: string;
  daysUntil: number;
  slipMonth?: string;
}) {
  const { t } = useT();
  const f = useFmt();
  return (
    <AppLink
      to="/app/slip-gaji"
      className="app-press relative block overflow-hidden rounded-[24px] p-5 text-white shadow-[0_18px_34px_-20px_rgb(101_39_97/0.9)] outline-none focus-visible:ring-4 focus-visible:ring-app-magenta/20"
      style={{
        background: [
          "radial-gradient(90% 120% at 100% 0%, rgb(236 74 166 / 0.55) 0%, transparent 60%)",
          "radial-gradient(80% 100% at 0% 100%, rgb(255 181 71 / 0.25) 0%, transparent 60%)",
          "linear-gradient(135deg, #7a2f75, #4a1745)",
        ].join(","),
      }}
    >
      <img
        src="/brand/sbp-mark.png"
        alt=""
        aria-hidden
        className="pointer-events-none absolute -right-6 -bottom-8 w-[130px] rotate-[-8deg] opacity-[0.12] mix-blend-screen"
      />
      <p className="relative text-[14px] font-semibold text-white/75">{t("home.payday")}</p>
      <p className="relative mt-1 text-[28px] leading-8 font-bold tracking-[-0.03em]">
        {f.weekday(date)}, {f.dayMonth(date)}
      </p>
      <div className="relative mt-4 flex items-center justify-between gap-3">
        <span className="text-[14px] font-medium text-white/75">
          {t("home.paydayIn", { n: daysUntil })}
        </span>
        {slipMonth && (
          <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-white py-1.5 pr-2.5 pl-1.5 text-[14px] font-bold text-app-ink">
            <IllustratedTile name="payslip" size={24} />
            {t("home.payslipChip", { m: slipMonth })}
            <ChevronRight size={16} className="text-app-ink-3" />
          </span>
        )}
      </div>
    </AppLink>
  );
}

/** A white card: illustrated icon and label on top, one number and one line below. */
function SummaryCard({ card }: { card: Card }) {
  return (
    <AppLink
      to={card.to}
      className="app-press flex h-[148px] min-w-0 flex-col rounded-[22px] bg-app-surface p-4 shadow-[0_8px_20px_-14px_rgb(42_13_39/0.25)] ring-1 ring-app-line outline-none focus-visible:ring-4 focus-visible:ring-app-magenta/20"
    >
      <div className="flex min-w-0 items-center gap-2">
        <IllustratedTile name={card.icon} size={36} />
        <span className="truncate text-[14px] font-semibold text-app-ink-2">{card.label}</span>
      </div>
      <div className="mt-auto min-w-0">
        <p className="flex items-baseline gap-1 tabular-nums">
          <span className="text-[28px] leading-8 font-bold tracking-[-0.035em] text-app-ink">
            {card.value}
          </span>
          {card.unit && (
            <span className="text-[14px] font-semibold text-app-ink-2">{card.unit}</span>
          )}
        </p>
        <div
          className={cn(
            "mt-1 truncate text-[13px] leading-[18px] font-medium",
            card.noteTone === "warn"
              ? "font-semibold text-app-warning"
              : card.noteTone === "brand"
                ? "font-semibold text-app-magenta"
                : "text-app-ink-2",
          )}
        >
          {card.note}
        </div>
      </div>
    </AppLink>
  );
}

// ── Announcements ───────────────────────────────────────────────────────────

function Announcements() {
  const me = useMe();
  const { t } = useT();
  const { data } = useApi(() => listAnnouncements(me.id), [me.id]);
  const { read } = useReadAnnouncements(me.id);
  if (data && !data.length) return null;

  return (
    <section>
      <SectionTitle
        title={t("home.announcements")}
        action={t("common.seeAll")}
        to="/app/pengumuman"
      />
      {!data ? (
        <Skeleton className="h-[480px] rounded-app-card" />
      ) : (
        <AnnouncementList>
          {data.slice(0, 3).map((a) => (
            <AnnouncementRow key={a.id} a={a} unread={!read.has(a.id)} onWhite />
          ))}
        </AnnouncementList>
      )}
    </section>
  );
}
