/**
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

export const Route = createFileRoute("/board/beranda-3")({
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
        label: "Slip gaji terbit",
        note: "Buka slip",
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
      noteTone: "text-app-warning",
    },
    {
      icon: TreePalm,
      tone: "blue",
      value: "4,5",
      unit: "hari",
      label: "Sisa cuti",
      note: "Hangus 31 Des",
      noteTone: "text-app-warning",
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
          Beranda karyawan, putaran ketiga
        </h1>
        <p className="mt-3 max-w-[760px] text-[17px] leading-[26px] text-app-ink-2">
          Dari A1. Header hanya foto dan nama. Jam tidak lagi raksasa dan ada dua tombol sama besar,
          Clock in dan Clock out, tanpa bar shift. Di bawah shortcut ada kartu Untuk Anda, lalu
          pengumuman. Bagian ungu mengalir ke halaman tanpa garis potong.
        </p>

        <Option
          letter="1"
          name="Kartu kaca"
          idea="Jam dan dua tombol di dalam kartu kaca di atas gradien. Shortcut dalam kartu putih yang menutup peralihan ke halaman. Untuk Anda digeser ke samping."
          render={(who, end) => <V1 who={who} end={end} />}
        />
        <Option
          letter="2"
          name="Terbuka di tengah"
          idea="Tanpa kartu: tanggal, jam, dan jadwal di tengah, dua tombol di bawahnya. Shortcut berupa ikon putih langsung di halaman. Untuk Anda dalam grid 2 x 2 sehingga terlihat semua."
          render={(who, end) => <V2 who={who} end={end} />}
        />
        <Option
          letter="3"
          name="Kartu putih ala Talenta"
          idea="Gradien hanya di belakang header, lalu kartu absen putih mengambang seperti Talenta. Shortcut tanpa wadah, Untuk Anda digeser ke samping."
          render={(who, end) => <V3 who={who} end={end} />}
        />

        <section className="mt-20">
          <div className="flex items-start gap-4">
            <span className="flex h-11 min-w-11 items-center justify-center rounded-full bg-app-plum-deep px-3 text-[16px] font-bold text-white">
              !
            </span>
            <div>
              <h2 className="text-[28px] leading-[44px] font-bold tracking-[-0.02em]">
                Clock out sebelum clock in
              </h2>
              <p className="mt-1 max-w-[760px] text-[16px] leading-[25px] text-app-ink-2">
                Tombol Clock out tetap bisa ditekan. Kalau belum clock in, app bertanya dulu. Dua
                gaya, berlaku untuk opsi mana pun.
              </p>
            </div>
          </div>
          <div className="mt-8 flex gap-10">
            <Labeled label="Lembar dari bawah">
              <V1 who="dewi" end={false} overlay={<ConfirmSheet />} />
            </Labeled>
            <Labeled label="Dialog di tengah">
              <V1 who="dewi" end={false} overlay={<ConfirmDialog />} />
            </Labeled>
          </div>
        </section>
      </div>
    </div>
  );
}

function Option({
  letter,
  name,
  idea,
  render,
}: {
  letter: string;
  name: string;
  idea: string;
  render: (who: Who, scrolledToEnd: boolean) => ReactNode;
}) {
  return (
    <section className="mt-20">
      <div className="flex items-start gap-4">
        <span className="flex h-11 min-w-11 items-center justify-center rounded-full bg-app-plum-deep px-3 text-[16px] font-bold text-white">
          {letter}
        </span>
        <div>
          <h2 className="text-[28px] leading-[44px] font-bold tracking-[-0.02em]">{name}</h2>
          <p className="mt-1 max-w-[760px] text-[16px] leading-[25px] text-app-ink-2">{idea}</p>
        </div>
      </div>
      <div className="mt-8 flex gap-10">
        <Labeled label="Karyawan, layar pertama">{render("dewi", false)}</Labeled>
        <Labeled label="Karyawan, setelah scroll">{render("dewi", true)}</Labeled>
        <Labeled label="Manager, sudah clock in">{render("hendra", false)}</Labeled>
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
  return (
    <div
      className={cn(
        "flex h-[138px] shrink-0 flex-col rounded-[22px] p-4",
        wide ? "w-full" : "w-[156px] snap-start",
        c.hot
          ? "bg-[linear-gradient(150deg,#c4007a,#652761)] text-white shadow-[0_16px_30px_-18px_rgba(196,0,122,0.9)]"
          : "bg-white shadow-app-card",
      )}
    >
      <div className="flex items-start justify-between">
        <span
          className={cn(
            "flex h-9 w-9 items-center justify-center rounded-[11px]",
            c.hot ? "bg-white/18 text-white" : TILE_TONES[c.tone],
          )}
        >
          <c.icon size={18} strokeWidth={2.1} />
        </span>
        {c.hot && (
          <span className="flex -space-x-1.5">
            {team().map((e) => (
              <Face key={e.id} id={e.id} size={22} className="ring-2 ring-[#9a1a6f]" />
            ))}
          </span>
        )}
      </div>
      <p className="mt-auto flex items-baseline gap-1">
        <span className="text-[26px] leading-[30px] font-bold tracking-[-0.03em]">{c.value}</span>
        {c.unit && (
          <span
            className={cn("text-[14px] font-semibold", c.hot ? "text-white/70" : "text-app-ink-2")}
          >
            {c.unit}
          </span>
        )}
      </p>
      <p
        className={cn(
          "truncate text-[13px] font-semibold",
          c.hot ? "text-white/85" : "text-app-ink",
        )}
      >
        {c.label}
      </p>
      {c.note && (
        <p
          className={cn(
            "truncate text-[12.5px] font-medium",
            c.hot ? "text-white/70" : (c.noteTone ?? "text-app-ink-3"),
          )}
        >
          {c.note}
        </p>
      )}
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

// ── Variant 1: Kartu kaca ───────────────────────────────────────────────────

function V1({ who, end, overlay }: { who: Who; end: boolean; overlay?: ReactNode }) {
  return (
    <Phone end={end} overlay={overlay}>
      <Backdrop height={520} />
      <div className="relative px-4 pt-[60px]">
        <div className="px-1">
          <Header who={who} />
        </div>
        <div className="mt-6 rounded-[28px] border border-white/12 bg-white/[0.08] p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.1)] backdrop-blur-xl">
          <div className="flex items-end justify-between">
            <div>
              <p className="text-[13px] font-medium text-white/60">{DATE}</p>
              <p className="mt-0.5 text-[40px] leading-[44px] font-bold tracking-[-0.04em] text-white tabular-nums">
                10:30
              </p>
            </div>
            <div className="pb-1 text-right">
              <p className="text-[13px] font-medium text-white/60">Jadwal</p>
              <p className="mt-0.5 text-[16px] font-semibold text-white tabular-nums">
                07:30 – 15:30
              </p>
            </div>
          </div>
          <div className="mt-5">
            <ClockButtons who={who} surface="dark" />
          </div>
        </div>

        <div className="mt-4 rounded-[26px] bg-white px-3 py-4 shadow-app-raised">
          <ToolsTinted />
        </div>

        <div className="mt-8 space-y-8">
          <ForYouRow who={who} />
          <NewsCards />
        </div>
      </div>
    </Phone>
  );
}

// ── Variant 2: Terbuka di tengah ────────────────────────────────────────────

function V2({ who, end }: { who: Who; end: boolean }) {
  return (
    <Phone end={end}>
      <Backdrop height={560} />
      <div className="relative px-4 pt-[60px]">
        <div className="px-1">
          <Header who={who} />
        </div>
        <div className="mt-8 text-center">
          <p className="text-[14px] font-medium text-white/60">{DATE}</p>
          <p className="mt-1 text-[52px] leading-[54px] font-bold tracking-[-0.045em] text-white tabular-nums">
            10:30
          </p>
          <p className="mt-1 text-[14px] font-medium text-white/60">Jadwal 07:30 – 15:30</p>
        </div>
        <div className="mt-6 px-1">
          <ClockButtons who={who} surface="dark" />
        </div>

        <div className="mt-9 px-1">
          <ToolsWhite />
        </div>

        <div className="mt-9 space-y-8">
          <ForYouGrid who={who} />
          <NewsFeatured />
        </div>
      </div>
    </Phone>
  );
}

// ── Variant 3: Kartu putih ala Talenta ──────────────────────────────────────

function V3({ who, end }: { who: Who; end: boolean }) {
  return (
    <Phone end={end}>
      <Backdrop height={330} />
      <div className="relative px-4 pt-[60px]">
        <div className="px-1">
          <Header who={who} />
        </div>
        <div className="mt-6 rounded-[28px] bg-white p-5 shadow-app-raised">
          <div className="flex items-end justify-between">
            <div>
              <p className="text-[13px] font-medium text-app-ink-2">{DATE}</p>
              <p className="mt-0.5 text-[40px] leading-[44px] font-bold tracking-[-0.04em] tabular-nums">
                10:30
              </p>
            </div>
            <div className="pb-1 text-right">
              <p className="text-[13px] font-medium text-app-ink-2">Jadwal</p>
              <p className="mt-0.5 text-[16px] font-semibold tabular-nums">07:30 – 15:30</p>
            </div>
          </div>
          <div className="mt-5">
            <ClockButtons who={who} surface="light" />
          </div>
        </div>

        <div className="mt-7 px-1">
          <ToolsTinted />
        </div>

        <div className="mt-8 space-y-8">
          <ForYouRow who={who} />
          <NewsCards />
        </div>
      </div>
    </Phone>
  );
}

// ── Confirmation: clock out before clock in ─────────────────────────────────

function ConfirmSheet() {
  return (
    <div className="absolute inset-0 z-50 flex items-end bg-[rgba(20,6,17,0.45)]">
      <div className="w-full rounded-t-[32px] bg-white px-6 pt-3 pb-10 shadow-app-sheet">
        <div className="mx-auto h-[5px] w-10 rounded-full bg-app-line" />
        <span className="mt-6 flex h-14 w-14 items-center justify-center rounded-[18px] bg-app-amber-tint text-app-warning">
          <TriangleAlert size={26} strokeWidth={2} />
        </span>
        <p className="mt-4 text-[22px] leading-[28px] font-bold tracking-[-0.02em]">
          Anda belum clock in
        </p>
        <p className="mt-2 text-[15px] leading-[22px] text-app-ink-2">
          Kehadiran hari ini akan tercatat tidak lengkap.
        </p>
        <div className="mt-7 grid grid-cols-2 gap-3">
          <span className="flex h-[52px] items-center justify-center rounded-full border border-app-line text-[16px] font-semibold">
            Batal
          </span>
          <span className="flex h-[52px] items-center justify-center rounded-full bg-app-magenta text-[16px] font-bold text-white">
            Tetap clock out
          </span>
        </div>
      </div>
    </div>
  );
}

function ConfirmDialog() {
  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-[rgba(20,6,17,0.5)] px-8 backdrop-blur-[2px]">
      <div className="w-full rounded-[28px] bg-white p-6 text-center shadow-app-sheet">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-app-amber-tint text-app-warning">
          <TriangleAlert size={26} strokeWidth={2} />
        </span>
        <p className="mt-4 text-[20px] leading-[26px] font-bold tracking-[-0.02em]">
          Anda belum clock in
        </p>
        <p className="mt-2 text-[15px] leading-[22px] text-app-ink-2">
          Kehadiran hari ini akan tercatat tidak lengkap.
        </p>
        <div className="mt-6 space-y-2.5">
          <span className="flex h-[50px] items-center justify-center rounded-full bg-app-magenta text-[16px] font-bold text-white">
            Tetap clock out
          </span>
          <span className="flex h-[50px] items-center justify-center rounded-full text-[16px] font-semibold text-app-ink">
            Batal
          </span>
        </div>
      </div>
    </div>
  );
}
