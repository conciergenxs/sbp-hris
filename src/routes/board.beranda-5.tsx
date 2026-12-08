/**
 * Design board, round 5: the top of Beranda laid out like the reference the
 * user shared (a dark hero holding the key figure and a row of glossy
 * shortcut icons, then a light sheet rising over it). Earlier notes follow.
 *
 * Design board, round 4: the top of Beranda. In the live version the white
 * quick-actions card is the brightest block on the plum backdrop, so it wins
 * attention over the clock card. Three ways to give the clock card the lead.
 * (Round 3 notes follow.)
 *
 * Design board, round 3: refinements of A1 from /board/beranda-2.
 * Feedback: no date in the header, time and buttons in proportion, no shift
 * bar, two buttons (clock in, clock out) as in Talenta, a confirmation when
 * clocking out before clocking in, nicer quick apps, "Untuk Anda" as cards,
 * then announcements; more seamless and immersive.
 */
import { createFileRoute } from "@tanstack/react-router";
import { useLayoutEffect, useRef, type ReactNode } from "react";
import {
  BatteryFull,
  CalendarClock,
  CalendarDays,
  Check,
  ChevronRight,
  Clock3,
  HandCoins,
  HardHat,
  Home,
  Inbox,
  LayoutGrid,
  LogIn,
  LogOut,
  type LucideIcon,
  Plus,
  ReceiptText,
  Signal,
  Timer,
  TreePalm,
  TriangleAlert,
  User,
  Users,
  Wallet,
  Wifi,
} from "lucide-react";
import { cn } from "@/lib/app/cn";
import { TILE_TONES, type TileTone } from "@/components/mobile/icon-tile";
import { employeeById, employees } from "@/mocks/data/employees";
import { facePhoto } from "@/mocks/time/photos";

export const Route = createFileRoute("/board/beranda-5")({
  component: Board,
});

// ── Data ────────────────────────────────────────────────────────────────────

const DEWI = "emp-161";
const HENDRA = "emp-118";
function face(id: string) {
  const e = employeeById(id);
  return e ? facePhoto(e.id, e.gender) : "";
}
const team = () => employees.filter((e) => e.managerId === HENDRA).slice(0, 3);

const DAYS = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const MONTHS = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];
const now = new Date();
const DATE = `${DAYS[now.getDay()]}, ${now.getDate()} ${MONTHS[now.getMonth()]}`;

type Who = "dewi" | "hendra";

/** Icon colour per tone, for tiles that are white with a coloured icon. */
const TONE_INK: Record<TileTone, string> = {
  plum: "text-[#652761]",
  magenta: "text-[#c4007a]",
  amber: "text-[#b07200]",
  green: "text-[#12805c]",
  blue: "text-[#2a5db0]",
  teal: "text-[#0c7472]",
  orange: "text-[#d0560c]",
  rose: "text-[#be2848]",
  violet: "text-[#5a3ec2]",
  slate: "text-[#5d4f5b]",
  night: "text-white",
};

const TOOLS: { icon: LucideIcon; label: string; tone: TileTone }[] = [
  { icon: TreePalm, label: "Cuti", tone: "blue" },
  { icon: Timer, label: "Lembur", tone: "violet" },
  { icon: ReceiptText, label: "Reimburse", tone: "green" },
  { icon: Wallet, label: "Slip gaji", tone: "magenta" },
  { icon: HandCoins, label: "Kasbon", tone: "amber" },
  { icon: CalendarDays, label: "Jadwal", tone: "teal" },
  { icon: CalendarClock, label: "Koreksi", tone: "orange" },
  { icon: LayoutGrid, label: "Semua", tone: "slate" },
];

const NEWS = [
  {
    icon: TreePalm,
    tone: "green" as TileTone,
    tag: "Libur",
    title: "Libur Natal dan cuti bersama",
    from: "Human Capital",
    when: "kemarin",
    photo: "/attendance/places/lobby-2.jpg",
  },
  {
    icon: Wallet,
    tone: "magenta" as TileTone,
    tag: "Gaji",
    title: "Gajian Desember dimajukan ke 24 Des",
    from: "Payroll",
    when: "2 hari lalu",
    photo: "/attendance/places/office-1.jpg",
  },
  {
    icon: HardHat,
    tone: "orange" as TileTone,
    tag: "K3",
    title: "APD lengkap wajib di area plating",
    from: "K3 Factory Cikupa",
    when: "4 hari lalu",
    photo: "/attendance/places/production-2.jpg",
  },
];

