/**
 * Design board for the Lembur page top. The user asked:
 * - approved and requested must stand out more than a small legend;
 * - hide "Lembur ditugaskan" from the page;
 * - a way to see overtime pay for earlier months and years. Talenta's
 *   mobile Overtime puts a period filter on top and a summary of what was
 *   submitted and approved for that period; the list follows the period.
 * Three ways to do that. Dewi Nugroho's data on 10 Dec 2026.
 */
import { createFileRoute } from "@tanstack/react-router";
import type { ReactNode } from "react";
import {
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  Hourglass,
  Info,
  Send,
  SlidersHorizontal,
  Timer,
} from "lucide-react";
import { cn } from "@/lib/app/cn";
import { IllustratedTile } from "@/components/mobile/illustrated-icons";
import { PlumCard } from "@/components/mobile/requests";

export const Route = createFileRoute("/board/lembur")({ component: Board });

const HATCH_ON_DARK =
  "repeating-linear-gradient(135deg, rgb(255 255 255 / 0.85) 0 2px, rgb(255 255 255 / 0.25) 2px 4.5px)";

function Board() {
  return (
    <div className="min-h-dvh bg-[#e9e3e7] pb-24 text-app-ink">
      <div className="mx-auto max-w-[1440px] px-10 pt-14">
        <img src="/brand/sbp-logo.png" alt="SBP" className="h-8" />
        <h1 className="mt-6 text-[40px] leading-[44px] font-bold tracking-[-0.03em]">
          Halaman Lembur, ringkasan per periode
        </h1>
        <p className="mt-3 max-w-[900px] text-[17px] leading-[26px] text-app-ink-2">
          Seperti Talenta: satu pilihan periode di atas, ringkasan yang diajukan dan disetujui untuk
          periode itu, dan daftar di bawah ikut periode yang sama. Jadi tidak ada dua pilihan
          periode lagi; di daftar tinggal tombol filter jenis dan status. Lembur ditugaskan sudah
          disembunyikan. Disetujui (hijau) dan menunggu (kuning) sekarang masing-masing punya angka
          sendiri, bukan legenda kecil.
        </p>

        <div className="mt-12 grid grid-cols-3 gap-8">
          <Variant
            n="1"
            title="Periode di kartu, dua kotak status"
            note="Pilihan bulan ada di dalam kartu. Angka besar adalah upah yang sudah disetujui. Di bawahnya dua kotak: disetujui dan menunggu, masing-masing jam, jumlah pengajuan, dan upahnya."
          >
            <Phone>
              <TopTiles />
            </Phone>
          </Variant>
          <Variant
            n="2"
            title="Grafik setahun, ketuk bulannya"
            note="Kartu menampilkan total setahun dan grafik 12 bulan. Ketuk batang untuk memilih bulan, panah untuk ganti tahun. Paling cepat untuk membandingkan bulan dan tahun sebelumnya."
          >
            <Phone>
              <TopChart />
            </Phone>
          </Variant>
          <Variant
            n="3"
            title="Seperti Talenta: diajukan vs disetujui"
            note="Periode jadi baris sendiri di atas kartu (bisa satu bulan atau rentang, misalnya Jan–Des). Kartu membandingkan diajukan dan disetujui berdampingan, upahnya di kaki kartu."
          >
            <Phone>
              <TopTalenta />
            </Phone>
          </Variant>
        </div>
      </div>
    </div>
  );
}

function Variant({
  n,
  title,
  note,
  children,
}: {
  n: string;
  title: string;
  note: string;
  children: ReactNode;
}) {
  return (
    <section>
      <p className="text-[15px] font-bold text-app-magenta">Variasi {n}</p>
      <p className="mt-1 text-[22px] leading-7 font-bold tracking-[-0.02em]">{title}</p>
      <p className="mt-2 min-h-[96px] text-[15px] leading-[23px] text-app-ink-2">{note}</p>
      <div className="mt-4">{children}</div>
    </section>
  );
}

// ── Phone and shared parts ─────────────────────────────────────────────────

function Phone({ children }: { children: ReactNode }) {
  return (
    <div className="sbp-app relative mx-auto h-[844px] w-[390px] overflow-hidden rounded-[46px] border-[7px] border-[#1d0b1b] bg-app-canvas shadow-[0_40px_80px_-30px_rgb(42_13_39/0.5)]">
      <div className="flex h-[50px] items-center justify-between px-8 pt-2 text-[15px] font-semibold">
        <span>10:30</span>
        <span className="h-[26px] w-[110px] rounded-full bg-[#1d0b1b]" />
        <span className="w-[42px]" />
      </div>
      <div className="flex h-[56px] items-center gap-3 px-4">
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-app-plum text-white shadow-app-card">
          <ChevronLeft size={22} strokeWidth={2.4} />
        </span>
        <p className="flex-1 text-center text-[17px] font-bold">Lembur</p>
        <span className="w-10" />
      </div>
      <div className="px-5 pt-2">{children}</div>
      <Lower />
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-app-canvas via-app-canvas/95 to-transparent px-5 pt-8 pb-7">
        <div className="flex h-[54px] items-center justify-center gap-2 rounded-full bg-[linear-gradient(180deg,#e8389f,#c4007a)] text-[17px] font-bold text-white shadow-[0_14px_30px_-12px_rgb(232_56_159/0.85)]">
          <Timer size={20} strokeWidth={2.2} />
          Ajukan lembur
        </div>
      </div>
    </div>
  );
}

