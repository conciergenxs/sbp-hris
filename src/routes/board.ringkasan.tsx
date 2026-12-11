/**
 * Design board: three treatments for Beranda's quick tools and "Ringkasan",
 * after "Untuk Anda" A (soft tinted cards) shipped and the user asked for
 * something cooler. Same content as the app for Dewi (emp-007): 2 requests
 * waiting, payday 24 Dec in 14 days, 8 of 12 leave days left (3 requested),
 * the November payslip just out.
 */
import { createFileRoute } from "@tanstack/react-router";
import type { ReactNode } from "react";
import {
  CalendarClock,
  CalendarDays,
  Check,
  ChevronRight,
  Clock3,
  EyeOff,
  HandCoins,
  LayoutGrid,
  ReceiptText,
  Timer,
  TreePalm,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/app/cn";

export const Route = createFileRoute("/board/ringkasan")({
  component: Board,
});

type Tone = "blue" | "violet" | "green" | "magenta" | "amber" | "teal" | "orange" | "slate";
/** tint, ink, and a two-stop gradient for the glossy tiles. */
const TONE: Record<Tone, { tint: string; ink: string; from: string; to: string }> = {
  blue: { tint: "#e6eefc", ink: "#2a5db0", from: "#5b8def", to: "#2a5db0" },
  violet: { tint: "#ece8fd", ink: "#5a3ec2", from: "#8f78ee", to: "#5a3ec2" },
  green: { tint: "#e0f3ea", ink: "#12805c", from: "#3dbb8a", to: "#12805c" },
  magenta: { tint: "#fce8f3", ink: "#c4007a", from: "#ec4aa6", to: "#b0006e" },
  amber: { tint: "#fef1cf", ink: "#9a6200", from: "#f7b733", to: "#d0820a" },
  teal: { tint: "#dcf1f0", ink: "#0c7472", from: "#37b3ae", to: "#0c7472" },
  orange: { tint: "#ffeadb", ink: "#bd4e0b", from: "#f8894a", to: "#d0570f" },
  slate: { tint: "#eeeaee", ink: "#5d4f5b", from: "#9a8c98", to: "#5d4f5b" },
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

function Board() {
  return (
    <div className="min-h-dvh bg-[#ece6ea] pb-24 text-app-ink">
      <div className="mx-auto max-w-[1360px] px-10 pt-14">
        <img src="/brand/sbp-logo.png" alt="SBP" className="h-8" />
        <h1 className="mt-6 text-[40px] leading-[44px] font-bold tracking-[-0.03em]">
          Menu cepat dan Ringkasan, tiga gaya
        </h1>
        <p className="mt-3 max-w-[760px] text-[17px] leading-[26px] text-app-ink-2">
          Isi sama dengan app untuk Dewi: 2 pengajuan menunggu, gajian 24 Des, sisa cuti 8 dari 12
          hari, slip gaji November baru terbit. Pengumuman di bawahnya tidak berubah.
        </p>
        <div className="mt-10 grid grid-cols-3 gap-8">
          <Col
            title="A. Glossy dan visual"
            note="Ikon menu jadi tile berwarna penuh yang mengilap. Ringkasan tetap 4 kartu putih, tapi tiap kartu punya visual kecil: tahap persetujuan, hitung mundur gajian, lingkaran sisa cuti, nominal slip yang disembunyikan."
          >
            <Frame>
              <QuickA />
              <Title>Ringkasan</Title>
              <SummaryA />
            </Frame>
          </Col>
          <Col
            title="B. Panel bersih"
            note="Tenang seperti app bank. Menu cepat dalam satu panel putih dengan ikon berwarna tanpa kotak. Ringkasan jadi satu panel 2×2 bergaris tipis: angka besar, warna hanya di ikon."
          >
            <Frame>
              <QuickB />
              <Title>Ringkasan</Title>
              <SummaryB />
            </Frame>
          </Col>
          <Col
            title="C. Sorotan"
            note="Menu cepat berbentuk bulat. Ringkasan punya satu sorotan besar (gajian, dengan sisa hari di bulan ini) lalu tiga baris ringkas dengan angka di kanan. Satu hal paling menonjol, sisanya mudah dibaca."
          >
            <Frame>
              <QuickC />
              <Title>Ringkasan</Title>
              <SummaryC />
            </Frame>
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

/** The top of the white Beranda sheet, with a sliver of the dark top above. */
function Frame({ children }: { children: ReactNode }) {
  return (
    <div className="w-[390px] overflow-hidden rounded-[32px] bg-[#1f0b1d] shadow-[0_30px_60px_-30px_rgba(42,13,39,0.35)]">
      <div className="h-10" />
      <div className="rounded-t-[28px] bg-white px-4 pt-6 pb-7">{children}</div>
    </div>
  );
}

function Title({ children }: { children: ReactNode }) {
  return (
    <p className="mt-9 mb-3 px-1 text-[20px] leading-6 font-bold tracking-[-0.02em]">{children}</p>
  );
}

// ── A. Glossy and visual ────────────────────────────────────────────────────

function QuickA() {
  return (
    <div className="grid grid-cols-4 gap-x-2 gap-y-5">
      {QUICK.map((q) => {
        const c = TONE[q.tone];
        return (
          <div key={q.label} className="flex flex-col items-center gap-2">
            <span
              className="relative flex h-[58px] w-[58px] items-center justify-center overflow-hidden rounded-[20px] text-white"
              style={{
                background: `linear-gradient(160deg, ${c.from}, ${c.to})`,
                boxShadow: `0 10px 18px -10px ${c.to}, inset 0 1px 0 rgb(255 255 255 / 0.35)`,
              }}
            >
              <span className="absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/25 to-transparent" />
              <q.icon size={25} strokeWidth={2.1} className="relative" />
            </span>
            <span className="text-[13px] leading-4 font-semibold">{q.label}</span>
          </div>
        );
      })}
    </div>
  );
}

function CardA({
  label,
  icon: Icon,
  tone,
  children,
}: {
  label: string;
  icon: LucideIcon;
  tone: Tone;
  children: ReactNode;
}) {
  const c = TONE[tone];
  return (
    <div className="flex h-[156px] flex-col rounded-[22px] bg-white p-4 shadow-app-card ring-1 ring-app-line/70">
      <div className="flex items-center gap-2">
        <span
          className="flex h-7 w-7 items-center justify-center rounded-[9px]"
          style={{ background: c.tint, color: c.ink }}
        >
          <Icon size={15} strokeWidth={2.2} />
        </span>
        <span className="text-[14px] font-semibold text-app-ink-2">{label}</span>
      </div>
      <div className="mt-auto">{children}</div>
    </div>
  );
}

function SummaryA() {
  const left = 8;
  const total = 12;
  const r = 22;
  const circ = 2 * Math.PI * r;
  return (
    <div className="grid grid-cols-2 gap-3">
      <CardA label="Pengajuan" icon={Clock3} tone="amber">
        <p className="text-[28px] leading-8 font-bold tracking-[-0.03em]">2</p>
        {/* Approval steps: submitted ✓, manager (current), HR. */}
        <div className="mt-2 flex items-center gap-1">
          <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#12805c] text-white">
            <Check size={10} strokeWidth={3.4} />
          </span>
          <span className="h-0.5 w-4 rounded bg-[#12805c]" />
          <span className="h-4 w-4 rounded-full border-[3px] border-[#d0820a] bg-white" />
          <span className="h-0.5 w-4 rounded bg-app-line" />
          <span className="h-4 w-4 rounded-full bg-app-line" />
        </div>
        <p className="mt-1.5 text-[13px] font-medium text-app-ink-2">Menunggu atasan</p>
      </CardA>
      <CardA label="Gajian" icon={Wallet} tone="magenta">
        <p className="flex items-baseline gap-1">
          <span className="text-[28px] leading-8 font-bold tracking-[-0.03em]">24</span>
          <span className="text-[14px] font-semibold text-app-ink-2">Des</span>
        </p>
        <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-[#fce8f3]">
          <div className="h-full w-[55%] rounded-full bg-[#c4007a]" />
        </div>
        <p className="mt-1.5 text-[13px] font-medium text-app-ink-2">14 hari lagi</p>
      </CardA>
      <CardA label="Sisa cuti" icon={TreePalm} tone="blue">
        <div className="flex items-end justify-between">
          <div>
            <p className="flex items-baseline gap-1">
              <span className="text-[28px] leading-8 font-bold tracking-[-0.03em]">8</span>
              <span className="text-[14px] font-semibold text-app-ink-2">hari</span>
            </p>
            <p className="mt-1 text-[13px] font-medium text-app-ink-2">dari 12</p>
          </div>
          <svg width="54" height="54" viewBox="0 0 54 54" className="-mr-1 -rotate-90">
            <circle cx="27" cy="27" r={r} fill="none" stroke="#e6eefc" strokeWidth="7" />
            <circle
              cx="27"
              cy="27"
              r={r}
              fill="none"
              stroke="#2a5db0"
              strokeWidth="7"
              strokeLinecap="round"
              strokeDasharray={`${(left / total) * circ} ${circ}`}
            />
          </svg>
        </div>
      </CardA>
      <CardA label="Slip gaji" icon={ReceiptText} tone="green">
        <p className="flex items-baseline gap-1">
          <span className="text-[28px] leading-8 font-bold tracking-[-0.03em]">Nov</span>
          <span className="text-[14px] font-semibold text-app-ink-2">2026</span>
        </p>
        <p className="mt-1.5 flex items-center gap-1.5 text-[13px] font-semibold text-app-ink-2">
          Rp ••••••
          <EyeOff size={14} className="text-app-ink-3" />
        </p>
        <span className="mt-1.5 inline-flex rounded-full bg-[#fce8f3] px-2 py-0.5 text-[12px] font-bold text-[#c4007a]">
          Baru terbit
        </span>
      </CardA>
    </div>
  );
}

// ── B. Clean panel ──────────────────────────────────────────────────────────

function QuickB() {
  return (
    <div className="grid grid-cols-4 gap-y-5 rounded-[24px] bg-white px-2 py-5 shadow-[0_1px_2px_rgb(42_13_39/0.06),0_10px_28px_-14px_rgb(42_13_39/0.22)] ring-1 ring-app-line/70">
      {QUICK.map((q) => (
        <div key={q.label} className="flex flex-col items-center gap-2">
          <q.icon size={27} strokeWidth={1.9} style={{ color: TONE[q.tone].ink }} />
          <span className="text-[13px] leading-4 font-semibold">{q.label}</span>
        </div>
      ))}
    </div>
  );
}

function CellB({
  label,
  icon: Icon,
  tone,
  value,
  unit,
  note,
  noteClass,
  className,
}: {
  label: string;
  icon: LucideIcon;
  tone: Tone;
  value: string;
  unit?: string;
  note: string;
  noteClass?: string;
  className?: string;
}) {
  return (
    <div className={cn("p-4", className)}>
      <p className="flex items-center gap-1.5 text-[13px] font-semibold text-app-ink-2">
        <Icon size={15} strokeWidth={2.2} style={{ color: TONE[tone].ink }} />
        {label}
      </p>
      <p className="mt-3 flex items-baseline gap-1">
        <span className="text-[30px] leading-8 font-bold tracking-[-0.035em]">{value}</span>
        {unit && <span className="text-[14px] font-semibold text-app-ink-2">{unit}</span>}
      </p>
      <p className={cn("mt-1 text-[13px] font-medium text-app-ink-2", noteClass)}>{note}</p>
    </div>
  );
}

function SummaryB() {
  return (
    <div className="grid grid-cols-2 overflow-hidden rounded-[24px] bg-white shadow-[0_1px_2px_rgb(42_13_39/0.06),0_10px_28px_-14px_rgb(42_13_39/0.22)] ring-1 ring-app-line/70">
      <CellB
        label="Pengajuan"
        icon={Clock3}
        tone="amber"
        value="2"
        note="Menunggu atasan"
        className="border-r border-b border-app-line"
      />
      <CellB
        label="Gajian"
        icon={Wallet}
        tone="magenta"
        value="24"
        unit="Des"
        note="14 hari lagi"
        className="border-b border-app-line"
      />
      <CellB
        label="Sisa cuti"
        icon={TreePalm}
        tone="blue"
        value="8"
        unit="hari"
        note="3 hari diajukan"
        className="border-r border-app-line"
      />
      <CellB
        label="Slip gaji"
        icon={ReceiptText}
        tone="green"
        value="Nov"
        unit="2026"
        note="Baru terbit"
        noteClass="font-semibold text-app-magenta"
      />
    </div>
  );
}

// ── C. Spotlight ────────────────────────────────────────────────────────────

function QuickC() {
  return (
    <div className="grid grid-cols-4 gap-x-2 gap-y-5">
      {QUICK.map((q) => {
        const c = TONE[q.tone];
        return (
          <div key={q.label} className="flex flex-col items-center gap-2">
            <span
              className="flex h-[56px] w-[56px] items-center justify-center rounded-full"
              style={{
                background: c.tint,
                color: c.ink,
                boxShadow: `inset 0 0 0 1.5px ${c.ink}1f`,
              }}
            >
              <q.icon size={24} strokeWidth={2.1} />
            </span>
            <span className="text-[13px] leading-4 font-semibold">{q.label}</span>
          </div>
        );
      })}
    </div>
  );
}

function SummaryC() {
  const days = Array.from({ length: 31 }, (_, i) => i + 1);
  return (
    <div className="flex flex-col gap-3">
      {/* Spotlight: payday. */}
      <div className="rounded-[24px] bg-[#fce8f3] p-4 pb-4">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2 text-[14px] font-semibold text-[#c4007a]">
            <Wallet size={16} strokeWidth={2.2} />
            Gajian berikutnya
          </span>
          <span className="rounded-full bg-white px-2.5 py-0.5 text-[12px] font-bold text-[#c4007a]">
            14 hari lagi
          </span>
        </div>
        <p className="mt-3 text-[30px] leading-8 font-bold tracking-[-0.035em]">Kamis, 24 Des</p>
        {/* The month as ticks: past days filled, payday marked. */}
        <div className="mt-4 flex items-end gap-[3px]">
          {days.map((d) => (
            <span
              key={d}
              className={cn(
                "flex-1 rounded-full",
                d === 24 ? "h-4 bg-[#c4007a]" : "h-2",
                d !== 24 && (d <= 10 ? "bg-[#c4007a]/45" : "bg-white"),
              )}
            />
          ))}
        </div>
        <div className="mt-1.5 flex justify-between text-[12px] font-medium text-app-ink-2">
          <span>1 Des</span>
          <span>Hari ini, 10 Des</span>
          <span>31 Des</span>
        </div>
      </div>
      {/* The rest: compact rows, value on the right. */}
      <div className="overflow-hidden rounded-[24px] bg-white shadow-app-card ring-1 ring-app-line/70">
        {[
          {
            icon: Clock3,
            tone: "amber" as Tone,
            label: "Pengajuan",
            note: "Menunggu atasan",
            value: "2",
          },
          {
            icon: TreePalm,
            tone: "blue" as Tone,
            label: "Sisa cuti",
            note: "3 hari sedang diajukan",
            value: "8 hari",
          },
          {
            icon: ReceiptText,
            tone: "green" as Tone,
            label: "Slip gaji November",
            note: "Baru terbit",
            value: "",
            brand: true,
          },
        ].map((r, i) => (
          <div key={r.label} className="relative flex items-center gap-3 px-4 py-3.5">
            {i > 0 && <span className="absolute top-0 right-0 left-[64px] h-px bg-app-line" />}
            <span
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px]"
              style={{ background: TONE[r.tone].tint, color: TONE[r.tone].ink }}
            >
              <r.icon size={18} strokeWidth={2.2} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-semibold">{r.label}</p>
              <p
                className={cn(
                  "text-[13px] font-medium",
                  r.brand ? "font-semibold text-app-magenta" : "text-app-ink-2",
                )}
              >
                {r.note}
              </p>
            </div>
            {r.value ? (
              <span className="text-[20px] font-bold tracking-[-0.02em]">{r.value}</span>
            ) : (
              <ChevronRight size={18} className="text-app-ink-3" />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