interface ForYou {
  icon: LucideIcon;
  tone: TileTone;
  value: string;
  unit?: string;
  label: string;
  note?: string;
  noteTone?: string;
  hot?: boolean;
}

function forYou(who: Who): ForYou[] {
  if (who === "dewi")
    return [
      {
        icon: Clock3,
        tone: "amber",
        value: "2",
        label: "Pengajuan",
        note: "Menunggu atasan",
      },
      {
        icon: Wallet,
        tone: "magenta",
        value: "24",
        unit: "Des",
        label: "Gajian",
        note: "16 hari lagi",
      },
      {
        icon: TreePalm,
        tone: "blue",
        value: "6",
        unit: "hari",
        label: "Sisa cuti",
        note: "2 hari diajukan",
      },
      {
        icon: ReceiptText,
        tone: "green",
        value: "Nov",
        unit: "2026",
        label: "Slip gaji",
        note: "Baru terbit",
        noteTone: "font-semibold text-app-magenta",
      },
    ];
  return [
    {
      icon: Users,
      tone: "magenta",
      value: "10",
      label: "Pengajuan tim",
      note: "Tinjau",
      hot: true,
    },
    {
      icon: User,
      tone: "green",
      value: "15",
      unit: "/18",
      label: "Tim hadir",
      note: "2 terlambat",
      noteTone: "font-semibold text-app-warning",
    },
    {
      icon: TreePalm,
      tone: "blue",
      value: "4,5",
      unit: "hari",
      label: "Sisa cuti",
      note: "Hangus 31 Des",
      noteTone: "font-semibold text-app-warning",
    },
    {
      icon: Wallet,
      tone: "magenta",
      value: "24",
      unit: "Des",
      label: "Gajian",
      note: "16 hari lagi",
    },
  ];
}

// ── Board ───────────────────────────────────────────────────────────────────

function Board() {
  return (
    <div className="min-h-dvh bg-[#ece6ea] pb-24 text-app-ink">
      <div className="mx-auto max-w-[1340px] px-10 pt-14">
        <img src="/brand/sbp-logo.png" alt="SBP" className="h-8" />
        <h1 className="mt-6 text-[40px] leading-[44px] font-bold tracking-[-0.03em]">
          Bagian atas Beranda, mengikuti referensi
        </h1>
        <p className="mt-3 max-w-[760px] text-[17px] leading-[26px] text-app-ink-2">
          Area gelap memuat semua yang penting pagi ini: status, jam, dua tombol absen, dan shortcut
          berupa ikon orb mengilap. Lalu lembar terang naik dengan sudut membulat untuk Untuk Anda
          dan pengumuman. Shortcut kita ada 8, referensi hanya 4, jadi tiga cara menampungnya.
        </p>

        <Row
          letter="1"
          name="Empat ikon"
          idea="Persis referensi: empat ikon (Cuti, Lembur, Slip gaji, Semua). Reimburse, kasbon, jadwal, dan koreksi ada di Semua dan tombol +."
          render={(who) => <R who={who} mode="four" />}
        />
        <Row
          letter="2"
          name="Delapan ikon, dua baris"
          idea="Semua shortcut tetap terlihat. Area gelap lebih tinggi, lembar terang mulai lebih bawah."
          render={(who) => <R who={who} mode="eight" />}
        />
        <Row
          letter="3"
          name="Delapan ikon, digeser"
          idea="Satu baris yang bisa digeser ke samping. Setinggi opsi 1, tetapi delapan shortcut tetap ada."
          render={(who) => <R who={who} mode="scroll" />}
        />
      </div>
    </div>
  );
}

