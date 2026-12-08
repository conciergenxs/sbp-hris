import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMemo, useState, type ReactNode } from "react";
import {
  CalendarClock,
  CalendarDays,
  Check,
  ChevronRight,
  Clock3,
  FilePenLine,
  HandCoins,
  LayoutGrid,
  LogIn,
  LogOut,
  ReceiptText,
  Timer,
  TreePalm,
  TriangleAlert,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useApi, invalidate } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { appNow, useAppNow } from "@/lib/app/clock";
import { holidayName } from "@/lib/app/describe";
import {
  getTodayCard,
  isManager,
  listAnnouncements,
  myApprovals,
  myRequests,
  teamToday,
  type Announcement,
  type TodayCard,
} from "@/lib/api/app";
import { employeeTimeOffBalances } from "@/lib/api/time";
import { employeePayslips, nextPayday } from "@/lib/api/payroll";
import { employeeById } from "@/mocks/data/employees";
import { parseYmd, today } from "@/mocks/dates";
import {
  AppLink,
  Avatar,
  BottomSheet,
  PillButton,
  QuickActionGrid,
  QuickActionTile,
  Screen,
  ScreenBody,
  SectionTitle,
  Skeleton,
  haptic,
  type TileTone,
} from "@/components/mobile";
import { TILE_TONES } from "@/components/mobile/icon-tile";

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
 * Beranda. A plum backdrop runs behind the greeting and the clock card and
 * fades into the page under the quick actions, so there is no hard edge.
 * Then: quick actions, "Untuk Anda" (four cards), announcements.
 */
function Home() {
  const me = useMe();
  const manager = useMemo(() => isManager(me.id), [me.id]);
  const today = useApi(() => getTodayCard(me.id), [me.id]);

  return (
    <Screen
      statusBar="light"
      bleed
      onRefresh={async () => {
        invalidate();
        await today.reload();
      }}
    >
      <div className="relative">
        <Backdrop />
        <HomeHeader />
        <ScreenBody className="relative gap-9 px-4 pt-6">
          <div className="flex flex-col gap-7">
            {today.data ? <ClockCard card={today.data} /> : <ClockCardSkeleton />}
            <QuickActions />
          </div>
          <ForYou manager={manager} />
          <Announcements />
        </ScreenBody>
      </div>
    </Screen>
  );
}

// ── Backdrop and header ─────────────────────────────────────────────────────

function Backdrop() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-x-0 top-0 h-[calc(var(--app-sat)+300px)] overflow-hidden"
    >
      <div className="absolute inset-0 bg-[linear-gradient(180deg,#2a0d27_0%,#3a1236_55%,#4a1744_72%,var(--color-app-canvas)_100%)]" />
      <div className="absolute -top-40 -right-24 h-[400px] w-[400px] rounded-full bg-[radial-gradient(circle,rgb(196_0_122/0.65)_0%,transparent_68%)]" />
      <div className="absolute top-[38%] -left-32 h-[320px] w-[320px] rounded-full bg-[radial-gradient(circle,rgb(243_183_25/0.16)_0%,transparent_65%)]" />
      <img
        src="/brand/sbp-mark.png"
        alt=""
        className="absolute top-[calc(var(--app-sat)-14px)] -right-[70px] w-[250px] rotate-[-8deg] opacity-[0.1] mix-blend-screen"
      />
    </div>
  );
}

function HomeHeader() {
  const me = useMe();
  const { t } = useT();
  return (
    <header className="relative px-5 pt-[calc(max(var(--app-sat),12px)+10px)]">
      <AppLink
        to="/app/akun"
        aria-label={t("home.profile")}
        className="app-press inline-flex max-w-full items-center gap-3 rounded-full pr-2"
      >
        <Avatar employee={me} size={44} className="ring-2 ring-white/25" />
        <span className="min-w-0 leading-tight">
          <span className="block text-[13px] font-medium text-white/60">{t(greetingKey())}</span>
          <span className="mt-0.5 block truncate text-[19px] font-bold tracking-[-0.01em] text-white">
            {me.fullName}
          </span>
        </span>
      </AppLink>
    </header>
  );
}

// ── Clock card ──────────────────────────────────────────────────────────────

