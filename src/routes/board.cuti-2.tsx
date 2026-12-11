/**
 * Design board, round 2 for the Cuti page. The user picked option B of
 * /board/cuti (Talenta's structure: tabs "Pengajuan saya / Delegasi",
 * period and filter chips, the request list) but not its top, a row of
 * balance cards scrolling sideways. Four other tops, each over the same
 * lower half, with Wulan Santoso's data on 10 Dec 2026.
 */
import { createFileRoute } from "@tanstack/react-router";
import type { ReactNode } from "react";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  SlidersHorizontal,
  TreePalm,
} from "lucide-react";
import { cn } from "@/lib/app/cn";
import { IllustratedTile } from "@/components/mobile/illustrated-icons";

export const Route = createFileRoute("/board/cuti-2")({ component: Board });

const HATCH_DARK =
  "repeating-linear-gradient(135deg, rgb(255 255 255 / 0.85) 0 2px, rgb(255 255 255 / 0.3) 2px 4.5px)";
const HATCH = "repeating-linear-gradient(135deg, #c98ac3 0 2px, #f1dcef 2px 4.5px)";

function Board() {
  return (
    <div className="min-h-dvh bg-[#e9e3e7] pb-24 text-app-ink">
      <div className="mx-auto max-w-[1840px] px-10 pt-14">
        <img src="/brand/sbp-logo.png" alt="SBP" className="h-8" />
        <h1 className="mt-6 text-[40px] leading-[44px] font-bold tracking-[-0.03em]">
          Halaman Cuti, bagian atas
        </h1>
        <p className="mt-3 max-w-[900px] text-[17px] leading-[26px] text-app-ink-2">
          Struktur opsi B tetap: tab Pengajuan saya dan Delegasi, filter periode dan jenis, lalu
          daftar pengajuan. Yang berubah hanya bagian atas. Semuanya menjawab satu pertanyaan dulu,
          “masih bisa cuti berapa hari?”, lalu saldo jenis cuti lain bisa dibuka dari situ. Data
          Wulan Santoso, Kamis 10 Des 2026.
        </p>

        <div className="mt-12 grid grid-cols-4 gap-8">
          <Variant
            n="1"
            title="Satu kartu putih"
            note="Satu kartu tenang: ikon cuti, angka yang bisa diambil, garis tipis, satu kalimat keterangan. Saldo jenis lain jadi baris di kaki kartu."
          >
            <Phone>
              <Top />
              <div className="px-5 pt-2">
                <CardTop />
              </div>
              <Lower />
            </Phone>
          </Variant>
          <Variant
            n="2"
            title="Atas gelap, menyatu"
            note="Seperti Beranda: latar plum di belakang judul, angka saldo langsung di situ tanpa kartu. Tab dan daftar ada di lembar putih yang naik menutupinya."
          >
            <Phone dark>
              <DarkTop />
              <div className="-mt-6 rounded-t-[32px] bg-app-canvas pt-1">
                <Lower />
              </div>
            </Phone>
          </Variant>
          <Variant
            n="3"
            title="Tiga angka sejajar"
            note="Paling ringkas: bisa diambil, menunggu, terpakai dalam satu baris, angka pertama paling menonjol. Cocok kalau yang dicari cuma angka."
          >
            <Phone>
              <Top />
              <div className="px-5 pt-2">
                <StatsTop />
              </div>
              <Lower />
            </Phone>
          </Variant>
          <Variant
            n="4"
            title="Saldo jadi tab sendiri"
            note="Bagian atas hanya satu baris ringkas di bawah judul. Rincian semua saldo pindah ke tab Saldo, sejajar dengan Pengajuan saya, jadi tidak ada lagi halaman terpisah."
          >
            <Phone>
              <Top />
              <div className="px-5 pt-1">
                <LineTop />
              </div>
              <Lower tabs={["Pengajuan", "Saldo", "Delegasi"]} />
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
      <p className="mt-2 min-h-[92px] text-[15px] leading-[23px] text-app-ink-2">{note}</p>
      <div className="mt-4">{children}</div>
    </section>
  );
}

// ── Phone parts ────────────────────────────────────────────────────────────

function Phone({ children, dark }: { children: ReactNode; dark?: boolean }) {
  return (
    <div
      className={cn(
        "sbp-app relative mx-auto h-[844px] w-[390px] overflow-hidden rounded-[46px] border-[7px] border-[#1d0b1b] shadow-[0_40px_80px_-30px_rgb(42_13_39/0.5)]",
        dark ? "app-hero-surface" : "bg-app-canvas",
      )}
    >
      <div
        className={cn(
          "flex h-[50px] items-center justify-between px-8 pt-2 text-[15px] font-semibold",
          dark && "text-white",
        )}
      >
        <span>10:30</span>
        <span className="h-[26px] w-[110px] rounded-full bg-[#1d0b1b]" />
        <span className="w-[42px]" />
      </div>
      {children}
      <Cta />
    </div>
  );
}