function Row({
  letter,
  name,
  idea,
  render,
}: {
  letter: string;
  name: string;
  idea: string;
  render: (who: Who) => ReactNode;
}) {
  return (
    <section className="mt-20 flex gap-12">
      <div className="w-[340px] shrink-0 pt-4">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-app-plum-deep text-[18px] font-bold text-white">
            {letter}
          </span>
          <h2 className="text-[26px] font-bold tracking-[-0.02em]">{name}</h2>
        </div>
        <p className="mt-5 text-[16px] leading-[25px] text-app-ink-2">{idea}</p>
      </div>
      <div className="flex gap-10">
        <Labeled label="Karyawan, belum clock in">{render("dewi")}</Labeled>
        <Labeled label="Manager, sudah clock in">{render("hendra")}</Labeled>
      </div>
    </section>
  );
}

function Labeled({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      {children}
      <p className="mt-4 text-center text-[14px] font-medium text-app-ink-2">{label}</p>
    </div>
  );
}

// ── Phone chrome ────────────────────────────────────────────────────────────

function Phone({
  end,
  overlay,
  children,
}: {
  end: boolean;
  overlay?: ReactNode;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!end) return;
    const go = () => ref.current && (ref.current.scrollTop = ref.current.scrollHeight);
    go();
    const t = setTimeout(go, 600);
    return () => clearTimeout(t);
  }, [end]);
  const light = !end;
  return (
    <div className="rounded-[58px] bg-[linear-gradient(145deg,#5a4a57,#1a1318_55%,#4b3d48)] p-[3px] shadow-[0_50px_80px_-40px_rgba(42,13,39,0.55)]">
      <div className="rounded-[55px] bg-black p-[11px]">
        <div className="relative isolate h-[844px] w-[390px] overflow-hidden rounded-[46px]">
          <div
            ref={ref}
            className="absolute inset-0 overflow-y-auto bg-app-canvas [scrollbar-width:none]"
          >
            {children}
            <div className="h-[112px]" />
          </div>
          {end && (
            <div className="pointer-events-none absolute inset-x-0 top-0 z-40 h-[54px] bg-app-canvas/85 backdrop-blur-xl" />
          )}
          <div
            className={cn(
              "pointer-events-none absolute inset-x-0 top-0 z-[60] flex h-[50px] items-center justify-between px-[34px] pt-[6px] text-[16px] font-semibold",
              light ? "text-white" : "text-app-ink",
            )}
          >
            <span>10:30</span>
            <span className="flex items-center gap-1.5">
              <Signal size={16} strokeWidth={2.6} />
              <Wifi size={16} strokeWidth={2.6} />
              <BatteryFull size={22} strokeWidth={2} />
            </span>
          </div>
          <div className="pointer-events-none absolute top-[11px] left-1/2 z-[60] h-[35px] w-[122px] -translate-x-1/2 rounded-full bg-black" />
          <TabBar />
          {overlay}
          <div
            className={cn(
              "pointer-events-none absolute bottom-[8px] left-1/2 z-[60] h-[5px] w-[134px] -translate-x-1/2 rounded-full",
              overlay ? "bg-white/80" : "bg-app-ink",
            )}
          />
        </div>
      </div>
    </div>
  );
}

function TabBar() {
  const tabs = [
    { icon: Home, label: "Beranda", on: true },
    { icon: Clock3, label: "Kehadiran" },
    null,
    { icon: Inbox, label: "Inbox", badge: 4 },
    { icon: User, label: "Akun" },
  ];
  return (
    <div className="absolute inset-x-0 bottom-0 z-40 flex h-[88px] items-start border-t border-app-line/70 bg-white/85 px-3 pt-2.5 backdrop-blur-xl">
      {tabs.map((t, i) =>
        t ? (
          <div key={t.label} className="flex flex-1 flex-col items-center gap-1">
            <span className="relative">
              <t.icon
                size={24}
                strokeWidth={t.on ? 2.3 : 1.9}
                className={t.on ? "text-app-plum" : "text-app-ink-3"}
              />
              {t.badge ? (
                <span className="absolute -top-1.5 -right-2.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-app-magenta px-1 text-[11px] font-bold text-white">
                  {t.badge}
                </span>
              ) : null}
            </span>
            <span
              className={cn("text-[11px] font-semibold", t.on ? "text-app-plum" : "text-app-ink-3")}
            >
              {t.label}
            </span>
          </div>
        ) : (
          <div key={i} className="flex flex-1 justify-center">
            <span className="-mt-1 flex h-[52px] w-[52px] items-center justify-center rounded-full bg-app-magenta text-white shadow-app-fab">
              <Plus size={26} strokeWidth={2.4} />
            </span>
          </div>
        ),
      )}
    </div>
  );
}