// Frosted plum: solid enough to read as one card where the backdrop fades
// into the page behind its lower half, and the strongest block on screen.
const glassCard =
  "rounded-[28px] border border-white/12 bg-[rgb(52_16_49/0.78)] p-5 shadow-[inset_0_1px_0_rgb(255_255_255/0.12),0_24px_44px_-22px_rgb(42_13_39/0.75)] backdrop-blur-xl";

const btn =
  "app-press flex h-[52px] min-w-0 items-center justify-center gap-2 rounded-full px-3 text-[16px] whitespace-nowrap outline-none focus-visible:ring-4 focus-visible:ring-white/30";
const btnFilled =
  "bg-white font-bold text-app-magenta shadow-[0_14px_30px_-14px_rgb(196_0_122/0.95)]";
const btnQuiet = "border border-white/18 bg-white/8 font-semibold text-white active:bg-white/15";
const btnDone = "bg-white/8 font-semibold text-white/75";
const btnOff = "border border-white/10 bg-white/5 font-semibold text-white/40";

/**
 * Today at a glance: the date, a live clock, the schedule, and two equal
 * buttons, Clock in and Clock out (as in Talenta). Clock out before any
 * clock-in asks first; "Clock out anyway" records a clock-out only.
 */
function ClockCard({ card }: { card: TodayCard }) {
  const { t } = useT();
  const f = useFmt();
  const now = useAppNow(5_000);
  const navigate = useNavigate();
  const [confirm, setConfirm] = useState(false);
  const isWork = card.shift.kind === "work" && !["leave", "off", "holiday"].includes(card.state);

  const go = (to: string) => {
    haptic();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    navigate({ to: to as any });
  };

  // One quiet line under the clock, only when it tells something new.
  const note: { text: string; tone: "warn" | "muted" } | null = (() => {
    switch (card.state) {
      case "scheduled":
        return card.windowOpensAt
          ? { text: t("today.opensAt", { time: f.time(card.windowOpensAt) }), tone: "muted" }
          : null;
      case "in":
        return card.lateMinutes > 0
          ? { text: t("today.late", { time: f.durationLong(card.lateMinutes) }), tone: "warn" }
          : null;
      case "flagged":
        return { text: t("today.state.flagged"), tone: "warn" };
      case "missed":
        return { text: t("today.state.missed"), tone: "warn" };
      default:
        return null;
    }
  })();

  const dayStatus =
    card.state === "leave"
      ? (card.timeOffName ?? t("today.state.leave"))
      : card.state === "holiday"
        ? card.holidayName
          ? holidayName(card.holidayName, t)
          : t("today.state.holiday")
        : t("today.state.off");

  return (
    <div className={glassCard}>
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-[13px] font-medium text-white/60">
            {f.weekdayDate(card.date)}
          </p>
          <p className="mt-0.5 text-[40px] leading-[44px] font-bold tracking-[-0.04em] text-white tabular-nums">
            {f.time(now)}
          </p>
        </div>
        <div className="min-w-0 pb-1 text-right">
          {isWork ? (
            <>
              <p className="text-[13px] font-medium text-white/60">{t("home.schedule")}</p>
              <p className="mt-0.5 text-[16px] font-semibold whitespace-nowrap text-white tabular-nums">
                {card.shift.start} – {card.shift.end}
              </p>
            </>
          ) : (
            <p className="text-[15px] leading-5 font-semibold text-white">{dayStatus}</p>
          )}
        </div>
      </div>

      {note && (
        <p
          className={cn(
            "mt-2 flex items-center gap-2 text-[14px] font-semibold",
            note.tone === "warn" ? "text-app-amber" : "text-white/60",
          )}
        >
          <span
            className={cn(
              "h-1.5 w-1.5 rounded-full",
              note.tone === "warn" ? "bg-app-amber" : "bg-white/50",
            )}
          />
          {note.text}
        </p>
      )}

      <div className="mt-5">
        {isWork && card.state !== "missed" ? (
          <div className="grid grid-cols-2 gap-3">
            {/* Clock in */}
            {card.clockIn ? (
              <span className={cn(btn, btnDone)}>
                <Check size={18} strokeWidth={2.6} />
                {t("home.inAt", { time: f.time(card.clockIn.at) })}
              </span>
            ) : card.state === "done" ? (
              <span className={cn(btn, btnOff)}>{t("home.noIn")}</span>
            ) : (
              <button
                type="button"
                disabled={card.state === "scheduled"}
                onClick={() => go("/app/kehadiran/scan")}
                className={cn(btn, card.state === "scheduled" ? btnOff : btnFilled)}
              >
                <LogIn size={19} strokeWidth={2.3} />
                {t("today.clockIn")}
              </button>
            )}
            {/* Clock out */}
            {card.clockOut ? (
              <span className={cn(btn, btnDone)}>
                <Check size={18} strokeWidth={2.6} />
                {t("home.outAt", { time: f.time(card.clockOut.at) })}
              </span>
            ) : (
              <button
                type="button"
                disabled={card.state === "scheduled"}
                onClick={() => {
                  if (card.state === "open") {
                    haptic();
                    setConfirm(true);
                  } else go("/app/kehadiran/scan");
                }}
                className={cn(
                  btn,
                  card.state === "scheduled"
                    ? btnOff
                    : card.state === "in" || card.state === "flagged"
                      ? btnFilled
                      : btnQuiet,
                )}
              >
                <LogOut size={19} strokeWidth={2.2} />
                {t("today.clockOut")}
              </button>
            )}
          </div>
        ) : card.state === "missed" ? (
          <PillButton
            block
            variant="light"
            icon={FilePenLine}
            onClick={() => go("/app/kehadiran/koreksi/baru")}
          >
            {t("today.correction")}
          </PillButton>
        ) : (
          <PillButton block variant="glass" icon={CalendarDays} onClick={() => go("/app/jadwal")}>
            {t("today.schedule")}
          </PillButton>
        )}
      </div>

      <BottomSheet
        open={confirm}
        onOpenChange={setConfirm}
        icon={TriangleAlert}
        tone="amber"
        title={t("home.confirmOut.title")}
        description={t("home.confirmOut.body")}
        footer={
          <div className="grid grid-cols-2 gap-3">
            <PillButton block variant="secondary" onClick={() => setConfirm(false)}>
              {t("common.cancel")}
            </PillButton>
            <PillButton
              block
              onClick={() => {
                setConfirm(false);
                go("/app/kehadiran/scan?out=1");
              }}
            >
              {t("home.confirmOut.go")}
            </PillButton>
          </div>
        }
      />
    </div>
  );
}

