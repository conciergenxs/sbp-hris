/**
 * Design board, round 2 for Beranda's quick tools and "Ringkasan". The user
 * rejected /board/ringkasan as not "2026" enough, so these are bolder:
 * A. Liquid glass: the dark top runs on, quick tools and summary are glass.
 * B. Expressive widgets: shaped icon tiles and a bento of widgets with big
 *    type and a mesh-gradient payday widget.
 * C. Wallet stack: tools as pills, the summary as a stack of cards.
 * Same content as the app for Wulan (emp-007).
 */
import { createFileRoute } from "@tanstack/react-router";
import type { CSSProperties, ReactNode } from "react";
import {
  ArrowUpRight,
  CalendarClock,
  CalendarDays,
  Check,
  Clock3,
  EyeOff,
  HandCoins,
  LayoutGrid,
  LogIn,
  LogOut,
  ReceiptText,
  Timer,
  TreePalm,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/app/cn";
import { employeeById } from "@/mocks/data/employees";
import { facePhoto } from "@/mocks/time/photos";

export const Route = createFileRoute("/board/ringkasan-2")({
  component: Board,
});

type Tone = "blue" | "violet" | "green" | "magenta" | "amber" | "teal" | "orange" | "slate";
const TONE: Record<Tone, { tint: string; ink: string; glow: string; light: string }> = {
  blue: { tint: "#e3ecfd", ink: "#2a5db0", glow: "#4f7fe0", light: "#a9c5ff" },
  violet: { tint: "#ebe6fe", ink: "#5a3ec2", glow: "#7b5fe6", light: "#c3b5ff" },
  green: { tint: "#dcf3e8", ink: "#12805c", glow: "#2fb27f", light: "#9fe6c6" },
  magenta: { tint: "#fde3f1", ink: "#c4007a", glow: "#e0329a", light: "#ffaad8" },
  amber: { tint: "#fef0c7", ink: "#9a6200", glow: "#f0a820", light: "#ffd889" },
  teal: { tint: "#d8f2f0", ink: "#0c7472", glow: "#22a8a3", light: "#94e3de" },
  orange: { tint: "#ffe7d6", ink: "#bd4e0b", glow: "#f0782f", light: "#ffbf95" },
  slate: { tint: "#eeeaee", ink: "#5d4f5b", glow: "#8c7c8a", light: "#e0d6de" },
};

const QUICK: { icon: LucideIcon; label: string; tone: Tone }[] = [
  { icon: TreePalm, label: "Cuti", tone: "blue" },
  { icon: Timer, label: "Lembur", tone: "violet" },
  { icon: ReceiptText, label: "Reimburse", tone: "green" },
  { icon: Wallet, label: "Slip gaji", tone: "magenta" },
  { icon: HandCoins, label: "Kasbon", tone: "amber" },
  { icon: CalendarDays, label: "Jadwal", tone: "teal" },
  { icon: CalendarClock, label: "Koreksi", tone: "orange" },
  { icon: LayoutGrid, label: "Semua", tone: "slate" },
];

const me = employeeById("emp-007")!;

function Board() {
  return (
    <div className="min-h-dvh bg-[#e9e3e7] pb-24 text-app-ink">
      <div className="mx-auto max-w-[1360px] px-10 pt-14">
        <img src="/brand/sbp-logo.png" alt="SBP" className="h-8" />
        <h1 className="mt-6 text-[40px] leading-[44px] font-bold tracking-[-0.03em]">
          Menu cepat dan Ringkasan, ronde 2
        </h1>
        <p className="mt-3 max-w-[780px] text-[17px] leading-[26px] text-app-ink-2">
          Lebih berani. Isi sama dengan app untuk Wulan: 2 pengajuan menunggu, gajian 24 Des, sisa
          cuti 8 dari 12 hari, slip gaji November baru terbit.
        </p>
        <div className="mt-10 grid grid-cols-3 gap-8">
          <Col
            title="A. Liquid glass"
            note="Bagian gelap berlanjut ke bawah, menu dan ringkasan jadi kaca buram yang berkilau seperti iOS 26. Imersif, terasa satu kesatuan dengan jam. Lembar putih baru mulai di Pengumuman."
          >
            <PhoneA />
          </Col>
          <Col
            title="B. Widget ekspresif"
            note="Ikon menu dalam bentuk yang berbeda-beda (bunga, semanggi, lingkaran) seperti Android terbaru. Ringkasan jadi widget: gajian besar dengan gradien warna dan angka raksasa, lalu widget cuti, pengajuan dan slip gaji."
          >
            <PhoneB />
          </Col>
          <Col
            title="C. Tumpukan kartu"
            note="Menu jadi pil berlabel. Ringkasan bertumpuk seperti kartu di dompet digital: kepala tiap kartu terlihat dengan angkanya, kartu depan (gajian) terbuka penuh. Ketuk untuk membuka kartu lain."
          >
            <PhoneC />
          </Col>
        </div>
      </div>
    </div>
  );
}

function Col({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return (
    <div>
      {children}
      <p className="mt-4 text-[17px] font-bold">{title}</p>
      <p className="mt-1 text-[15px] leading-[22px] text-app-ink-2">{note}</p>
    </div>
  );
}

function Phone({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "relative w-[390px] overflow-hidden rounded-[40px] shadow-[0_40px_80px_-40px_rgba(42,13,39,0.5)] ring-1 ring-black/5",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** The approved dark top: greeting, date, clock tiles, schedule, two buttons. */
function Top() {
  return (
    <div className="relative px-5 pt-6">
      <div className="flex items-center gap-2.5">
        <img
          src={facePhoto(me.id, me.gender)}
          alt=""
          className="h-9 w-9 rounded-full object-cover ring-2 ring-white/20"
        />
        <div className="leading-tight">
          <p className="text-[12px] font-medium text-white/55">Selamat pagi</p>
          <p className="text-[15px] font-bold text-white">{me.fullName}</p>
        </div>
      </div>
      <p className="mt-6 text-center text-[14px] font-medium text-white/60">Kamis, 10 Desember</p>
      <div className="mt-2 flex items-center justify-center gap-1.5">
        {["1", "0"].map((d, i) => (
          <Digit key={i} d={d} />
        ))}
        <span className="px-0.5 text-[26px] font-bold text-white/60">:</span>
        {["3", "0"].map((d, i) => (
          <Digit key={i} d={d} />
        ))}
      </div>
      <p className="mt-3 text-center text-[13px] font-medium text-white/60">
        Jadwal 08:30 – 17:30 <span className="mx-2 text-white/25">|</span>
        <span className="font-semibold text-[#ffd34d]">● Belum clock in</span>
      </p>
      <div className="mt-5 grid grid-cols-2 gap-2.5">
        <span className="flex h-12 items-center justify-center gap-2 rounded-full bg-white text-[16px] font-bold text-app-magenta">
          <LogIn size={18} /> Clock in
        </span>
        <span className="flex h-12 items-center justify-center gap-2 rounded-full bg-white/[0.06] text-[16px] font-bold text-white ring-1 ring-white/15">
          <LogOut size={18} /> Clock out
        </span>
      </div>
    </div>
  );
}

function Digit({ d }: { d: string }) {
  return (
    <span className="flex h-[58px] w-[46px] items-center justify-center rounded-[14px] bg-white/[0.06] text-[38px] font-bold text-white ring-1 ring-white/12">
      {d}
    </span>
  );
}

function Glows() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className="absolute -top-40 -right-24 h-[420px] w-[420px] rounded-full bg-[radial-gradient(circle,rgb(160_40_150/0.55)_0%,transparent_68%)]" />
      <div className="absolute top-[360px] -left-32 h-[380px] w-[380px] rounded-full bg-[radial-gradient(circle,rgb(196_0_122/0.32)_0%,transparent_66%)]" />
      <div className="absolute top-[640px] -right-20 h-[360px] w-[360px] rounded-full bg-[radial-gradient(circle,rgb(240_168_32/0.22)_0%,transparent_66%)]" />
      <img
        src="/brand/sbp-mark.png"
        alt=""
        className="absolute -top-4 -right-[78px] w-[230px] rotate-[-8deg] opacity-[0.08] mix-blend-screen"
      />
    </div>
  );
}

function AnnouncementPeek() {
  return (
    <div className="relative rounded-t-[30px] bg-white px-5 pt-6 pb-8">
      <div className="flex items-baseline justify-between">
        <p className="text-[20px] font-bold tracking-[-0.02em]">Pengumuman</p>
        <p className="text-[15px] font-semibold text-app-magenta">Lihat semua</p>
      </div>
      <div className="mt-3 h-[72px] rounded-[22px] bg-app-canvas" />
    </div>
  );
}

// ── A. Liquid glass ─────────────────────────────────────────────────────────

const GLASS =
  "bg-white/[0.07] backdrop-blur-2xl ring-1 ring-white/[0.13] shadow-[inset_0_1px_0_rgb(255_255_255/0.22),inset_0_-1px_0_rgb(255_255_255/0.04),0_20px_40px_-24px_rgb(0_0_0/0.6)]";

function PhoneA() {
  return (
    <Phone className="bg-[#1d0a1b]">
      <Glows />
      <Top />
      <div className="relative px-5 pt-8">
        <div className="grid grid-cols-4 gap-x-2 gap-y-5">
          {QUICK.map((q) => (
            <div key={q.label} className="flex flex-col items-center gap-2">
              <span
                className={cn(
                  "relative flex h-[58px] w-[58px] items-center justify-center rounded-full",
                  GLASS,
                )}
              >
                <span className="absolute inset-x-3 top-1 h-3 rounded-full bg-gradient-to-b from-white/25 to-transparent blur-[1px]" />
                <q.icon size={24} strokeWidth={2} style={{ color: TONE[q.tone].light }} />
              </span>
              <span className="text-[13px] font-semibold text-white/85">{q.label}</span>
            </div>
          ))}
        </div>

        <p className="mt-9 mb-3 text-[20px] font-bold tracking-[-0.02em] text-white">Ringkasan</p>
        <div className="grid grid-cols-2 gap-3">
          <GlassCard tone="amber" icon={Clock3} label="Pengajuan">
            <BigA value="2" />
            <p className="mt-1 text-[13px] font-medium text-white/60">Menunggu atasan</p>
          </GlassCard>
          <GlassCard tone="magenta" icon={Wallet} label="Gajian">
            <BigA value="24" unit="Des" />
            <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/10">
              <div className="h-full w-[55%] rounded-full bg-gradient-to-r from-[#ff5cb8] to-[#ffc65c]" />
            </div>
            <p className="mt-1.5 text-[13px] font-medium text-white/60">14 hari lagi</p>
          </GlassCard>
          <GlassCard tone="blue" icon={TreePalm} label="Sisa cuti">
            <BigA value="8" unit="hari" />
            <p className="mt-1 text-[13px] font-medium text-white/60">3 hari diajukan</p>
          </GlassCard>
          <GlassCard tone="green" icon={ReceiptText} label="Slip gaji">
            <BigA value="Nov" unit="2026" />
            <p className="mt-1 text-[13px] font-semibold text-[#ffaad8]">Baru terbit</p>
          </GlassCard>
        </div>
      </div>
      <div className="h-8" />
      <AnnouncementPeek />
    </Phone>
  );
}

function GlassCard({
  tone,
  icon: Icon,
  label,
  children,
}: {
  tone: Tone;
  icon: LucideIcon;
  label: string;
  children: ReactNode;
}) {
  const c = TONE[tone];
  return (
    <div
      className={cn("relative flex h-[148px] flex-col overflow-hidden rounded-[26px] p-4", GLASS)}
    >
      <span
        className="absolute -top-10 -right-10 h-28 w-28 rounded-full opacity-50 blur-2xl"
        style={{ background: c.glow }}
      />
      <div className="relative flex items-center justify-between">
        <span className="text-[14px] font-semibold text-white/70">{label}</span>
        <Icon size={18} strokeWidth={2.1} style={{ color: c.light }} />
      </div>
      <div className="relative mt-auto">{children}</div>
    </div>
  );
}

function BigA({ value, unit }: { value: string; unit?: string }) {
  return (
    <p className="flex items-baseline gap-1 text-white">
      <span className="text-[34px] leading-9 font-bold tracking-[-0.04em]">{value}</span>
      {unit && <span className="text-[15px] font-semibold text-white/60">{unit}</span>}
    </p>
  );
}

// ── B. Expressive widgets ───────────────────────────────────────────────────

/** A scalloped or lobed shape like Material 3 Expressive's; n = 0 is a squircle. */
function shapePath(n: number, amp: number, rot = 0) {
  if (n === 0)
    return "M30 0H70A30 30 0 0 1 100 30V70A30 30 0 0 1 70 100H30A30 30 0 0 1 0 70V30A30 30 0 0 1 30 0Z";
  const pts: string[] = [];
  const steps = 180;
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    const r = (50 / (1 + amp)) * (1 + amp * Math.cos(n * (t + rot)));
    pts.push(`${(50 + r * Math.cos(t)).toFixed(2)} ${(50 + r * Math.sin(t)).toFixed(2)}`);
  }
  return `M${pts.join("L")}Z`;
}

const SHAPES = [
  shapePath(8, 0.07),
  shapePath(4, 0.12, Math.PI / 4),
  shapePath(0, 0),
  shapePath(12, 0.045),
  shapePath(6, 0.08),
  shapePath(5, 0.1, Math.PI / 10),
  shapePath(4, 0.12),
  shapePath(9, 0.06),
];

function PhoneB() {
  return (
    <Phone className="bg-[#1d0a1b]">
      <Glows />
      <Top />
      <div className="relative mt-8 rounded-t-[30px] bg-white px-4 pt-6 pb-8">
        <div className="grid grid-cols-4 gap-x-2 gap-y-5">
          {QUICK.map((q, i) => (
            <div key={q.label} className="flex flex-col items-center gap-2">
              <span className="relative flex h-[60px] w-[60px] items-center justify-center">
                <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full">
                  <path d={SHAPES[i]} fill={TONE[q.tone].tint} />
                </svg>
                <q.icon
                  size={25}
                  strokeWidth={2.1}
                  className="relative"
                  style={{ color: TONE[q.tone].ink }}
                />
              </span>
              <span className="text-[13px] font-semibold">{q.label}</span>
            </div>
          ))}
        </div>

        <p className="mt-9 mb-3 px-1 text-[20px] font-bold tracking-[-0.02em]">Ringkasan</p>
        <div className="grid grid-cols-2 gap-3">
          {/* Payday: a wide widget on a mesh gradient, the date huge. */}
          <div
            className="relative col-span-2 h-[150px] overflow-hidden rounded-[28px] p-5 text-white"
            style={MESH}
          >
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-[14px] font-semibold text-white/85">
                <Wallet size={16} /> Gajian berikutnya
              </span>
              <span className="rounded-full bg-white/20 px-2.5 py-1 text-[12px] font-bold backdrop-blur">
                14 hari lagi
              </span>
            </div>
            <p className="absolute bottom-3 left-5 flex items-baseline gap-2">
              <span className="text-[72px] leading-[72px] font-bold tracking-[-0.055em]">24</span>
              <span className="text-[22px] font-bold tracking-[-0.02em] text-white/85">
                Des, Kamis
              </span>
            </p>
            <ArrowUpRight size={22} className="absolute right-5 bottom-5 text-white/70" />
          </div>

          {/* Leave: a ring. */}
          <div className="flex h-[168px] flex-col rounded-[28px] bg-[#e9f0fe] p-4">
            <span className="text-[14px] font-semibold text-[#2a5db0]">Sisa cuti</span>
            <div className="relative mx-auto mt-auto h-[104px] w-[104px]">
              <Ring value={8} total={12} color="#2a5db0" track="#cddcfb" />
              <span className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-[30px] leading-8 font-bold tracking-[-0.04em]">8</span>
                <span className="text-[12px] font-semibold text-app-ink-2">dari 12</span>
              </span>
            </div>
          </div>

          {/* Requests: the count and where they are. */}
          <div className="flex h-[168px] flex-col rounded-[28px] bg-[#fef3d4] p-4">
            <span className="text-[14px] font-semibold text-[#9a6200]">Pengajuan</span>
            <p className="mt-auto text-[52px] leading-[52px] font-bold tracking-[-0.05em]">2</p>
            <div className="mt-2 flex items-center gap-1">
              <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#12805c] text-white">
                <Check size={10} strokeWidth={3.4} />
              </span>
              <span className="h-0.5 w-4 rounded bg-[#12805c]" />
              <span className="h-4 w-4 rounded-full border-[3px] border-[#d0820a] bg-white" />
              <span className="h-0.5 w-4 rounded bg-[#ecd9a7]" />
              <span className="h-4 w-4 rounded-full bg-[#ecd9a7]" />
            </div>
            <p className="mt-1.5 text-[13px] font-medium text-app-ink-2">Menunggu atasan</p>
          </div>

          {/* Payslip: a slim row. */}
          <div className="col-span-2 flex items-center gap-3 rounded-[24px] bg-[#e3f4ec] px-4 py-3.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-[14px] bg-white text-[#12805c]">
              <ReceiptText size={19} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-bold">Slip gaji November</p>
              <p className="flex items-center gap-1.5 text-[13px] font-semibold text-app-ink-2">
                Rp •••••••• <EyeOff size={13} />
              </p>
            </div>
            <span className="rounded-full bg-app-magenta px-2.5 py-1 text-[12px] font-bold text-white">
              Baru
            </span>
          </div>
        </div>
      </div>
    </Phone>
  );
}

const MESH: CSSProperties = {
  background: [
    "radial-gradient(120% 140% at 0% 0%, #ff4fae 0%, transparent 55%)",
    "radial-gradient(90% 120% at 100% 0%, #ffb547 0%, transparent 55%)",
    "radial-gradient(120% 120% at 80% 100%, #7a2a8f 0%, transparent 60%)",
    "#b0006e",
  ].join(","),
  boxShadow: "0 18px 36px -20px rgb(196 0 122 / 0.8)",
};

function Ring({
  value,
  total,
  color,
  track,
}: {
  value: number;
  total: number;
  color: string;
  track: string;
}) {
  const r = 40;
  const c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 96 96" className="h-full w-full -rotate-90">
      <circle cx="48" cy="48" r={r} fill="none" stroke={track} strokeWidth="9" />
      <circle
        cx="48"
        cy="48"
        r={r}
        fill="none"
        stroke={color}
        strokeWidth="9"
        strokeLinecap="round"
        strokeDasharray={`${(value / total) * c} ${c}`}
      />
    </svg>
  );
}