// ── Shared parts ────────────────────────────────────────────────────────────

function Face({ id, size, className }: { id: string; size: number; className?: string }) {
  return (
    <img
      src={face(id)}
      alt=""
      style={{ width: size, height: size }}
      className={cn("shrink-0 rounded-full object-cover", className)}
    />
  );
}

/**
 * Plum backdrop that melts into the page: deep plum at the top, magenta glow,
 * the SBP butterfly as a faint watermark, and a long fade to the canvas so
 * there is no hard edge where the page starts.
 */
function Backdrop({ height }: { height: number }) {
  return (
    <div
      className="pointer-events-none absolute inset-x-0 top-0 overflow-hidden"
      style={{ height }}
    >
      <div className="absolute inset-0 bg-[linear-gradient(180deg,#2a0d27_0%,#3a1236_45%,#5b1d55_70%,#f5f1f4_100%)]" />
      <div className="absolute -top-40 -right-24 h-[400px] w-[400px] rounded-full bg-[radial-gradient(circle,rgba(196,0,122,0.65)_0%,transparent_68%)]" />
      <div className="absolute top-[38%] -left-32 h-[320px] w-[320px] rounded-full bg-[radial-gradient(circle,rgba(243,183,25,0.16)_0%,transparent_65%)]" />
      <img
        src="/brand/sbp-mark.png"
        alt=""
        className="absolute top-[36px] -right-[70px] w-[250px] rotate-[-8deg] opacity-[0.10] mix-blend-screen"
      />
    </div>
  );
}

function Header({ who }: { who: Who }) {
  return (
    <div className="relative flex items-center gap-3">
      <Face id={who === "dewi" ? DEWI : HENDRA} size={44} className="ring-2 ring-white/25" />
      <div className="min-w-0 leading-tight">
        <p className="text-[13px] font-medium text-white/60">Selamat pagi</p>
        <p className="mt-0.5 truncate text-[19px] font-bold tracking-[-0.01em] text-white">
          {who === "dewi" ? "Dewi Nugroho" : "Hendra Saputra"}
        </p>
      </div>
    </div>
  );
}

/**
 * Clock in / Clock out, equal width. Before clock-in, Clock in is the filled
 * one; after, Clock in shows the time it was done and Clock out fills.
 */
function ClockButtons({ who, surface }: { who: Who; surface: "dark" | "light" }) {
  const done = who === "hendra";
  const base = "flex h-[52px] items-center justify-center gap-2 rounded-full text-[16px] font-bold";
  const filled =
    surface === "dark"
      ? "bg-white text-app-magenta shadow-[0_14px_30px_-14px_rgba(196,0,122,0.95)]"
      : "bg-app-magenta text-white shadow-app-fab";
  const quiet =
    surface === "dark"
      ? "border border-white/18 bg-white/8 text-white font-semibold"
      : "border border-app-line bg-white text-app-ink font-semibold";
  const doneCls =
    surface === "dark"
      ? "bg-white/8 text-white/75 font-semibold"
      : "bg-app-success-tint text-app-success font-semibold";
  return (
    <div className="grid grid-cols-2 gap-3">
      {done ? (
        <span className={cn(base, doneCls)}>
          <Check size={18} strokeWidth={2.6} />
          Masuk 07:24
        </span>
      ) : (
        <span className={cn(base, filled)}>
          <LogIn size={19} strokeWidth={2.3} />
          Clock in
        </span>
      )}
      <span className={cn(base, done ? filled : quiet)}>
        <LogOut size={19} strokeWidth={2.2} />
        Clock out
      </span>
    </div>
  );
}

function Section({
  title,
  more,
  children,
}: {
  title: string;
  more?: boolean;
  children: ReactNode;
}) {
  return (
    <div>
      <div className="mb-3 flex items-center justify-between px-1">
        <p className="text-[18px] font-bold tracking-[-0.015em]">{title}</p>
        {more && <span className="text-[14px] font-semibold text-app-magenta">Lihat semua</span>}
      </div>
      {children}
    </div>
  );
}

