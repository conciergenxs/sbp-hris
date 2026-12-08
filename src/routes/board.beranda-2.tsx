/**
 * Design board, round 2: three takes on option A (Fokus) from
 * /board/beranda, after feedback: smaller hero, quick tools back, small
 * avatar with a quiet greeting above the name, no bell (Inbox is in the tab
 * bar), and an announcements section. Phones scroll; each option shows
 * Dewi's first screen, Dewi scrolled down, and Hendra (manager).
 */
import { createFileRoute } from "@tanstack/react-router";
import { useLayoutEffect, useRef, type ReactNode } from "react";
import {
  BatteryFull,
  CalendarClock,
  CalendarDays,
  ChevronRight,
  Clock3,
  HandCoins,
  HardHat,
  Home,
  Inbox,
  LayoutGrid,
  type LucideIcon,
  Plus,
  ReceiptText,
  ScanLine,
  Signal,
  Timer,
  TreePalm,
  User,
  Wallet,
  Wifi,
} from "lucide-react";
import { cn } from "@/lib/app/cn";
import { TILE_TONES, type TileTone } from "@/components/mobile/icon-tile";
import { employeeById, employees } from "@/mocks/data/employees";
import { facePhoto } from "@/mocks/time/photos";

export const Route = createFileRoute("/board/beranda-2")({
  component: Board,
});

// ── Data ────────────────────────────────────────────────────────────────────

const DEWI = "emp-161";
const HENDRA = "emp-118";
function face(id: string) {
  const e = employeeById(id);
  return e ? facePhoto(e.id, e.gender) : "";
}
const team = () => employees.filter((e) => e.managerId === HENDRA).slice(0, 4);

const DAYS = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const now = new Date();
const DATE = `${DAYS[now.getDay()]}, ${now.getDate()} ${MONTHS[now.getMonth()]}`;
const PROGRESS = 3 / 8;

type Who = "dewi" | "hendra";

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
    when: "Kemarin",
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

// ── Board ───────────────────────────────────────────────────────────────────

