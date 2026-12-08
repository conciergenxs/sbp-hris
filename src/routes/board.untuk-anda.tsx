/**
 * Design board: three treatments for Beranda's "Untuk Anda" cards, with the
 * same content as the app (requests, payday, leave, payslip; a manager's
 * team requests highlighted).
 */
import { createFileRoute } from "@tanstack/react-router";
import type { ReactNode } from "react";
import {
  ChevronRight,
  Clock3,
  ReceiptText,
  TreePalm,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/app/cn";
import { employees } from "@/mocks/data/employees";
import { facePhoto } from "@/mocks/time/photos";

export const Route = createFileRoute("/board/untuk-anda")({
  component: Board,
});

type Tone = "amber" | "magenta" | "blue" | "green" | "plum";
const TONE: Record<Tone, { tint: string; ink: string; glow: string }> = {
  amber: { tint: "#fef4d6", ink: "#a35f00", glow: "rgba(243,183,25,0.35)" },
  magenta: { tint: "#fce8f3", ink: "#c4007a", glow: "rgba(196,0,122,0.25)" },
  blue: { tint: "#e7effc", ink: "#2a5db0", glow: "rgba(42,93,176,0.25)" },
  green: { tint: "#e2f4ec", ink: "#12805c", glow: "rgba(18,128,92,0.25)" },
  plum: { tint: "#f4eaf3", ink: "#652761", glow: "rgba(101,39,97,0.25)" },
};

interface Item {
  icon: LucideIcon;
  tone: Tone;
  label: string;
  value: string;
  unit?: string;
  note: string;
  noteTone?: "brand" | "warn";
}

const ITEMS: Item[] = [
  { icon: Clock3, tone: "amber", label: "Pengajuan", value: "1", note: "Menunggu atasan" },
  {
    icon: Wallet,
    tone: "magenta",
    label: "Gajian",
    value: "24",
    unit: "Des",
    note: "16 hari lagi",
  },
  {
    icon: TreePalm,
    tone: "blue",
    label: "Sisa cuti",
    value: "5",
    unit: "hari",
    note: "2 hari diajukan",
  },
  {
    icon: ReceiptText,
    tone: "green",
    label: "Slip gaji",
    value: "Nov",
    unit: "2026",
    note: "Baru terbit",
    noteTone: "brand",
  },
];

const team = employees.filter((e) => e.managerId === "emp-118").slice(0, 3);

function Board() {
  return (
    <div className="min-h-dvh bg-[#ece6ea] pb-24 text-app-ink">
      <div className="mx-auto max-w-[1360px] px-10 pt-14">
        <img src="/brand/sbp-logo.png" alt="SBP" className="h-8" />
        <h1 className="mt-6 text-[40px] leading-[44px] font-bold tracking-[-0.03em]">
          Untuk Anda, tiga gaya kartu
        </h1>
        <p className="mt-3 max-w-[760px] text-[17px] leading-[26px] text-app-ink-2">
          Isi sama dengan app: pengajuan, gajian, sisa cuti, slip gaji. Opsi B juga menunjukkan
          kartu pengajuan tim untuk manager.
        </p>
        <div className="mt-10 grid grid-cols-3 gap-8">
          <Col
            title="A. Warna lembut"
            note="Setiap kartu berwarna muda sesuai jenisnya, ikonnya besar dan samar di pojok. Ceria tapi tetap tenang."
          >
            <Frame>
              <GridA />
            </Frame>
          </Col>
          <Col
            title="B. Bento"
            note="Ukuran kartu berbeda sesuai pentingnya: gajian melebar dengan kalender kecil, slip gaji jadi baris aksi."
          >
            <Frame>
              <Bento />
            </Frame>
          </Col>
          <Col
            title="C. Putih bercahaya"
            note="Kartu putih bergaris tipis dengan cahaya warna di pojok. Keterangan menjadi pill berwarna."
          >
            <Frame>
              <GridC />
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

/** A 390px-wide slice of the white Beranda sheet. */
function Frame({ children }: { children: ReactNode }) {
  return (
    <div className="w-[390px] rounded-[32px] bg-white px-4 pt-6 pb-6 shadow-[0_30px_60px_-30px_rgba(42,13,39,0.35)]">
      <p className="mb-3 px-1 text-[18px] font-bold tracking-[-0.015em]">Untuk Anda</p>
      {children}
    </div>
  );
}

function Value({ v, unit, size = 28 }: { v: string; unit?: string; size?: number }) {
  return (
    <p className="flex items-baseline gap-1 tabular-nums">
      <span className="font-bold tracking-[-0.03em]" style={{ fontSize: size, lineHeight: 1.1 }}>
        {v}
      </span>
      {unit && <span className="text-[14px] font-semibold text-app-ink-2">{unit}</span>}
    </p>
  );
}

function Faces({ ring }: { ring: string }) {
  return (
    <span className="flex -space-x-1.5">
      {team.map((e) => (
        <img
          key={e.id}
          src={facePhoto(e.id, e.gender)}
          alt=""
          className={cn("h-[22px] w-[22px] rounded-full object-cover ring-2", ring)}
        />
      ))}
    </span>
  );
}

// ── A ───────────────────────────────────────────────────────────────────────

function CardA({ it }: { it: Item }) {
  const c = TONE[it.tone];
  return (
    <div
      className="relative flex h-[132px] flex-col overflow-hidden rounded-[22px] p-4"
      style={{ background: c.tint }}
    >
      <it.icon
        size={88}
        strokeWidth={1.6}
        className="pointer-events-none absolute -right-4 -bottom-5"
        style={{ color: c.ink, opacity: 0.1 }}
      />
      <span
        className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-white"
        style={{ color: c.ink }}
      >
        <it.icon size={16} strokeWidth={2.2} />
      </span>
      <div className="mt-auto">
        <p className="text-[13px] font-semibold" style={{ color: c.ink }}>
          {it.label}
        </p>
        <Value v={it.value} unit={it.unit} size={26} />
        <p className="text-[12.5px] font-medium text-app-ink-2">{it.note}</p>
      </div>
    </div>
  );
}

function GridA() {
  return (
    <div className="grid grid-cols-2 gap-3">
      {ITEMS.map((it) => (
        <CardA key={it.label} it={it} />
      ))}
    </div>
  );
}

// ── B ───────────────────────────────────────────────────────────────────────

function Bento() {
  return (
    <div className="flex flex-col gap-3">
      {/* Payday: wide, with a little calendar tile. */}
      <div className="flex items-center gap-4 rounded-[22px] bg-[linear-gradient(135deg,#3a1236,#652761)] p-4 text-white">
        <span className="flex h-[60px] w-[56px] shrink-0 flex-col items-center justify-center rounded-[16px] bg-white/12">
          <span className="text-[11px] font-bold text-white/70">Des</span>
          <span className="text-[24px] leading-7 font-bold tabular-nums">24</span>
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-medium text-white/70">Gajian berikutnya</p>
          <p className="text-[19px] leading-6 font-bold">Kamis, 24 Des</p>
        </div>
        <span className="rounded-full bg-app-amber px-2.5 py-1 text-[12px] font-bold text-app-plum-night">
          16 hari
        </span>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {[ITEMS[0]!, ITEMS[2]!].map((it) => {
          const c = TONE[it.tone];
          return (
            <div key={it.label} className="flex h-[118px] flex-col rounded-[22px] bg-[#f6f2f5] p-4">
              <div className="flex items-center gap-2">
                <span
                  className="flex h-7 w-7 items-center justify-center rounded-[9px]"
                  style={{ background: c.tint, color: c.ink }}
                >
                  <it.icon size={15} strokeWidth={2.2} />
                </span>
                <span className="text-[13px] font-semibold text-app-ink-2">{it.label}</span>
              </div>
              <div className="mt-auto">
                <Value v={it.value} unit={it.unit} size={26} />
                <p className="text-[12.5px] font-medium text-app-ink-3">{it.note}</p>
              </div>
            </div>
          );
        })}
      </div>
      {/* Payslip: an action row. */}
      <div className="flex items-center gap-3 rounded-[22px] bg-[#f6f2f5] px-4 py-3.5">
        <span
          className="flex h-10 w-10 items-center justify-center rounded-[12px]"
          style={{ background: TONE.green.tint, color: TONE.green.ink }}
        >
          <ReceiptText size={19} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-semibold">Slip gaji November</p>
          <p className="text-[13px] font-semibold text-app-magenta">Baru terbit</p>
        </div>
        <span className="flex items-center gap-0.5 text-[14px] font-semibold text-app-plum">
          Buka <ChevronRight size={16} />
        </span>
      </div>
      <p className="px-1 pt-2 text-[13px] font-semibold text-app-ink-3">Versi manager</p>
      <div className="flex items-center gap-3 rounded-[22px] bg-[linear-gradient(135deg,#c4007a,#652761)] p-4 text-white">
        <span className="flex h-11 w-11 items-center justify-center rounded-[14px] bg-white/15">
          <Users size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-medium text-white/75">Pengajuan tim</p>
          <p className="text-[22px] leading-7 font-bold">9 menunggu</p>
        </div>
        <Faces ring="ring-[#9a1a6f]" />
      </div>
    </div>
  );
}

// ── C ───────────────────────────────────────────────────────────────────────

function CardC({ it }: { it: Item }) {
  const c = TONE[it.tone];
  return (
    <div className="relative flex h-[132px] flex-col overflow-hidden rounded-[22px] border border-app-line bg-white p-4">
      <span
        className="pointer-events-none absolute -top-10 -right-10 h-28 w-28 rounded-full"
        style={{ background: `radial-gradient(circle, ${c.glow} 0%, transparent 70%)` }}
      />
      <div className="relative flex items-center justify-between">
        <span className="text-[13px] font-semibold text-app-ink-2">{it.label}</span>
        <it.icon size={18} strokeWidth={2.1} style={{ color: c.ink }} />
      </div>
      <div className="relative mt-auto">
        <Value v={it.value} unit={it.unit} size={28} />
        <span
          className="mt-1.5 inline-flex rounded-full px-2 py-0.5 text-[12px] font-semibold"
          style={
            it.noteTone === "brand"
              ? { background: TONE.magenta.tint, color: TONE.magenta.ink }
              : { background: c.tint, color: c.ink }
          }
        >
          {it.note}
        </span>
      </div>
    </div>
  );
}

function GridC() {
  return (
    <div className="grid grid-cols-2 gap-3">
      {ITEMS.map((it) => (
        <CardC key={it.label} it={it} />
      ))}
    </div>
  );
}