function ClockCardSkeleton() {
  return (
    <div className={glassCard}>
      <Skeleton className="h-3.5 w-32 bg-none bg-white/12 [animation:none]" />
      <Skeleton className="mt-3 h-10 w-28 bg-none bg-white/12 [animation:none]" />
      <div className="mt-5 grid grid-cols-2 gap-3">
        <Skeleton className="h-[52px] rounded-full bg-none bg-white/12 [animation:none]" />
        <Skeleton className="h-[52px] rounded-full bg-none bg-white/12 [animation:none]" />
      </div>
    </div>
  );
}

// ── Quick actions ───────────────────────────────────────────────────────────

function QuickActions() {
  const { t } = useT();
  const items: { icon: LucideIcon; key: string; tone: TileTone; to: string }[] = [
    { icon: TreePalm, key: "leave", tone: "blue", to: "/app/cuti" },
    { icon: Timer, key: "overtime", tone: "violet", to: "/app/lembur" },
    { icon: ReceiptText, key: "reimburse", tone: "green", to: "/app/reimburse" },
    { icon: Wallet, key: "payslip", tone: "magenta", to: "/app/slip-gaji" },
    { icon: HandCoins, key: "cashAdvance", tone: "amber", to: "/app/kasbon" },
    { icon: CalendarDays, key: "schedule", tone: "teal", to: "/app/jadwal" },
    { icon: CalendarClock, key: "correction", tone: "orange", to: "/app/kehadiran/koreksi" },
    { icon: LayoutGrid, key: "all", tone: "slate", to: "/app/menu" },
  ];
  return (
    <QuickActionGrid className="rounded-none bg-transparent px-0 py-0 shadow-none">
      {items.map((i) => (
        <QuickActionTile
          key={i.key}
          icon={i.icon}
          tone={i.tone}
          label={t(`home.quick.${i.key}`)}
          to={i.to}
        />
      ))}
    </QuickActionGrid>
  );
}