// ── C. Wallet stack ─────────────────────────────────────────────────────────

const STACK: {
  icon: LucideIcon;
  label: string;
  value: string;
  bg: string;
  ink: string;
}[] = [
  {
    icon: ReceiptText,
    label: "Slip gaji",
    value: "Nov · Baru terbit",
    bg: "linear-gradient(135deg,#1f9a6e,#0e6b4b)",
    ink: "#fff",
  },
  {
    icon: TreePalm,
    label: "Sisa cuti",
    value: "8 hari",
    bg: "linear-gradient(135deg,#4f7fe0,#2a4f9e)",
    ink: "#fff",
  },
  {
    icon: Clock3,
    label: "Pengajuan",
    value: "2 menunggu",
    bg: "linear-gradient(135deg,#ffc94d,#f0a020)",
    ink: "#3b2500",
  },
];

function PhoneC() {
  return (
    <Phone className="bg-[#1d0a1b]">
      <Glows />
      <Top />
      <div className="relative mt-8 rounded-t-[30px] bg-white px-4 pt-6 pb-8">
        <div className="flex flex-wrap gap-2">
          {QUICK.map((q) => (
            <span
              key={q.label}
              className="flex h-11 items-center gap-2 rounded-full bg-[#f6f2f5] pr-4 pl-1.5 ring-1 ring-app-line/70"
            >
              <span
                className="flex h-8 w-8 items-center justify-center rounded-full"
                style={{ background: TONE[q.tone].tint, color: TONE[q.tone].ink }}
              >
                <q.icon size={16} strokeWidth={2.2} />
              </span>
              <span className="text-[14px] font-semibold">{q.label}</span>
            </span>
          ))}
        </div>

        <p className="mt-9 mb-3 px-1 text-[20px] font-bold tracking-[-0.02em]">Ringkasan</p>
        <div className="relative" style={{ height: 3 * 58 + 190 }}>
          {STACK.map((s, i) => (
            <div
              key={s.label}
              className="absolute inset-x-0 h-[190px] rounded-[26px] px-5 pt-4 shadow-[0_-8px_24px_-12px_rgb(42_13_39/0.35)]"
              style={{ top: i * 58, background: s.bg, color: s.ink }}
            >
              <div className="flex items-center gap-2.5">
                <s.icon size={18} strokeWidth={2.2} />
                <span className="text-[15px] font-bold">{s.label}</span>
                <span className="flex-1" />
                <span className="text-[15px] font-bold">{s.value}</span>
              </div>
            </div>
          ))}
          {/* Front card: payday, open. */}
          <div
            className="absolute inset-x-0 h-[190px] overflow-hidden rounded-[26px] p-5 text-white shadow-[0_-10px_30px_-12px_rgb(42_13_39/0.45)]"
            style={{ top: 3 * 58, ...MESH, boxShadow: undefined }}
          >
            <div className="flex items-center gap-2.5">
              <Wallet size={18} strokeWidth={2.2} />
              <span className="text-[15px] font-bold">Gajian</span>
              <span className="flex-1" />
              <span className="rounded-full bg-white/20 px-2.5 py-1 text-[12px] font-bold">
                14 hari lagi
              </span>
            </div>
            <p className="mt-4 flex items-baseline gap-2">
              <span className="text-[56px] leading-[56px] font-bold tracking-[-0.05em]">24</span>
              <span className="text-[20px] font-bold text-white/85">Desember</span>
            </p>
            <div className="mt-4 flex gap-[3px]">
              {Array.from({ length: 31 }, (_, d) => (
                <span
                  key={d}
                  className={cn(
                    "h-1.5 flex-1 rounded-full",
                    d < 10 ? "bg-white" : d === 23 ? "bg-[#ffd34d]" : "bg-white/25",
                  )}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </Phone>
  );
}