/** Tinted squircle with a top highlight and a hairline in its own colour. */
function ToolsTinted() {
  return (
    <div className="grid grid-cols-4 gap-x-1 gap-y-4">
      {TOOLS.map((t) => (
        <div key={t.label} className="flex flex-col items-center gap-2">
          <span
            className={cn(
              "flex h-[56px] w-[56px] items-center justify-center rounded-[19px] shadow-[inset_0_1px_0_rgba(255,255,255,0.9),inset_0_0_0_1px_rgba(42,13,39,0.04)]",
              TILE_TONES[t.tone],
            )}
          >
            <t.icon size={24} strokeWidth={2} />
          </span>
          <span className="text-[12.5px] font-semibold text-app-ink">{t.label}</span>
        </div>
      ))}
    </div>
  );
}

/** White squircles with a coloured icon, straight on the page. */
function ToolsWhite() {
  return (
    <div className="grid grid-cols-4 gap-x-1 gap-y-4">
      {TOOLS.map((t) => (
        <div key={t.label} className="flex flex-col items-center gap-2">
          <span
            className={cn(
              "flex h-[58px] w-[58px] items-center justify-center rounded-[20px] bg-white shadow-[0_1px_2px_rgba(42,13,39,0.05),0_10px_22px_-12px_rgba(42,13,39,0.22)]",
              TONE_INK[t.tone],
            )}
          >
            <t.icon size={25} strokeWidth={2} />
          </span>
          <span className="text-[12.5px] font-semibold text-app-ink">{t.label}</span>
        </div>
      ))}
    </div>
  );
}