// ── Untuk Anda ──────────────────────────────────────────────────────────────

interface Tile {
  key: string;
  to: string;
  label: string;
  icon: LucideIcon;
  tone: TileTone;
  value: string;
  unit?: string;
  note: ReactNode;
  noteTone?: "warn" | "brand";
  hot?: boolean;
}

/**
 * Four cards. Each says one thing: a label, one number, one line under it.
 * Employees: their requests, payday, leave, payslip. Managers: team
 * requests (highlighted while any wait), who's in, leave, payday.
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

  const leave: Tile | null = annual
    ? (() => {
        const expiresSoon =
          (parseYmd(annual.expiresOn).getTime() - today().getTime()) / 86_400_000 <= 60 &&
          annual.remaining > 0;
        return {
          key: "leave",
          to: "/app/cuti",
          label: t("home.leave"),
          icon: TreePalm,
          tone: "blue",
          value: f.num(annual.remaining, 1),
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

  const pay: Tile | null = payday.data
    ? {
        key: "payday",
        to: "/app/slip-gaji",
        label: t("home.fy.payday"),
        icon: Wallet,
        tone: "magenta",
        value: String(parseYmd(payday.data.date).getDate()),
        unit: f.monthsShort[parseYmd(payday.data.date).getMonth()],
        note: t("home.paydayIn", { n: payday.data.daysUntil }),
      }
    : null;

  let tiles: (Tile | null)[];
  if (manager) {
    const n = approvals.data?.length ?? 0;
    const people = [...new Set((approvals.data ?? []).map((i) => i.employeeId))]
      .map((id) => employeeById(id))
      .filter((e): e is NonNullable<typeof e> => !!e)
      .slice(0, 3);
    const inToday = team.data ? team.data.counts.present + team.data.counts.late : 0;
    tiles = [
      approvals.data
        ? {
            key: "approvals",
            to: "/app/persetujuan",
            label: t("home.fy.team"),
            icon: Users,
            tone: "magenta",
            value: String(n),
            hot: n > 0,
            note:
              n > 0 ? (
                <span className="flex items-center justify-between gap-2">
                  <span className="flex -space-x-1.5">
                    {people.map((p) => (
                      <Avatar key={p.id} employee={p} size={22} className="ring-2 ring-[#9a1a6f]" />
                    ))}
                  </span>
                  <span className="flex items-center gap-0.5 font-semibold text-white">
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
            icon: Clock3,
            tone: "green",
            value: String(inToday),
            unit: `/${team.data.total}`,
            note: team.data.counts.late
              ? t("home.fy.late", { n: team.data.counts.late })
              : t("home.fy.allOnTime"),
            noteTone: team.data.counts.late ? "warn" : undefined,
          }
        : null,
      leave,
      pay,
    ];
  } else {
    const n = mine.data?.length ?? 0;
    const fresh =
      latest && (today().getTime() - parseYmd(latest.paymentDate).getTime()) / 86_400_000 <= 20;
    tiles = [
      mine.data
        ? {
            key: "requests",
            to: "/app/kotak-masuk?tab=pengajuan",
            label: t("home.fy.requests"),
            icon: Clock3,
            tone: "amber",
            value: String(n),
            note: n ? t("home.fy.waiting") : t("home.fy.noneWaiting"),
          }
        : null,
      pay,
      leave,
      slips.data
        ? {
            key: "payslip",
            to: "/app/slip-gaji",
            label: t("home.payslip"),
            icon: ReceiptText,
            tone: "green",
            value: latest ? f.monthsShort[Number(latest.month.slice(5, 7)) - 1]! : "–",
            unit: latest ? latest.month.slice(0, 4) : undefined,
            note: fresh ? t("home.payslipNew") : t("home.fy.payslipOpen"),
            noteTone: fresh ? "brand" : undefined,
          }
        : null,
    ];
  }

  return (
    <section>
      <SectionTitle title={t("home.forYou")} />
      <div className="grid grid-cols-2 gap-3">
        {tiles.map((tile, i) =>
          tile ? (
            <ForYouCard key={tile.key} tile={tile} />
          ) : (
            <Skeleton key={i} className="h-[124px] rounded-[22px]" />
          ),
        )}
      </div>
    </section>
  );
}

function ForYouCard({ tile }: { tile: Tile }) {
  const hot = !!tile.hot;
  return (
    <AppLink
      to={tile.to}
      className={cn(
        "app-press flex h-[124px] min-w-0 flex-col rounded-[22px] p-4 outline-none focus-visible:ring-4 focus-visible:ring-app-magenta/20",
        hot
          ? "bg-[linear-gradient(150deg,#c4007a,#652761)] text-white shadow-[0_16px_30px_-18px_rgb(196_0_122/0.9)]"
          : "bg-app-surface text-app-ink shadow-app-card",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span
          className={cn(
            "truncate text-[14px] font-semibold",
            hot ? "text-white/85" : "text-app-ink-2",
          )}
        >
          {tile.label}
        </span>
        <span
          className={cn(
            "flex h-7 w-7 shrink-0 items-center justify-center rounded-[9px]",
            hot ? "bg-white/18 text-white" : TILE_TONES[tile.tone],
          )}
        >
          <tile.icon size={15} strokeWidth={2.2} />
        </span>
      </div>
      <p className="mt-auto flex items-baseline gap-1 tabular-nums">
        <span className="text-[28px] leading-[32px] font-bold tracking-[-0.03em]">
          {tile.value}
        </span>
        {tile.unit && (
          <span
            className={cn("text-[14px] font-semibold", hot ? "text-white/70" : "text-app-ink-2")}
          >
            {tile.unit}
          </span>
        )}
      </p>
      <div
        className={cn(
          "mt-1 truncate text-[13px] font-medium",
          hot
            ? "text-white/75"
            : tile.noteTone === "warn"
              ? "font-semibold text-app-warning"
              : tile.noteTone === "brand"
                ? "font-semibold text-app-magenta"
                : "text-app-ink-3",
        )}
      >
        {tile.note}
      </div>
    </AppLink>
  );
}

// ── Announcements ───────────────────────────────────────────────────────────

/** Cover photos per category; an announcement keeps the same one. */
const COVERS: Record<Announcement["category"], string[]> = {
  holiday: ["/attendance/places/lobby-2.jpg"],
  payroll: ["/attendance/places/office-1.jpg", "/attendance/places/office-3.jpg"],
  safety: ["/attendance/places/production-1.jpg", "/attendance/places/production-2.jpg"],
  hr: ["/attendance/places/office-2.jpg", "/attendance/places/office-3.jpg"],
  general: ["/attendance/places/canteen-1.jpg", "/attendance/places/canteen-2.jpg"],
};

