/**
 * Design board, round 3 for the Cuti page. The user kept variation 1 of
 * /board/cuti-2 (one white card over option B's tabs and list) and asked:
 * - the period chip fills the row and the filter is an icon-only button;
 * - the top card stays uncrowded but also gives an overview of the other
 *   leave balances (a few, not all) with a "see all" button.
 * Three ways to show that overview. Wulan Santoso's data on 10 Dec 2026.
 */
import { createFileRoute } from "@tanstack/react-router";
import type { ReactNode } from "react";
import {
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
  TreePalm,
} from "lucide-react";
import { cn } from "@/lib/app/cn";
import { IllustratedTile, type IllustratedKey } from "@/components/mobile/illustrated-icons";

export const Route = createFileRoute("/board/cuti-3")({ component: Board });

const HATCH = "repeating-linear-gradient(135deg, #c98ac3 0 2px, #f1dcef 2px 4.5px)";

/** Three other balances worth a glance, with what the number means spelled out. */
const OTHERS: { art: IllustratedKey; name: string; short: string; value: string; note: string }[] =
  [
    {
      art: "sick",
      name: "Cuti sakit",
      short: "Sakit",
      value: "4 hari",
      note: "terpakai tahun ini",
    },
    { art: "menstrual", name: "Cuti haid", short: "Haid", value: "2 hari", note: "sisa bulan ini" },
    {
      art: "marriage",
      name: "Cuti menikah",
      short: "Menikah",
      value: "3 hari",
      note: "per peristiwa",
    },
  ];

function Board() {
  return (
    <div className="min-h-dvh bg-[#e9e3e7] pb-24 text-app-ink">
      <div className="mx-auto max-w-[1440px] px-10 pt-14">
        <img src="/brand/sbp-logo.png" alt="SBP" className="h-8" />
        <h1 className="mt-6 text-[40px] leading-[44px] font-bold tracking-[-0.03em]">
          Halaman Cuti, ringkasan saldo
        </h1>
        <p className="mt-3 max-w-[900px] text-[17px] leading-[26px] text-app-ink-2">
          Dasarnya variasi 1. Baris filter sudah dibenahi: pilihan periode memenuhi lebar, filter
          jadi tombol ikon. Kartu atas tetap fokus ke cuti tahunan, ditambah sekilas saldo cuti lain
          (tiga yang paling sering dipakai) dan tombol untuk melihat semuanya. Keterangan saldo yang
          terbawa ke 2027 pindah ke halaman saldo supaya kartu tidak penuh.
        </p>

        <div className="mt-12 grid grid-cols-3 gap-8">
          <Variant
            n="1"
            title="Baris ringkas di dalam kartu"
            note="Di bawah cuti tahunan ada tiga baris kecil: ikon, nama, angka dengan artinya. Tombol Lihat semua saldo di kaki kartu."
          >
            <Phone>
              <TopRows />
            </Phone>
          </Variant>
          <Variant
            n="2"
            title="Tiga kotak kecil"
            note="Tiga jenis cuti lain jadi kotak berjajar di dalam kartu, ikon di atas angka. Lebih visual, tetap satu kartu. Lihat semua di pojok kanan atas."
          >
            <Phone>
              <TopTiles />
            </Phone>
          </Variant>
          <Variant
            n="3"
            title="Kartu tahunan dan satu baris saldo lain"
            note="Paling lega: kartu cuti tahunan berdiri sendiri, saldo lain cukup satu baris dengan ikon bertumpuk dan ringkasan satu kalimat. Detailnya di Lihat semua."
          >
            <Phone>
              <TopStack />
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
      <p className="mt-2 min-h-[72px] text-[15px] leading-[23px] text-app-ink-2">{note}</p>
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
        <p className="flex-1 text-center text-[17px] font-bold">Cuti</p>
        <span className="w-10" />
      </div>
      <div className="px-5 pt-2">{children}</div>
      <Lower />
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-app-canvas via-app-canvas/95 to-transparent px-5 pt-8 pb-7">
        <div className="flex h-[54px] items-center justify-center gap-2 rounded-full bg-[linear-gradient(180deg,#e8389f,#c4007a)] text-[17px] font-bold text-white shadow-[0_14px_30px_-12px_rgb(232_56_159/0.85)]">
          <TreePalm size={20} strokeWidth={2.2} />
          Ajukan cuti
        </div>
      </div>
    </div>
  );
}

function Meter({ className }: { className?: string }) {
  return (
    <div className={cn("flex h-2 gap-[3px] overflow-hidden rounded-full bg-app-sunken", className)}>
      <span className="rounded-full bg-app-plum" style={{ width: `${(4 / 12) * 100}%` }} />
      <span className="rounded-full" style={{ width: `${(3 / 12) * 100}%`, background: HATCH }} />
    </div>
  );
}

/** Cuti tahunan: the one number that matters, then the bar and one short line. */
function Annual({ compact }: { compact?: boolean }) {
  return (
    <div className={compact ? "" : "p-5 pb-4"}>
      <div className="flex items-center gap-3">
        <IllustratedTile name="leave" size={44} />
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-semibold text-app-ink-2">Cuti tahunan 2026</p>
          <p className="flex items-baseline gap-1.5">
            <span className="text-[28px] leading-9 font-[750] tracking-[-0.04em]">5 hari</span>
            <span className="text-[15px] font-semibold text-app-ink-2">bisa diambil</span>
          </p>
        </div>
      </div>
      <Meter className="mt-4" />
      <p className="mt-2.5 flex gap-3 text-[13.5px] text-app-ink-2">
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-app-plum" />4 terpakai
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full" style={{ background: HATCH }} />3 menunggu
        </span>
        <span className="text-app-ink-3">dari 12 hari</span>
      </p>
    </div>
  );
}