/** Green check and amber hourglass, the two states the user wants to see. */
function StateIcon({ s, size = 26 }: { s: "approved" | "pending" | "submitted"; size?: number }) {
  return (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full",
        s === "approved"
          ? "bg-[#3ccf91] text-[#063d27]"
          : s === "pending"
            ? "bg-[#ffc94d] text-[#5c3b00]"
            : "bg-white text-app-plum",
      )}
      style={{ width: size, height: size }}
    >
      {s === "approved" ? (
        <Check size={size * 0.58} strokeWidth={3} />
      ) : s === "submitted" ? (
        <Send size={size * 0.5} strokeWidth={2.6} />
      ) : (
        <Hourglass size={size * 0.5} strokeWidth={2.6} />
      )}
    </span>
  );
}

function Lower() {
  const rows: [string, string, "pending" | "approved"][] = [
    ["Rabu, 9 Desember", "15:30–18:00, 2j 30m", "pending"],
    ["Senin, 7 Desember", "15:30–17:30, 2j", "approved"],
    ["Kamis, 3 Desember", "15:30–18:00, 2j 30m", "approved"],
    ["Selasa, 1 Desember", "15:30–17:30, 2j", "approved"],
  ];
  return (
    <div className="mt-6 flex min-h-[600px] flex-col gap-3 rounded-t-[28px] bg-app-surface px-5 pt-5 shadow-[0_-8px_24px_-12px_rgb(42_13_39/0.12)]">
      <div className="flex items-center justify-between">
        <p className="text-[15px] font-bold">
          Riwayat <span className="font-semibold text-app-ink-3">· 4 pengajuan</span>
        </p>
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-app-sunken">
          <SlidersHorizontal size={16} />
        </span>
      </div>
      <div className="-mx-1">
        {rows.map(([d, sub, s], i) => (
          <div
            key={d}
            className={cn(
              "flex min-h-[64px] items-center gap-3.5 px-1 py-2.5",
              i > 0 && "border-t border-app-line",
            )}
          >
            <IllustratedTile name="overtime" size={40} />
            <div className="min-w-0 flex-1">
              <p className="text-[16px] font-semibold">{d}</p>
              <p className="text-[14px] text-app-ink-2">{sub}</p>
            </div>
            <span
              className={cn(
                "inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[13px] font-bold",
                s === "pending" ? "bg-[#fff1cc] text-[#8a5800]" : "bg-[#dcf4e8] text-[#0f7a55]",
              )}
            >
              {s === "pending" ? (
                <Hourglass size={13} strokeWidth={2.6} />
              ) : (
                <Check size={14} strokeWidth={3} />
              )}
              {s === "pending" ? "Menunggu" : "Disetujui"}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function PeriodChip({ label, light }: { label: string; light?: boolean }) {
  return (
    <span
      className={cn(
        "flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[14.5px] font-semibold",
        light ? "bg-white/14 text-white" : "bg-app-surface shadow-app-card",
      )}
    >
      <CalendarDays size={16} className={light ? "text-white/80" : "text-app-ink-2"} />
      {label}
      <ChevronDown size={16} className={light ? "text-white/70" : "text-app-ink-3"} />
    </span>
  );
}

// ── The three tops ─────────────────────────────────────────────────────────

function TopTiles() {
  const tile = (s: "approved" | "pending", label: string, h: string, pay: string, n: string) => (
    <div className="rounded-[18px] bg-white/12 p-3.5">
      <div className="flex items-center gap-2">
        <StateIcon s={s} size={22} />
        <span className="text-[14px] font-semibold text-white/85">{label}</span>
      </div>
      <p className="mt-2 text-[22px] leading-7 font-[750] tracking-[-0.03em] tabular-nums">{h}</p>
      <p className="text-[14px] leading-5 font-semibold text-white/90 tabular-nums">{pay}</p>
      <p className="text-[13px] leading-[18px] text-white/65">{n}</p>
    </div>
  );
  return (
    <PlumCard className="p-5">
      <div className="flex items-center justify-between">
        <PeriodChip light label="Desember 2026" />
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/14">
          <Eye size={17} />
        </span>
      </div>
      <p className="mt-4 flex items-center gap-1.5 text-[14px] font-semibold text-white/75">
        Upah lembur disetujui <Info size={15} />
      </p>
      <p className="text-[30px] leading-9 font-[750] tracking-[-0.04em] tabular-nums">Rp 393.865</p>
      <div className="mt-4 grid grid-cols-2 gap-2">
        {tile("approved", "Disetujui", "6j 30m", "Rp 394 rb", "3 pengajuan")}
        {tile("pending", "Menunggu", "2j 30m", "±Rp 154 rb", "1 pengajuan")}
      </div>
    </PlumCard>
  );
}

function TopChart() {
  // Approved and pending hours per month of 2026; December is selected.
  const months: [string, number, number][] = [
    ["J", 3, 0],
    ["F", 5, 0],
    ["M", 8, 0],
    ["A", 2, 0],
    ["M", 6, 0],
    ["J", 4, 0],
    ["J", 9, 0],
    ["A", 7, 0],
    ["S", 5, 0],
    ["O", 10, 0],
    ["N", 7.5, 0],
    ["D", 6.5, 2.5],
  ];
  const max = 10;
  return (
    <PlumCard className="p-5">
      <div className="flex items-start justify-between">
        <div>
          <p className="flex items-center gap-1.5 text-[14px] font-semibold text-white/75">
            Upah lembur 2026 <Info size={15} />
          </p>
          <p className="text-[28px] leading-9 font-[750] tracking-[-0.04em] tabular-nums">
            Rp 4,7 jt
          </p>
        </div>
        <span className="flex h-9 items-center rounded-full bg-white/14 text-[14px] font-semibold">
          <span className="flex h-9 w-8 items-center justify-center text-white/80">
            <ChevronLeft size={17} />
          </span>
          2026
          <span className="flex h-9 w-8 items-center justify-center text-white/35">
            <ChevronRight size={17} />
          </span>
        </span>
      </div>
      <div className="mt-4 flex h-[78px] items-end gap-[7px]">
        {months.map(([m, a, p], i) => {
          const sel = i === 11;
          return (
            <div key={i} className="flex flex-1 flex-col items-center gap-1.5">
              <div className="flex h-[60px] w-full flex-col justify-end gap-[2px]">
                {p > 0 && (
                  <span
                    className="w-full rounded-[4px]"
                    style={{ height: `${(p / max) * 60}px`, background: HATCH_ON_DARK }}
                  />
                )}
                <span
                  className={cn("w-full rounded-[4px]", sel ? "bg-white" : "bg-white/35")}
                  style={{ height: `${(a / max) * 60}px` }}
                />
              </div>
              <span
                className={cn(
                  "text-[11px] leading-3",
                  sel ? "font-bold text-white" : "text-white/55",
                )}
              >
                {m}
              </span>
            </div>
          );
        })}
      </div>
      <div className="mt-4 rounded-[18px] bg-white/12 px-3.5 py-3">
        <p className="text-[13px] font-semibold text-white/70">Desember</p>
        <div className="mt-1.5 flex items-center gap-4">
          <span className="flex items-center gap-2">
            <StateIcon s="approved" size={22} />
            <span className="text-[15px] font-bold tabular-nums">6j 30m</span>
            <span className="text-[13px] text-white/70">Rp 394 rb</span>
          </span>
          <span className="flex items-center gap-2">
            <StateIcon s="pending" size={22} />
            <span className="text-[15px] font-bold tabular-nums">2j 30m</span>
          </span>
        </div>
      </div>
    </PlumCard>
  );
}

function TopTalenta() {
  const col = (s: "approved" | "submitted", label: string, n: string, h: string) => (
    <div className="flex-1 px-5 py-4">
      <div className="flex items-center gap-2">
        <StateIcon s={s} size={22} />
        <span className="text-[14px] font-semibold text-white/85">{label}</span>
      </div>
      <p className="mt-2 flex items-baseline gap-1.5">
        <span className="text-[30px] leading-9 font-[750] tracking-[-0.04em] tabular-nums">
          {n}
        </span>
        <span className="text-[14px] font-semibold text-white/70">pengajuan</span>
      </p>
      <p className="text-[13.5px] text-white/70">{h}</p>
    </div>
  );
  return (
    <div className="flex flex-col gap-3">
      <div className="flex">
        <span className="flex h-11 flex-1 items-center gap-2 rounded-full bg-app-surface px-4 text-[15px] font-semibold shadow-app-card">
          <CalendarDays size={17} className="text-app-ink-2" />
          <span className="text-app-ink-2">Periode</span>
          <span className="flex-1">Desember 2026</span>
          <ChevronDown size={17} className="text-app-ink-3" />
        </span>
      </div>
      <PlumCard>
        <div className="flex divide-x divide-white/15 pt-1">
          {col("submitted", "Diajukan", "4", "9j total")}
          {col("approved", "Disetujui", "3", "6j 30m")}
        </div>
        <div className="mx-3 mb-3 flex items-center justify-between rounded-[18px] bg-white/12 px-4 py-3">
          <span className="flex items-center gap-1.5 text-[14px] font-semibold text-white/80">
            Upah disetujui <Info size={15} />
          </span>
          <span className="text-[18px] font-[750] tracking-[-0.02em] tabular-nums">Rp 393.865</span>
        </div>
      </PlumCard>
    </div>
  );
}