function Top({ dark }: { dark?: boolean }) {
  return (
    <div className="flex h-[56px] items-center gap-3 px-4">
      <span
        className={cn(
          "flex h-10 w-10 items-center justify-center rounded-full",
          dark ? "bg-white/12 text-white" : "bg-app-plum text-white shadow-app-card",
        )}
      >
        <ChevronLeft size={22} strokeWidth={2.4} />
      </span>
      <p className={cn("flex-1 text-center text-[17px] font-bold", dark && "text-white")}>Cuti</p>
      <span className="w-10" />
    </div>
  );
}

function Cta() {
  return (
    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-app-canvas via-app-canvas/95 to-transparent px-5 pt-8 pb-7">
      <div className="flex h-[54px] items-center justify-center gap-2 rounded-full bg-[linear-gradient(180deg,#e8389f,#c4007a)] text-[17px] font-bold text-white shadow-[0_14px_30px_-12px_rgb(232_56_159/0.85)]">
        <TreePalm size={20} strokeWidth={2.2} />
        Ajukan cuti
      </div>
    </div>
  );
}

/** Used 4, pending 3 of 12. */
function Meter({ dark, className }: { dark?: boolean; className?: string }) {
  return (
    <div
      className={cn(
        "flex h-2 gap-[3px] overflow-hidden rounded-full",
        dark ? "bg-white/15" : "bg-app-sunken",
        className,
      )}
    >
      <span
        className={cn("rounded-full", dark ? "bg-white" : "bg-app-plum")}
        style={{ width: `${(4 / 12) * 100}%` }}
      />
      <span
        className="rounded-full"
        style={{ width: `${(3 / 12) * 100}%`, background: dark ? HATCH_DARK : HATCH }}
      />
    </div>
  );
}

// ── The shared lower half (option B) ───────────────────────────────────────