function ForYouCard({ c, wide }: { c: ForYou; wide?: boolean }) {
  const hot = !!c.hot;
  return (
    <div
      className={cn(
        "flex h-[124px] shrink-0 flex-col rounded-[22px] p-4",
        wide ? "w-full" : "w-[156px] snap-start",
        hot
          ? "bg-[linear-gradient(150deg,#c4007a,#652761)] text-white shadow-[0_16px_30px_-18px_rgba(196,0,122,0.9)]"
          : "bg-white shadow-app-card",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span
          className={cn(
            "truncate text-[14px] font-semibold",
            hot ? "text-white/85" : "text-app-ink-2",
          )}
        >
          {c.label}
        </span>
        <span
          className={cn(
            "flex h-7 w-7 shrink-0 items-center justify-center rounded-[9px]",
            hot ? "bg-white/18 text-white" : TILE_TONES[c.tone],
          )}
        >
          <c.icon size={15} strokeWidth={2.2} />
        </span>
      </div>
      <p className="mt-auto flex items-baseline gap-1 tabular-nums">
        <span className="text-[28px] leading-[32px] font-bold tracking-[-0.03em]">{c.value}</span>
        {c.unit && (
          <span
            className={cn("text-[14px] font-semibold", hot ? "text-white/70" : "text-app-ink-2")}
          >
            {c.unit}
          </span>
        )}
      </p>
      <div
        className={cn(
          "mt-1 truncate text-[13px] font-medium",
          hot ? "text-white/75" : (c.noteTone ?? "text-app-ink-3"),
        )}
      >
        {hot ? (
          <span className="flex items-center justify-between">
            <span className="flex -space-x-1.5">
              {team().map((e) => (
                <Face key={e.id} id={e.id} size={22} className="ring-2 ring-[#9a1a6f]" />
              ))}
            </span>
            <span className="font-semibold text-white">Tinjau ›</span>
          </span>
        ) : (
          c.note
        )}
      </div>
    </div>
  );
}

function ForYouRow({ who }: { who: Who }) {
  return (
    <Section title="Untuk Anda">
      <div className="-mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pt-0.5 pb-2 [scrollbar-width:none]">
        {forYou(who).map((c) => (
          <ForYouCard key={c.label} c={c} />
        ))}
      </div>
    </Section>
  );
}

function ForYouGrid({ who }: { who: Who }) {
  return (
    <Section title="Untuk Anda">
      <div className="grid grid-cols-2 gap-3">
        {forYou(who).map((c) => (
          <ForYouCard key={c.label} c={c} wide />
        ))}
      </div>
    </Section>
  );
}

function NewsCards() {
  return (
    <Section title="Pengumuman" more>
      <div className="-mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none]">
        {NEWS.map((n) => (
          <div
            key={n.title}
            className="w-[272px] shrink-0 snap-start overflow-hidden rounded-[24px] bg-white shadow-app-card"
          >
            <div className="relative h-[132px]">
              <img src={n.photo} alt="" className="h-full w-full object-cover" />
              <span className="absolute top-3 left-3 rounded-full bg-white/90 px-2.5 py-1 text-[12px] font-bold text-app-ink backdrop-blur">
                {n.tag}
              </span>
            </div>
            <div className="p-4">
              <p className="truncate text-[15px] font-bold">{n.title}</p>
              <p className="mt-1 text-[13px] text-app-ink-2">
                {n.from}, {n.when}
              </p>
            </div>
          </div>
        ))}
      </div>
    </Section>
  );
}

function NewsFeatured() {
  const [top, ...rest] = NEWS;
  return (
    <Section title="Pengumuman" more>
      <div className="relative h-[196px] overflow-hidden rounded-[24px] shadow-app-card">
        <img src={top!.photo} alt="" className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(42,13,39,0)_25%,rgba(42,13,39,0.88))]" />
        <span className="absolute top-3 left-3 rounded-full bg-white/90 px-2.5 py-1 text-[12px] font-bold text-app-ink">
          {top!.tag}
        </span>
        <div className="absolute inset-x-4 bottom-4 text-white">
          <p className="text-[18px] leading-[23px] font-bold">{top!.title}</p>
          <p className="mt-1 text-[13px] text-white/70">
            {top!.from}, {top!.when}
          </p>
        </div>
      </div>
      <div className="mt-3 overflow-hidden rounded-[24px] bg-white shadow-app-card">
        {rest.map((n, i) => (
          <div key={n.title} className="flex items-center gap-3 pl-4">
            <span
              className={cn(
                "flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px]",
                TILE_TONES[n.tone],
              )}
            >
              <n.icon size={19} />
            </span>
            <div
              className={cn(
                "flex min-h-[64px] min-w-0 flex-1 items-center gap-2 py-3 pr-4",
                i > 0 && "border-t border-app-line",
              )}
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-semibold">{n.title}</p>
                <p className="mt-0.5 truncate text-[13px] text-app-ink-2">
                  {n.from}, {n.when}
                </p>
              </div>
              <ChevronRight size={18} className="shrink-0 text-app-ink-3" />
            </div>
          </div>
        ))}
      </div>
    </Section>
  );
}

// ── Hero, reference layout ──────────────────────────────────────────────────

/** Glossy orb colours per tone: highlight, body. */
const ORB: Record<TileTone, [string, string]> = {
  plum: ["#c77fc0", "#652761"],
  magenta: ["#ff86c8", "#c4007a"],
  amber: ["#ffd86e", "#c98a00"],
  green: ["#86e3b9", "#12805c"],
  blue: ["#9dbdff", "#2a5db0"],
  teal: ["#86e0da", "#0c7472"],
  orange: ["#ffb582", "#d0560c"],
  rose: ["#ff9fb2", "#be2848"],
  violet: ["#c3b3ff", "#5a3ec2"],
  slate: ["#e4dbe3", "#6d5f6b"],
  night: ["#6b3a66", "#2a0d27"],
};

function Orb({ icon: Icon, tone }: { icon: LucideIcon; tone: TileTone }) {
  const [hi, body] = ORB[tone];
  return (
    <span
      className="flex h-[38px] w-[38px] items-center justify-center rounded-full"
      style={{
        background: `radial-gradient(circle at 32% 26%, #ffffff 0%, ${hi} 24%, ${body} 80%)`,
        boxShadow: `inset 0 -3px 6px rgba(0,0,0,0.22), 0 8px 16px -8px ${body}`,
      }}
    >
      <Icon
        size={18}
        strokeWidth={2.3}
        className="text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.25)]"
      />
    </span>
  );
}