function SeeAll({ label = "Lihat semua saldo" }: { label?: string }) {
  return (
    <div className="flex h-[50px] items-center justify-center gap-1 border-t border-app-line text-[15px] font-semibold text-app-magenta">
      {label} <ChevronRight size={17} />
    </div>
  );
}

function Lower() {
  const rows: {
    month: string;
    items: [string, IllustratedKey, string, "pending" | "approved"][];
  }[] = [
    {
      month: "Januari 2027",
      items: [["Cuti tahunan", "leave", "20 Jan, 1 hari", "approved"]],
    },
    {
      month: "Desember 2026",
      items: [["Cuti tahunan", "leave", "28–30 Des, 3 hari", "pending"]],
    },
    {
      month: "September 2026",
      items: [["Cuti sakit", "sick", "11–15 Sep, 3 hari", "approved"]],
    },
  ];
  return (
    <div className="flex flex-col gap-4 px-5 pt-5">
      <div className="flex rounded-full bg-app-sunken p-1">
        <span className="flex h-10 flex-1 items-center justify-center rounded-full bg-app-surface text-[15px] font-semibold shadow-app-card">
          Pengajuan saya
        </span>
        <span className="flex h-10 flex-1 items-center justify-center text-[15px] font-semibold text-app-ink-2">
          Delegasi
        </span>
      </div>
      {/* Period fills the row; the filter is a round icon button. */}
      <div className="flex gap-2">
        <span className="flex h-10 flex-1 items-center gap-2 rounded-full bg-app-surface px-4 text-[15px] font-semibold shadow-app-card">
          <CalendarDays size={17} className="text-app-ink-2" />
          <span className="flex-1">Semua tahun</span>
          <ChevronDown size={17} className="text-app-ink-3" />
        </span>
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-app-surface shadow-app-card">
          <SlidersHorizontal size={17} />
        </span>
      </div>
      {rows.map((g) => (
        <section key={g.month}>
          <p className="mb-2 px-1 text-[14px] font-semibold text-app-ink-2">{g.month}</p>
          <div className="overflow-hidden rounded-[24px] bg-app-surface shadow-app-card">
            {g.items.map(([n, art, d, s]) => (
              <div key={d} className="flex min-h-[62px] items-center gap-3.5 px-4 py-2.5">
                <IllustratedTile name={art} size={40} />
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

// ── The three tops ─────────────────────────────────────────────────────────

function TopRows() {
  return (
    <div className="overflow-hidden rounded-[26px] bg-app-surface shadow-app-card">
      <Annual />
      <div className="mx-5 border-t border-app-line py-2">
        {OTHERS.map((o) => (
          <div key={o.name} className="flex h-[42px] items-center gap-3">
            <IllustratedTile name={o.art} size={28} />
            <span className="flex-1 truncate text-[15px] font-semibold">{o.name}</span>
            <span className="text-[14px] whitespace-nowrap text-app-ink-2">
              <b className="font-bold text-app-ink tabular-nums">{o.value}</b>{" "}
              {o.note.replace(" tahun ini", "")}
            </span>
          </div>
        ))}
      </div>
      <SeeAll />
    </div>
  );
}

function TopTiles() {
  return (
    <div className="rounded-[26px] bg-app-surface p-5 shadow-app-card">
      <Annual compact />
      <div className="mt-5 flex items-center justify-between">
        <p className="text-[15px] font-bold">Cuti lain</p>
        <span className="flex items-center gap-0.5 text-[14px] font-semibold text-app-magenta">
          Lihat semua <ChevronRight size={16} />
        </span>
      </div>
      <div className="mt-2.5 grid grid-cols-3 gap-2">
        {OTHERS.map((o) => (
          <div key={o.name} className="rounded-[18px] bg-app-canvas px-2.5 py-3">
            <IllustratedTile name={o.art} size={30} />
            <p className="mt-2 text-[13.5px] font-semibold text-app-ink-2">{o.short}</p>
            <p className="text-[18px] leading-6 font-bold tracking-[-0.02em] tabular-nums">
              {o.value}
            </p>
            <p className="text-[12px] leading-4 whitespace-nowrap text-app-ink-3">
              {o.note.replace(" tahun ini", "")}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

function TopStack() {
  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-[26px] bg-app-surface shadow-app-card">
        <Annual />
      </div>
      <div className="flex items-center gap-3 rounded-[22px] bg-app-surface px-4 py-3 shadow-app-card">
        <span className="flex shrink-0 -space-x-2.5">
          {OTHERS.map((o) => (
            <IllustratedTile key={o.art} name={o.art} size={32} className="ring-2 ring-white" />
          ))}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-semibold">Saldo cuti lain</p>
          <p className="truncate text-[13px] text-app-ink-2">Sakit, haid, dan 8 lainnya</p>
        </div>
        <ChevronRight size={20} className="shrink-0 text-app-ink-3" />
      </div>
    </div>
  );
}