function Board() {
  return (
    <div className="min-h-dvh bg-[#ece6ea] pb-24 text-app-ink">
      <div className="mx-auto max-w-[1340px] px-10 pt-14">
        <img src="/brand/sbp-logo.png" alt="SBP" className="h-8" />
        <h1 className="mt-6 text-[40px] leading-[44px] font-bold tracking-[-0.03em]">
          Beranda karyawan, putaran kedua
        </h1>
        <p className="mt-3 max-w-[720px] text-[17px] leading-[26px] text-app-ink-2">
          Semua berangkat dari opsi A. Bagian atas lebih pendek, shortcut kembali, foto profil kecil
          dengan sapaan tipis di atas nama, ikon notifikasi dihapus karena Inbox sudah ada di menu
          bawah, dan ada section pengumuman. Layar di board bisa di-scroll.
        </p>

        <Option
          letter="A1"
          name="Kompak sebaris"
          idea="Jam dan tombol clock in duduk sebaris, jadi bagian ungu cukup setinggi kartu. Shortcut, pengajuan, saldo, lalu pengumuman dalam bentuk daftar."
          render={(who, end) => <A1 who={who} end={end} />}
        />
        <Option
          letter="A2"
          name="Shortcut mengambang"
          idea="Bagian ungu tetap memuat tombol clock in selebar layar, lalu kartu shortcut mengambang setengah di atasnya. Pengumuman tampil sebagai kartu bergambar yang digeser ke samping."
          render={(who, end) => <A2 who={who} end={end} />}
        />
        <Option
          letter="A3"
          name="Shortcut kaca"
          idea="Shortcut ikut masuk ke bagian ungu sebagai ikon kaca, jadi semua aksi ada di satu blok. Di bawahnya hal untuk Anda dan satu pengumuman utama bergambar."
          render={(who, end) => <A3 who={who} end={end} />}
        />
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
  bg = "bg-app-canvas",
  children,
}: {
  /** Start scrolled to the bottom. */
  end: boolean;
  bg?: string;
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
  // At the top the status bar sits on the plum hero; scrolled, on the light page.
  const light = !end;
  return (
    <div className="rounded-[58px] bg-[linear-gradient(145deg,#5a4a57,#1a1318_55%,#4b3d48)] p-[3px] shadow-[0_50px_80px_-40px_rgba(42,13,39,0.55)]">
      <div className="rounded-[55px] bg-black p-[11px]">
        <div className="relative isolate h-[844px] w-[390px] overflow-hidden rounded-[46px]">
          <div
            ref={ref}
            className={cn("absolute inset-0 overflow-y-auto [scrollbar-width:none]", bg)}
          >
            {children}
            <div className="h-[112px]" />
          </div>
          {end && (
            <div className="pointer-events-none absolute inset-x-0 top-0 z-40 h-[54px] bg-app-canvas/85 backdrop-blur-xl" />
          )}
          <div
            className={cn(
              "pointer-events-none absolute inset-x-0 top-0 z-50 flex h-[50px] items-center justify-between px-[34px] pt-[6px] text-[16px] font-semibold",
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
          <div className="pointer-events-none absolute top-[11px] left-1/2 z-50 h-[35px] w-[122px] -translate-x-1/2 rounded-full bg-black" />
          <TabBar />
          <div className="pointer-events-none absolute bottom-[8px] left-1/2 z-50 h-[5px] w-[134px] -translate-x-1/2 rounded-full bg-app-ink" />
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

/** Plum hero backdrop: deep base, magenta glow top right, faint amber low left. */
function HeroGlow() {
  return (
    <>
      <div className="absolute inset-0 bg-[#2a0d27]" />
      <div className="absolute -top-44 -right-28 h-[420px] w-[420px] rounded-full bg-[radial-gradient(circle,rgba(196,0,122,0.7)_0%,transparent_68%)]" />
      <div className="absolute -bottom-40 -left-32 h-[340px] w-[340px] rounded-full bg-[radial-gradient(circle,rgba(243,183,25,0.18)_0%,transparent_65%)]" />
    </>
  );
}

/** Small avatar, quiet greeting above the name; date on the right. */
function Header({ who }: { who: Who }) {
  return (
    <div className="flex items-center gap-3">
      <Face id={who === "dewi" ? DEWI : HENDRA} size={44} className="ring-2 ring-white/20" />
      <div className="min-w-0 flex-1 leading-tight">
        <p className="text-[13px] font-medium text-white/60">Selamat pagi</p>
        <p className="mt-0.5 truncate text-[19px] font-bold tracking-[-0.01em] text-white">
          {who === "dewi" ? "Dewi Nugroho" : "Hendra Saputra"}
        </p>
      </div>
      <span className="text-[14px] font-medium text-white/60">{DATE}</span>
    </div>
  );
}

function Status({ who }: { who: Who }) {
  const dewi = who === "dewi";
  return (
    <p className="mt-1.5 flex items-center gap-2 text-[14px] font-semibold text-white">
      <span className={cn("h-2 w-2 rounded-full", dewi ? "bg-app-amber" : "bg-[#3ddc97]")} />
      {dewi ? "Belum clock in" : "Masuk 07:24"}
    </p>
  );
}

function ClockPill({ who }: { who: Who }) {
  return who === "dewi" ? (
    <span className="flex h-12 items-center gap-2 rounded-full bg-white px-5 text-[16px] font-bold text-app-magenta shadow-[0_14px_30px_-14px_rgba(196,0,122,0.95)]">
      <ScanLine size={19} strokeWidth={2.3} />
      Clock in
    </span>
  ) : (
    <span className="flex h-12 items-center gap-2 rounded-full border border-white/20 bg-white/8 px-5 text-[16px] font-semibold text-white">
      <ScanLine size={19} strokeWidth={2.1} />
      Clock out
    </span>
  );
}

function ShiftBar() {
  return (
    <div className="mt-5">
      <div className="h-[3px] rounded-full bg-white/12">
        <div
          className="h-full rounded-full bg-gradient-to-r from-app-magenta to-app-amber"
          style={{ width: `${PROGRESS * 100}%` }}
        />
      </div>
      <div className="mt-2 flex justify-between text-[12px] font-medium text-white/50">
        <span>Masuk 07:30</span>
        <span>Pulang 15:30</span>
      </div>
    </div>
  );
}

function ToolGrid({ glass }: { glass?: boolean }) {
  return (
    <div className="grid grid-cols-4 gap-x-2 gap-y-4">
      {TOOLS.map((t) => (
        <div key={t.label} className="flex flex-col items-center gap-2">
          <span
            className={cn(
              "flex h-[54px] w-[54px] items-center justify-center rounded-[18px]",
              glass
                ? "border border-white/10 bg-white/10 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
                : TILE_TONES[t.tone],
            )}
          >
            <t.icon size={24} strokeWidth={2} />
          </span>
          <span
            className={cn("text-[13px] font-semibold", glass ? "text-white/85" : "text-app-ink")}
          >
            {t.label}
          </span>
        </div>
      ))}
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

function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn("rounded-[24px] bg-white shadow-app-card", className)}>{children}</div>;
}

function Row({
  icon: Icon,
  tone,
  title,
  sub,
  value,
  valueTone,
  divider,
}: {
  icon: LucideIcon;
  tone: TileTone;
  title: string;
  sub?: string;
  value?: string;
  valueTone?: string;
  divider?: boolean;
}) {
  return (
    <div className="flex items-center gap-3 pl-4">
      <span
        className={cn(
          "flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px]",
          TILE_TONES[tone],
        )}
      >
        <Icon size={19} strokeWidth={2} />
      </span>
      <div
        className={cn(
          "flex min-h-[64px] min-w-0 flex-1 items-center gap-2 py-3 pr-4",
          divider && "border-t border-app-line",
        )}
      >
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-semibold">{title}</p>
          {sub && <p className="mt-0.5 truncate text-[13px] text-app-ink-2">{sub}</p>}
        </div>
        {value && (
          <span className={cn("text-[14px] font-semibold text-app-ink-2", valueTone)}>{value}</span>
        )}
        <ChevronRight size={18} className="shrink-0 text-app-ink-3" />
      </div>
    </div>
  );
}

function Approvals() {
  return (
    <Card className="flex items-center gap-3 p-4">
      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-app-magenta text-[17px] font-bold text-white">
        10
      </span>
      <div className="flex-1">
        <p className="text-[16px] font-bold">Pengajuan tim</p>
        <span className="mt-1 flex -space-x-2">
          {team().map((e) => (
            <Face key={e.id} id={e.id} size={24} className="ring-2 ring-white" />
          ))}
        </span>
      </div>
      <span className="flex h-10 items-center rounded-full bg-app-magenta-tint px-4 text-[14px] font-bold text-app-magenta">
        Tinjau
      </span>
    </Card>
  );
}

function TeamStrip() {
  const cells = [
    { v: "15", l: "Hadir" },
    { v: "2", l: "Terlambat", tone: "text-app-warning" },
    { v: "0", l: "Belum masuk" },
    { v: "1", l: "Cuti" },
  ];
  return (
    <Section title="Tim hari ini" more>
      <Card className="grid grid-cols-4 py-4">
        {cells.map((c, i) => (
          <div key={c.l} className={cn("text-center", i > 0 && "border-l border-app-line")}>
            <p className={cn("text-[22px] leading-[26px] font-bold", c.tone)}>{c.v}</p>
            <p className="mt-0.5 text-[12px] font-medium text-app-ink-2">{c.l}</p>
          </div>
        ))}
      </Card>
    </Section>
  );
}

function Balances({ who }: { who: Who }) {
  const dewi = who === "dewi";
  return (
    <div className="grid grid-cols-2 gap-3">
      <Card className="p-4">
        <p className="text-[14px] font-medium text-app-ink-2">Sisa cuti</p>
        <p className="mt-2 flex items-baseline gap-1.5">
          <span className="text-[30px] leading-none font-bold tracking-[-0.03em]">
            {dewi ? "6" : "4,5"}
          </span>
          <span className="text-[15px] font-semibold text-app-ink-2">hari</span>
        </p>
        <p
          className={cn(
            "mt-2 text-[13px] font-semibold",
            dewi ? "text-app-ink-3" : "text-app-warning",
          )}
        >
          {dewi ? "2 hari diajukan" : "Hangus 31 Des"}
        </p>
      </Card>
      <Card className="p-4">
        <p className="text-[14px] font-medium text-app-ink-2">Gajian</p>
        <p className="mt-2 flex items-baseline gap-1.5">
          <span className="text-[30px] leading-none font-bold tracking-[-0.03em]">24</span>
          <span className="text-[15px] font-semibold text-app-ink-2">Des</span>
        </p>
        <p className="mt-2 text-[13px] font-semibold text-app-ink-3">16 hari lagi</p>
      </Card>
    </div>
  );
}

function Pending() {
  return (
    <Card className="overflow-hidden">
      <Row icon={Timer} tone="violet" title="Lembur" sub="Sen, 7 Des, 15:30–18:00" />
      <Row icon={TreePalm} tone="blue" title="Cuti tahunan" sub="21–22 Des, 2 hari" divider />
    </Card>
  );
}

function NewsList() {
  return (
    <Section title="Pengumuman" more>
      <Card className="overflow-hidden">
        {NEWS.map((n, i) => (
          <Row
            key={n.title}
            icon={n.icon}
            tone={n.tone}
            title={n.title}
            sub={`${n.from}, ${n.when.toLowerCase()}`}
            divider={i > 0}
          />
        ))}
      </Card>
    </Section>
  );
}

function NewsCards() {
  return (
    <Section title="Pengumuman" more>
      <div className="-mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
        {NEWS.map((n) => (
          <div
            key={n.title}
            className="w-[264px] shrink-0 snap-start overflow-hidden rounded-[24px] bg-white shadow-app-card"
          >
            <div className="relative h-[124px]">
              <img src={n.photo} alt="" className="h-full w-full object-cover" />
              <span className="absolute top-3 left-3 rounded-full bg-white/90 px-2.5 py-1 text-[12px] font-bold text-app-ink backdrop-blur">
                {n.tag}
              </span>
            </div>
            <div className="p-4">
              <p className="line-clamp-2 text-[15px] leading-[21px] font-bold">{n.title}</p>
              <p className="mt-1.5 text-[13px] text-app-ink-2">
                {n.from}, {n.when.toLowerCase()}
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
      <div className="relative h-[200px] overflow-hidden rounded-[24px] shadow-app-card">
        <img src={top!.photo} alt="" className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(42,13,39,0)_25%,rgba(42,13,39,0.88))]" />
        <span className="absolute top-3 left-3 rounded-full bg-white/90 px-2.5 py-1 text-[12px] font-bold text-app-ink">
          {top!.tag}
        </span>
        <div className="absolute inset-x-4 bottom-4 text-white">
          <p className="text-[18px] leading-[23px] font-bold">{top!.title}</p>
          <p className="mt-1 text-[13px] text-white/70">
            {top!.from}, {top!.when.toLowerCase()}
          </p>
        </div>
      </div>
      <Card className="mt-3 overflow-hidden">
        {rest.map((n, i) => (
          <Row
            key={n.title}
            icon={n.icon}
            tone={n.tone}
            title={n.title}
            sub={`${n.from}, ${n.when.toLowerCase()}`}
            divider={i > 0}
          />
        ))}
      </Card>
    </Section>
  );
}

// ── A1: Kompak sebaris ──────────────────────────────────────────────────────

function A1({ who, end }: { who: Who; end: boolean }) {
  const dewi = who === "dewi";
  return (
    <Phone end={end}>
      <div className="relative overflow-hidden px-5 pt-[60px] pb-12">
        <HeroGlow />
        <div className="relative">
          <Header who={who} />
          <div className="mt-7 flex items-end justify-between gap-3">
            <div>
              <p className="text-[52px] leading-[52px] font-bold tracking-[-0.045em] text-white tabular-nums">
                10:30
              </p>
              <Status who={who} />
            </div>
            <ClockPill who={who} />
          </div>
          <ShiftBar />
        </div>
      </div>
      <div className="relative -mt-7 space-y-7 rounded-t-[30px] bg-app-canvas px-4 pt-5">
        {!dewi && <Approvals />}
        <Card className="px-3 py-4">
          <ToolGrid />
        </Card>
        {dewi ? (
          <Section title="Menunggu persetujuan">
            <Pending />
          </Section>
        ) : (
          <TeamStrip />
        )}
        <Balances who={who} />
        <NewsList />
      </div>
    </Phone>
  );
}

// ── A2: Shortcut mengambang ─────────────────────────────────────────────────

function A2({ who, end }: { who: Who; end: boolean }) {
  const dewi = who === "dewi";
  return (
    <Phone end={end}>
      <div className="relative overflow-hidden px-5 pt-[60px] pb-[92px]">
        <HeroGlow />
        <div className="relative">
          <Header who={who} />
          <div className="mt-6 flex items-end justify-between">
            <p className="text-[52px] leading-[52px] font-bold tracking-[-0.045em] text-white tabular-nums">
              10:30
            </p>
            <div className="pb-1 text-right">
              <Status who={who} />
              <p className="mt-0.5 text-[13px] text-white/55">Pulang 15:30</p>
            </div>
          </div>
          {dewi ? (
            <div className="mt-5 flex h-[52px] items-center justify-center gap-2.5 rounded-full bg-white text-[16px] font-bold text-app-magenta shadow-[0_14px_30px_-14px_rgba(196,0,122,0.95)]">
              <ScanLine size={20} strokeWidth={2.3} />
              Clock in
            </div>
          ) : (
            <div className="mt-5 flex h-[52px] items-center justify-center gap-2.5 rounded-full border border-white/20 bg-white/8 text-[16px] font-semibold text-white">
              <ScanLine size={20} strokeWidth={2.1} />
              Clock out
            </div>
          )}
        </div>
      </div>
      <div className="relative -mt-[68px] space-y-7 px-4">
        <div className="rounded-[26px] bg-white px-3 py-4 shadow-app-raised">
          <ToolGrid />
        </div>
        {dewi ? (
          <Section title="Menunggu persetujuan">
            <Pending />
          </Section>
        ) : (
          <>
            <Approvals />
            <TeamStrip />
          </>
        )}
        <Balances who={who} />
        <NewsCards />
      </div>
    </Phone>
  );
}

// ── A3: Shortcut kaca ───────────────────────────────────────────────────────

function A3({ who, end }: { who: Who; end: boolean }) {
  const dewi = who === "dewi";
  return (
    <Phone end={end}>
      <div className="relative overflow-hidden rounded-b-[32px] px-5 pt-[60px] pb-6">
        <HeroGlow />
        <div className="relative">
          <Header who={who} />
          <div className="mt-6 flex items-end justify-between gap-3">
            <div>
              <p className="text-[52px] leading-[52px] font-bold tracking-[-0.045em] text-white tabular-nums">
                10:30
              </p>
              <Status who={who} />
            </div>
            <ClockPill who={who} />
          </div>
          <div className="my-6 border-t border-white/10" />
          <ToolGrid glass />
        </div>
      </div>
      <div className="space-y-7 px-4 pt-6">
        {dewi ? (
          <Section title="Untuk Anda">
            <Card className="overflow-hidden">
              <Row icon={Clock3} tone="amber" title="2 pengajuan menunggu" />
              <Row
                icon={Wallet}
                tone="magenta"
                title="Gajian Kamis, 24 Des"
                value="16 hari"
                divider
              />
              <Row icon={TreePalm} tone="blue" title="Sisa cuti" value="6 hari" divider />
            </Card>
          </Section>
        ) : (
          <>
            <Approvals />
            <TeamStrip />
          </>
        )}
        <NewsFeatured />
      </div>
    </Phone>
  );
}