function OrbTile({ t }: { t: (typeof TOOLS)[number] }) {
  return (
    <div className="flex w-[72px] shrink-0 flex-col items-center gap-2">
      <span className="flex h-[62px] w-[62px] items-center justify-center rounded-[20px] border border-white/10 bg-white/[0.07] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
        <Orb icon={t.icon} tone={t.tone} />
      </span>
      <span className="text-[12px] font-semibold text-white/80">{t.label}</span>
    </div>
  );
}

const FOUR = [TOOLS[0]!, TOOLS[1]!, TOOLS[3]!, TOOLS[7]!];

function Status({ who }: { who: Who }) {
  return who === "dewi" ? (
    <span className="flex h-8 items-center gap-1.5 rounded-full bg-app-amber/18 px-3 text-[13px] font-semibold text-app-amber">
      <span className="h-1.5 w-1.5 rounded-full bg-app-amber" />
      Belum clock in
    </span>
  ) : (
    <span className="flex h-8 items-center gap-1.5 rounded-full bg-[#3ddc97]/15 px-3 text-[13px] font-semibold text-[#5be3a7]">
      <span className="h-1.5 w-1.5 rounded-full bg-[#3ddc97]" />
      Masuk 07:24
    </span>
  );
}

function R({ who, mode }: { who: Who; mode: "four" | "eight" | "scroll" }) {
  return (
    <Phone end={false}>
      <div className="relative overflow-hidden bg-[#1d0a1b] pb-14">
        <div className="absolute -top-40 -right-28 h-[420px] w-[420px] rounded-full bg-[radial-gradient(circle,rgba(150,40,150,0.55)_0%,transparent_68%)]" />
        <div className="absolute top-24 -left-40 h-[360px] w-[360px] rounded-full bg-[radial-gradient(circle,rgba(196,0,122,0.22)_0%,transparent_65%)]" />
        <img
          src="/brand/sbp-mark.png"
          alt=""
          className="absolute top-[40px] -right-[80px] w-[240px] rotate-[-8deg] opacity-[0.08] mix-blend-screen"
        />
        <div className="relative px-5 pt-[60px]">
          <div className="flex items-center gap-3">
            <Face id={who === "dewi" ? DEWI : HENDRA} size={40} className="ring-2 ring-white/20" />
            <div className="min-w-0 flex-1 leading-tight">
              <p className="text-[13px] font-medium text-white/55">Selamat pagi</p>
              <p className="truncate text-[18px] font-bold text-white">
                {who === "dewi" ? "Dewi Nugroho" : "Hendra Saputra"}
              </p>
            </div>
            <Status who={who} />
          </div>

          <p className="mt-7 text-[14px] font-medium text-white/60">{DATE}</p>
          <div className="mt-1 flex items-baseline justify-between">
            <p className="text-[48px] leading-[52px] font-bold tracking-[-0.045em] text-white tabular-nums">
              10:30
            </p>
            <p className="text-[14px] font-medium text-white/60 tabular-nums">
              Jadwal 07:30 – 15:30
            </p>
          </div>
          <div className="mt-5">
            <ClockButtons who={who} surface="dark" />
          </div>

          {mode === "four" && (
            <div className="mt-7 flex justify-between">
              {FOUR.map((t) => (
                <OrbTile key={t.label} t={t} />
              ))}
            </div>
          )}
          {mode === "eight" && (
            <div className="mt-7 grid grid-cols-4 justify-items-center gap-y-4">
              {TOOLS.map((t) => (
                <OrbTile key={t.label} t={t} />
              ))}
            </div>
          )}
          {mode === "scroll" && (
            <div className="-mx-5 mt-7 flex gap-3 overflow-x-auto px-5 [mask-image:linear-gradient(90deg,#000_85%,transparent)] [scrollbar-width:none]">
              {TOOLS.map((t) => (
                <OrbTile key={t.label} t={t} />
              ))}
            </div>
          )}
        </div>
      </div>
      <div className="relative -mt-8 rounded-t-[30px] bg-app-canvas px-4 pt-6">
        <div className="space-y-8">
          <ForYouGrid who={who} />
          <NewsCards />
        </div>
      </div>
    </Phone>
  );
}