function Lower({ tabs = ["Pengajuan saya", "Delegasi"] }: { tabs?: string[] }) {
  const rows: { month: string; items: [string, string, "pending" | "approved"][] }[] = [
    { month: "Januari 2027", items: [["Cuti tahunan", "20 Jan, 1 hari", "approved"]] },
    { month: "Desember 2026", items: [["Cuti tahunan", "28–30 Des, 3 hari", "pending"]] },
    {
      month: "September 2026",
      items: [
        ["Cuti sakit", "11–15 Sep, 3 hari", "approved"],
        ["Cuti sakit", "7 Sep, 1 hari", "approved"],
      ],
    },
  ];
  return (
    <div className="flex flex-col gap-4 px-5 pt-5">
      <div className="flex rounded-full bg-app-sunken p-1">
        {tabs.map((t, i) => (
          <span
            key={t}
            className={cn(
              "flex h-10 flex-1 items-center justify-center rounded-full text-[15px] font-semibold",
              i === 0 ? "bg-app-surface shadow-app-card" : "text-app-ink-2",
            )}
          >
            {t}
          </span>
        ))}
      </div>
      <div className="flex gap-2">
        <span className="inline-flex h-9 items-center gap-1.5 rounded-full bg-app-surface px-3.5 text-[14px] font-semibold shadow-app-card">
          <CalendarDays size={15} /> Semua tahun <ChevronDown size={15} className="opacity-60" />
        </span>
        <span className="inline-flex h-9 items-center gap-1.5 rounded-full bg-app-surface px-3.5 text-[14px] font-semibold shadow-app-card">
          <SlidersHorizontal size={15} /> Filter
        </span>
      </div>
      {rows.map((g) => (
        <section key={g.month}>
          <p className="mb-2 px-1 text-[14px] font-semibold text-app-ink-2">{g.month}</p>
          <div className="overflow-hidden rounded-[24px] bg-app-surface shadow-app-card [&>*+*]:border-t [&>*+*]:border-app-line">
            {g.items.map(([n, d, s]) => (
              <div key={d} className="flex min-h-[62px] items-center gap-3.5 px-4 py-2.5">
                <IllustratedTile name="leave" size={40} />
                <div className="min-w-0 flex-1">
                  <p className="text-[16px] font-semibold">{n}</p>
                  <p className="text-[14px] text-app-ink-2">{d}</p>
                </div>
                <span
                  className={cn(
                    "inline-flex h-6 items-center rounded-full px-2.5 text-[12.5px] font-bold",
                    s === "pending" ? "bg-[#fff3d6] text-[#9a6200]" : "bg-[#e0f3ea] text-[#12805c]",
                  )}
                >
                  {s === "pending" ? "Menunggu" : "Disetujui"}
                </span>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

// ── The four tops ──────────────────────────────────────────────────────────

function CardTop() {
  return (
    <div className="overflow-hidden rounded-[26px] bg-app-surface shadow-app-card">
      <div className="p-5 pb-4">
        <div className="flex items-center gap-3">
          <IllustratedTile name="leave" size={44} />
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-semibold text-app-ink-2">Cuti tahunan 2026</p>
            <p className="flex items-baseline gap-1.5">
              <span className="text-[30px] leading-9 font-[750] tracking-[-0.04em]">5 hari</span>
              <span className="text-[15px] font-semibold text-app-ink-2">bisa diambil</span>
            </p>
          </div>
        </div>
        <Meter className="mt-4" />
        <p className="mt-2.5 text-[14px] leading-5 text-app-ink-2">
          4 terpakai, 3 menunggu, dari 12 hari. Sisa sampai 5 hari terbawa ke 2027.
        </p>
      </div>
      <div className="flex h-[52px] items-center justify-between border-t border-app-line px-5 text-[15px] font-semibold">
        Saldo cuti lain
        <span className="flex items-center gap-1 text-app-ink-3">
          10 jenis <ChevronRight size={17} />
        </span>
      </div>
    </div>
  );
}

function DarkTop() {
  return (
    <div className="pb-10 text-white">
      <Top dark />
      <div className="px-6 pt-3">
        <p className="text-[15px] font-semibold text-white/70">Cuti tahunan 2026</p>
        <p className="mt-1 flex items-baseline gap-2">
          <span className="text-[52px] leading-[52px] font-[750] tracking-[-0.05em]">5</span>
          <span className="text-[17px] font-semibold text-white/80">hari bisa diambil</span>
        </p>
        <Meter dark className="mt-4" />
        <div className="mt-3 flex items-center justify-between">
          <p className="text-[14px] text-white/65">4 terpakai, 3 menunggu, dari 12</p>
          <span className="inline-flex h-8 items-center gap-0.5 rounded-full bg-white/12 pr-2 pl-3 text-[13px] font-semibold backdrop-blur-md">
            Semua saldo <ChevronRight size={15} />
          </span>
        </div>
      </div>
    </div>
  );
}

function StatsTop() {
  const stats: [string, string, string][] = [
    ["5", "Bisa diambil", "text-app-ink"],
    ["3", "Menunggu", "text-[#9a6200]"],
    ["4", "Terpakai", "text-app-ink-2"],
  ];
  return (
    <div className="rounded-[26px] bg-app-surface p-5 shadow-app-card">
      <div className="flex items-center justify-between">
        <p className="text-[15px] font-semibold text-app-ink-2">Cuti tahunan 2026, 12 hari</p>
        <span className="flex items-center gap-0.5 text-[14px] font-semibold text-app-magenta">
          Semua saldo <ChevronRight size={16} />
        </span>
      </div>
      <div className="mt-4 grid grid-cols-3 items-end">
        {stats.map(([v, l, c], i) => (
          <div key={l} className={cn("px-1", i > 0 && "border-l border-app-line pl-4")}>
            <p
              className={cn(
                "leading-9 font-[750] tracking-[-0.04em] tabular-nums",
                i === 0 ? "text-[34px]" : "text-[26px]",
                c,
              )}
            >
              {v}
            </p>
            <p className="text-[13.5px] font-medium text-app-ink-2">{l}</p>
          </div>
        ))}
      </div>
      <p className="mt-4 rounded-[14px] bg-app-sunken px-3.5 py-2.5 text-[13.5px] leading-[19px] text-app-ink-2">
        Sisa sampai 5 hari terbawa ke 2027, berlaku sampai 31 Mar.
      </p>
    </div>
  );
}

function LineTop() {
  return (
    <div className="flex items-center gap-3 rounded-[22px] bg-app-surface px-4 py-3.5 shadow-app-card">
      <IllustratedTile name="leave" size={40} />
      <div className="min-w-0 flex-1">
        <p className="text-[16px] font-bold">
          5 hari <span className="font-semibold text-app-ink-2">cuti tahunan bisa diambil</span>
        </p>
        <Meter className="mt-2" />
      </div>
    </div>
  );
}