function coverFor(a: Announcement) {
  const list = COVERS[a.category];
  let h = 0;
  for (const c of a.id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return list[h % list.length]!;
}

function Announcements() {
  const me = useMe();
  const { t, lang } = useT();
  const f = useFmt();
  const { data } = useApi(() => listAnnouncements(me.id), [me.id]);
  const items = data?.slice(0, 5) ?? [];
  if (data && !data.length) return null;

  return (
    <section>
      <SectionTitle
        title={t("home.announcements")}
        action={t("common.seeAll")}
        to="/app/pengumuman"
      />
      {!data ? (
        <Skeleton className="h-[204px] rounded-app-card" />
      ) : (
        <div className="app-no-scrollbar -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-2">
          {items.map((a) => (
            <AppLink
              key={a.id}
              to={`/app/pengumuman/${a.id}`}
              className="app-press w-[78%] max-w-[300px] shrink-0 snap-start overflow-hidden rounded-app-card bg-app-surface shadow-app-card outline-none"
            >
              <div className="relative h-[128px] bg-app-sunken">
                <img
                  src={coverFor(a)}
                  alt=""
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
                <span className="absolute top-3 left-3 rounded-full bg-white/90 px-2.5 py-1 text-[12px] font-bold text-app-ink backdrop-blur">
                  {t(`ann.${a.category}`)}
                </span>
              </div>
              <div className="p-4">
                <p className="truncate text-[15px] font-bold text-app-ink">{a.title[lang]}</p>
                <p className="mt-1 truncate text-[13px] text-app-ink-2">
                  {a.author}, {f.relative(a.publishedAt)}
                </p>
              </div>
            </AppLink>
          ))}
        </div>
      )}
    </section>
  );
}
