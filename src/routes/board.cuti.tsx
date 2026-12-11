/**
 * Design board for the Cuti (time off) page in the employee app.
 *
 * Top: what is wrong with the page today (numbers that disagree, history
 * that misses leave already taken, cards whose big number means different
 * things). Below: three ways to structure the page, all with Wulan
 * Santoso's real data on 10 Dec 2026, so they can be compared like for like.
 * The board is static: nothing here is wired to the app.
 */
import { createFileRoute } from "@tanstack/react-router";
import type { ReactNode } from "react";
import {
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
  Sparkles,
  TreePalm,
} from "lucide-react";
import { cn } from "@/lib/app/cn";
import { HeroCard } from "@/components/mobile";
import { IllustratedTile } from "@/components/mobile/illustrated-icons";

export const Route = createFileRoute("/board/cuti")({ component: Board });

// ── Wulan's data on Thu 10 Dec 2026 ─────────────────────────────────────────

const HATCH =
  "repeating-linear-gradient(135deg, rgb(255 255 255 / 0.85) 0 2px, rgb(255 255 255 / 0.3) 2px 4.5px)";
const HATCH_LIGHT = "repeating-linear-gradient(135deg, #c98ac3 0 2px, #f1dcef 2px 4.5px)";

type Status = "pending" | "approved";
const STATUS: Record<Status, { label: string; cls: string }> = {
  pending: { label: "Menunggu", cls: "bg-[#fff3d6] text-[#9a6200]" },
  approved: { label: "Disetujui", cls: "bg-[#e0f3ea] text-[#12805c]" },
};

const UPCOMING = [
  {
    day: "28",
    mon: "Des",
    title: "Cuti tahunan",
    sub: "28–30 Des, 3 hari",
    note: "Di Nadia Manurung",
    status: "pending" as Status,
  },
  {
    day: "20",
    mon: "Jan",
    title: "Cuti tahunan",
    sub: "Rabu, 20 Jan 2027, 1 hari",
    note: "41 hari lagi",
    status: "approved" as Status,
  },
];

const HISTORY: { month: string; rows: [string, string][] }[] = [
  {
    month: "September",
    rows: [
      ["Cuti sakit", "11–15 Sep, 3 hari"],
      ["Cuti sakit", "7 Sep, 1 hari"],
    ],
  },
  { month: "Agustus", rows: [["Cuti tahunan", "4 Agu, 1 hari"]] },
  { month: "Februari", rows: [["Cuti tahunan", "10 Feb, 1 hari"]] },
  { month: "Januari", rows: [["Cuti tahunan", "23–27 Jan, 3 hari"]] },
];

const OTHERS: [string, string][] = [
  ["Cuti sakit", "Terpakai 4 hari tahun ini"],
  ["Cuti haid", "Sisa 2 hari bulan ini"],
  ["Cuti menikah", "3 hari, sekali per peristiwa"],
  ["Cuti duka", "2 hari per peristiwa"],
];

// ── Board ──────────────────────────────────────────────────────────────────

function Board() {
  return (
    <div className="min-h-dvh bg-[#e9e3e7] pb-24 text-app-ink">
      <div className="mx-auto max-w-[1440px] px-10 pt-14">
        <img src="/brand/sbp-logo.png" alt="SBP" className="h-8" />
        <h1 className="mt-6 text-[40px] leading-[44px] font-bold tracking-[-0.03em]">
          Halaman Cuti
        </h1>
        <p className="mt-3 max-w-[880px] text-[17px] leading-[26px] text-app-ink-2">
          Karyawan membuka halaman ini untuk tiga hal, berurutan dari yang paling sering: tahu
          berapa hari cuti yang masih bisa diambil, mengajukan cuti, dan memantau pengajuan yang
          sedang berjalan. Riwayat lama dan aturan jenis cuti lain cukup ada, tidak perlu menonjol.
          Semua contoh di bawah memakai data Wulan Santoso hari ini (Kamis, 10 Des 2026).
        </p>

        <Findings />

        <div className="mt-14 grid grid-cols-3 gap-8">
          <Option
            n="A"
            title="Struktur sekarang, info dibenahi"
            note="Urutan tetap: saldo, pengajuan berjalan, jenis cuti lain, riwayat. Angkanya diganti yang benar-benar bisa dipakai, pengajuan yang menunggu dan cuti mendatang naik ke atas, filter dan pilihan tahun dibuang."
          >
            <OptionA />
          </Option>
          <Option
            n="B"
            title="Ala Talenta: saldo di atas, daftar di bawah"
            note="Mengikuti Talenta mobile: saldo semua jenis cuti digeser ke samping, lalu tab Pengajuan saya dan Delegasi (Delegasi hanya muncul untuk yang menerima delegasi) dengan filter periode dan jenis. Paling familiar untuk yang pernah pakai Talenta, tapi saldo cuti tahunan jadi kurang menonjol."
          >
            <OptionB />
          </Option>
          <Option
            n="C"
            title="Rencanakan di kalender"
            note="Saldo jadi satu baris ringkas, isi utamanya kalender: libur nasional, cuti bersama dan cuti saya dalam satu bulan. Ketuk tanggal untuk langsung mengajukan. Ada saran hari kejepit. Paling membantu merencanakan, tapi lebih banyak yang harus dibangun."
          >
            <OptionC />
          </Option>
        </div>

        <section className="mt-16 max-w-[880px] border-t border-black/5 pt-8">
          <p className="text-[22px] leading-7 font-bold tracking-[-0.02em]">
            Berlaku untuk opsi mana pun
          </p>
          <ul className="mt-4 flex flex-col gap-2.5 text-[16px] leading-[24px] text-app-ink-2">
            <li>
              • Halaman Saldo jadi <b className="text-app-ink">Saldo dan aturan</b>: tidak mengulang
              kartu atas, isinya rincian per jenis cuti (jatah, terpakai, berlaku sampai, perlu
              surat dokter atau tidak) dan riwayat saldo.
            </li>
            <li>
              • <b className="text-app-ink">Riwayat lengkap</b> di halaman sendiri, dengan filter
              tahun, jenis dan status. Di halaman Cuti cukup yang terbaru.
            </li>
            <li>
              • Ikon jenis cuti (sakit, haid, menikah, duka…) dibuat ilustrasi seperti quick tools.
            </li>
            <li>• Formulir pengajuan (4 langkah) dibenahi setelah halaman ini disetujui.</li>
          </ul>
        </section>
      </div>
    </div>
  );
}

function Findings() {
  const items: [string, string][] = [
    [
      "Dua angka saldo yang berbeda",
      "Halaman Cuti bilang 8 hari tersisa, formulir bilang 5 hari bisa diajukan. Selisihnya 3 hari yang sedang menunggu persetujuan, tapi itu tidak dijelaskan.",
    ],
    [
      "Peringatan hangus yang salah",
      "Tertulis “5 hari hangus 31 Des”, padahal aturannya sisa sampai 5 hari terbawa ke 2027 dan berlaku sampai 31 Mar. Tidak ada yang hangus.",
    ],
    [
      "Riwayat tidak lengkap",
      "Cuti tahunan yang sudah diambil (23–27 Jan, 10 Feb, 4 Agu) hanya ada di Riwayat saldo, tidak muncul di Riwayat cuti.",
    ],
    [
      "Riwayat dibuka di tahun yang salah",
      "Langsung ke 2027 karena ada cuti di Januari, jadi hanya 1 baris dan pengajuan 28–30 Des yang sedang menunggu tidak kelihatan.",
    ],
    [
      "Angka besar dengan arti berbeda",
      "Di kartu jenis cuti lain, “4 hari” artinya terpakai, “2 hari” artinya sisa, “3 hari” artinya jatah per peristiwa. Ukurannya sama, artinya beda.",
    ],
    [
      "Yang penting tidak ditonjolkan",
      "Cuti yang akan datang dan yang sedang menunggu tercampur di riwayat. “Rincian” dan “Lihat semua” membuka halaman yang sama, yang mengulang kartu atas.",
    ],
  ];
  return (
    <section className="mt-10">
      <p className="text-[15px] font-bold text-app-magenta">Yang ditemukan di halaman sekarang</p>
      <div className="mt-4 grid grid-cols-3 gap-4">
        {items.map(([h, b], i) => (
          <div key={h} className="rounded-[22px] bg-white p-5 shadow-app-card">
            <p className="flex items-center gap-2.5 text-[16px] font-bold">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-app-plum text-[13px] text-white">
                {i + 1}
              </span>
              {h}
            </p>
            <p className="mt-2 text-[15px] leading-[22px] text-app-ink-2">{b}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

function Option({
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
      <p className="text-[15px] font-bold text-app-magenta">Opsi {n}</p>
      <p className="mt-1 text-[22px] leading-7 font-bold tracking-[-0.02em]">{title}</p>
      <p className="mt-2 min-h-[115px] text-[15px] leading-[23px] text-app-ink-2">{note}</p>
      <div className="mt-4">{children}</div>
    </section>
  );
}

// ── Phone parts ────────────────────────────────────────────────────────────

function Phone({ children }: { children: ReactNode }) {
  return (
    <div className="sbp-app relative mx-auto w-[390px] overflow-hidden rounded-[46px] border-[7px] border-[#1d0b1b] bg-app-canvas shadow-[0_40px_80px_-30px_rgb(42_13_39/0.5)]">
      <div className="flex h-[50px] items-center justify-between px-8 pt-2 text-[15px] font-semibold">
        <span>10:30</span>
        <span className="h-[26px] w-[110px] rounded-full bg-[#1d0b1b]" />
        <span className="w-[42px]" />
      </div>
      {children}
    </div>
  );
}

function Top({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <div className="flex h-[56px] items-center gap-3 px-4">
      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-app-plum text-white shadow-app-card">
        <ChevronLeft size={22} strokeWidth={2.4} />
      </span>
      <p className="flex-1 text-center text-[17px] font-bold">{title}</p>
      <span className="flex w-10 justify-end">{action}</span>
    </div>
  );
}

function Cta() {
  return (
    <div className="sticky bottom-0 bg-gradient-to-t from-app-canvas via-app-canvas/95 to-transparent px-5 pt-6 pb-7">
      <div className="flex h-[54px] items-center justify-center gap-2 rounded-full bg-[linear-gradient(180deg,#e8389f,#c4007a)] text-[17px] font-bold text-white shadow-[0_14px_30px_-12px_rgb(232_56_159/0.85)]">
        <TreePalm size={20} strokeWidth={2.2} />
        Ajukan cuti
      </div>
    </div>
  );
}

function Head({ title, action }: { title: string; action?: string }) {
  return (
    <div className="mb-2.5 flex items-baseline justify-between px-1">
      <p className="text-[19px] font-bold tracking-[-0.02em]">{title}</p>
      {action && <p className="text-[15px] font-semibold text-app-magenta">{action}</p>}
    </div>
  );
}

function White({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "overflow-hidden rounded-[24px] bg-app-surface shadow-app-card [&>*+*]:border-t [&>*+*]:border-app-line",
        className,
      )}
    >
      {children}
    </div>
  );
}

function Pill({ s }: { s: Status }) {
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center rounded-full px-2.5 text-[12.5px] font-bold",
        STATUS[s].cls,
      )}
    >
      {STATUS[s].label}
    </span>
  );
}

function DateTile({ day, mon, dim }: { day: string; mon: string; dim?: boolean }) {
  return (
    <span
      className={cn(
        "flex h-[48px] w-[46px] shrink-0 flex-col items-center justify-center rounded-[14px]",
        dim ? "bg-app-sunken" : "bg-app-plum-tint",
      )}
    >
      <span className="text-[18px] leading-5 font-bold tabular-nums">{day}</span>
      <span className="text-[11px] font-bold tracking-wide text-app-ink-2 uppercase">{mon}</span>
    </span>
  );
}

function UpcomingRows() {
  return (
    <>
      {UPCOMING.map((u) => (
        <div key={u.day} className="flex items-center gap-3.5 px-4 py-3.5">
          <DateTile day={u.day} mon={u.mon} />
          <div className="min-w-0 flex-1">
            <p className="text-[16px] font-semibold">{u.title}</p>
            <p className="text-[14px] text-app-ink-2">{u.sub}</p>
            <p className="mt-0.5 text-[13px] text-app-ink-3">{u.note}</p>
          </div>
          <Pill s={u.status} />
        </div>
      ))}
    </>
  );
}

/** Used / pending / free over the year's 12 days. */
function Meter({ dark }: { dark?: boolean }) {
  return (
    <div
      className={cn(
        "flex h-2.5 gap-[3px] overflow-hidden rounded-full",
        dark ? "bg-white/15" : "bg-app-sunken",
      )}
    >
      <span
        className={cn("rounded-full", dark ? "bg-white" : "bg-app-plum")}
        style={{ width: `${(4 / 12) * 100}%` }}
      />
      <span
        className="rounded-full"
        style={{ width: `${(3 / 12) * 100}%`, background: dark ? HATCH : HATCH_LIGHT }}
      />
    </div>
  );
}

// ── Option A ───────────────────────────────────────────────────────────────

function OptionA() {
  return (
    <Phone>
      <Top title="Cuti" />
      <div className="flex flex-col gap-7 px-5 pt-2 pb-2">
        <HeroCard className="pb-5">
          <div className="flex items-center justify-between">
            <p className="text-[15px] font-semibold text-white/75">Cuti tahunan 2026</p>
            <span className="-mr-1 inline-flex h-9 items-center gap-1 rounded-full bg-white/12 pr-2.5 pl-3.5 text-[14px] font-semibold">
              Saldo <ChevronRight size={16} strokeWidth={2.4} />
            </span>
          </div>
          <p className="mt-4 flex items-baseline gap-2">
            <span className="text-[64px] leading-[60px] font-[750] tracking-[-0.05em] tabular-nums">
              5
            </span>
            <span className="text-[17px] font-semibold text-white/80">hari bisa diambil</span>
          </p>
          <div className="mt-5">
            <Meter dark />
          </div>
          <p className="mt-3 flex items-center gap-3 text-[14px] text-white/70">
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-white" />4 terpakai
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full" style={{ background: HATCH }} />3 menunggu
            </span>
            <span>dari 12 hari</span>
          </p>
          <p className="mt-4 border-t border-white/12 pt-3.5 text-[14px] leading-5 text-white/70">
            Sisa sampai 5 hari terbawa ke 2027, berlaku sampai 31 Mar.
          </p>
        </HeroCard>

        <section>
          <Head title="Sedang berjalan" />
          <White>
            <UpcomingRows />
          </White>
        </section>

        <section>
          <Head title="Jenis cuti lain" action="Semua" />
          <White>
            {OTHERS.map(([n, d]) => (
              <div key={n} className="flex min-h-[58px] items-center gap-3 px-4 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="text-[16px] font-semibold">{n}</p>
                  <p className="text-[14px] text-app-ink-2">{d}</p>
                </div>
                <ChevronRight size={18} className="text-app-ink-3" />
              </div>
            ))}
          </White>
        </section>

        <section>
          <Head title="Riwayat 2026" action="Semua" />
          <White>
            {HISTORY.flatMap((g) => g.rows)
              .slice(0, 4)
              .map(([n, d]) => (
                <div key={d} className="flex min-h-[58px] items-center gap-3 px-4 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="text-[16px] font-semibold">{n}</p>
                    <p className="text-[14px] text-app-ink-2">{d}</p>
                  </div>
                  <span className="text-[14px] font-medium text-app-ink-2">Disetujui</span>
                </div>
              ))}
          </White>
        </section>
      </div>
      <Cta />
    </Phone>
  );
}

// ── Option B ───────────────────────────────────────────────────────────────

function OptionB() {
  const balances: [string, string, string][] = [
    ["Cuti sakit", "4", "terpakai 2026"],
    ["Cuti haid", "2", "sisa bulan ini"],
    ["Cuti menikah", "3", "per peristiwa"],
  ];
  const list: { month: string; rows: [string, string, Status][] }[] = [
    { month: "Januari 2027", rows: [["Cuti tahunan", "20 Jan, 1 hari", "approved"]] },
    { month: "Desember 2026", rows: [["Cuti tahunan", "28–30 Des, 3 hari", "pending"]] },
    {
      month: "September 2026",
      rows: [
        ["Cuti sakit", "11–15 Sep, 3 hari", "approved"],
        ["Cuti sakit", "7 Sep, 1 hari", "approved"],
      ],
    },
    { month: "Agustus 2026", rows: [["Cuti tahunan", "4 Agu, 1 hari", "approved"]] },
  ];
  return (
    <Phone>
      <Top title="Cuti" />
      <div className="flex flex-col gap-6 pt-2 pb-2">
        <section>
          <div className="mb-2.5 flex items-baseline justify-between px-6">
            <p className="text-[19px] font-bold tracking-[-0.02em]">Saldo saya</p>
            <p className="text-[15px] font-semibold text-app-magenta">Lihat saldo</p>
          </div>
          <div className="flex gap-3 overflow-hidden px-5">
            <div className="app-hero-surface w-[190px] shrink-0 rounded-[22px] p-4 text-white shadow-app-card">
              <p className="text-[14px] font-semibold text-white/75">Cuti tahunan</p>
              <p className="mt-2 flex items-baseline gap-1.5">
                <span className="text-[34px] leading-9 font-[750] tracking-[-0.04em]">5</span>
                <span className="text-[14px] font-semibold text-white/80">hari bisa diambil</span>
              </p>
              <div className="mt-3">
                <Meter dark />
              </div>
              <p className="mt-2 text-[12.5px] text-white/65">3 menunggu, 4 terpakai</p>
            </div>
            {balances.map(([n, v, c]) => (
              <div
                key={n}
                className="w-[138px] shrink-0 rounded-[22px] bg-app-surface p-4 shadow-app-card"
              >
                <p className="truncate text-[14px] font-semibold text-app-ink-2">{n}</p>
                <p className="mt-2 text-[30px] leading-9 font-[750] tracking-[-0.04em]">
                  {v}
                  <span className="ml-1 text-[14px] font-semibold text-app-ink-2">hari</span>
                </p>
                <p className="mt-1 text-[13px] text-app-ink-3">{c}</p>
              </div>
            ))}
          </div>
        </section>

        <div className="px-5">
          <div className="flex rounded-full bg-app-sunken p-1">
            <span className="flex h-10 flex-1 items-center justify-center rounded-full bg-app-surface text-[15px] font-semibold shadow-app-card">
              Pengajuan saya
            </span>
            <span className="flex h-10 flex-1 items-center justify-center gap-1.5 text-[15px] font-semibold text-app-ink-2">
              Delegasi
              <span className="rounded-full bg-app-magenta px-1.5 text-[12px] font-bold text-white">
                1
              </span>
            </span>
          </div>
          <div className="mt-3 flex gap-2">
            <span className="inline-flex h-9 items-center gap-1.5 rounded-full bg-app-surface px-3.5 text-[14px] font-semibold shadow-app-card">
              <CalendarDays size={15} /> 2026–2027 <ChevronDown size={15} className="opacity-60" />
            </span>
            <span className="inline-flex h-9 items-center gap-1.5 rounded-full bg-app-surface px-3.5 text-[14px] font-semibold shadow-app-card">
              <SlidersHorizontal size={15} /> Filter
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-5 px-5">
          {list.map((g) => (
            <section key={g.month}>
              <p className="mb-2 px-1 text-[14px] font-semibold text-app-ink-2">{g.month}</p>
              <White>
                {g.rows.map(([n, d, s]) => (
                  <div key={d} className="flex min-h-[62px] items-center gap-3.5 px-4 py-2.5">
                    <IllustratedTile name="leave" size={40} />
                    <div className="min-w-0 flex-1">
                      <p className="text-[16px] font-semibold">{n}</p>
                      <p className="text-[14px] text-app-ink-2">{d}</p>
                    </div>
                    <Pill s={s} />
                  </div>
                ))}
              </White>
            </section>
          ))}
        </div>
      </div>
      <Cta />
    </Phone>
  );
}

// ── Option C ───────────────────────────────────────────────────────────────

function OptionC() {
  // December 2026 starts on a Tuesday; weeks start on Monday.
  const cells: (number | null)[] = [null, ...Array.from({ length: 31 }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  const weekend = (d: number) => [5, 6, 12, 13, 19, 20, 26, 27].includes(d);
  const mine = (d: number) => d >= 28 && d <= 30;
  return (
    <Phone>
      <Top title="Cuti" />
      <div className="flex flex-col gap-6 px-5 pt-2 pb-2">
        <div className="flex items-center gap-3.5 rounded-[24px] bg-app-surface p-4 shadow-app-card">
          <IllustratedTile name="leave" size={48} />
          <div className="min-w-0 flex-1">
            <p className="text-[17px] font-bold">
              5 hari <span className="font-semibold text-app-ink-2">bisa diambil</span>
            </p>
            <p className="text-[13.5px] leading-[18px] text-app-ink-2">
              3 menunggu. Sisa sampai 5 hari terbawa ke 2027.
            </p>
          </div>
          <span className="inline-flex h-8 items-center gap-0.5 rounded-full bg-app-sunken pr-2 pl-3 text-[13px] font-semibold">
            Saldo <ChevronRight size={15} />
          </span>
        </div>

        <section className="rounded-[24px] bg-app-surface p-4 shadow-app-card">
          <div className="flex items-center justify-between px-1">
            <p className="text-[18px] font-bold tracking-[-0.02em]">Desember 2026</p>
            <div className="flex gap-1.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-app-sunken">
                <ChevronLeft size={17} />
              </span>
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-app-sunken">
                <ChevronRight size={17} />
              </span>
            </div>
          </div>
          <div className="mt-3 grid grid-cols-7 text-center text-[12px] font-semibold text-app-ink-3">
            {["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"].map((d) => (
              <span key={d}>{d}</span>
            ))}
          </div>
          <div className="mt-1.5 grid grid-cols-7 gap-y-1">
            {cells.map((d, i) =>
              d === null ? (
                <span key={`e${i}`} />
              ) : (
                <span key={d} className="flex h-10 items-center justify-center">
                  <span
                    className={cn(
                      "relative flex h-9 w-9 items-center justify-center rounded-full text-[15px] font-semibold tabular-nums",
                      weekend(d) && "text-app-ink-3",
                      d === 10 && "ring-2 ring-app-plum",
                      d === 25 && "bg-[#fde7eb] text-[#be2848]",
                      d === 24 && "bg-[#fff3d6] text-[#9a6200]",
                      mine(d) && "text-app-plum",
                      d === 31 && "border-2 border-dashed border-[#c98ac3] text-app-plum",
                    )}
                    style={mine(d) ? { background: HATCH_LIGHT } : undefined}
                  >
                    {mine(d) ? <span className="rounded bg-white/85 px-1">{d}</span> : d}
                  </span>
                </span>
              ),
            )}
          </div>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 border-t border-app-line px-1 pt-3 text-[12.5px] font-medium text-app-ink-2">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#f07d96]" /> Libur
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#f0b43c]" /> Cuti bersama
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: HATCH_LIGHT }} />
              Cuti saya
            </span>
          </div>
          <p className="mt-2 px-1 text-[12.5px] text-app-ink-3">
            Ketuk tanggal untuk mulai mengajukan.
          </p>
        </section>

        <div className="flex gap-3 rounded-[20px] bg-[#fff6e0] px-4 py-3.5">
          <Sparkles size={18} className="mt-0.5 shrink-0 text-[#c98a1a]" />
          <p className="text-[14px] leading-5 text-[#6b4a00]">
            Tambah <b>31 Des</b> (1 hari) dan kamu libur <b>11 hari</b> berturut-turut, 24 Des – 3
            Jan.
          </p>
        </div>

        <section>
          <Head title="Bulan ini" />
          <White>
            <div className="flex items-center gap-3.5 px-4 py-3">
              <DateTile day="24" mon="Des" dim />
              <div className="flex-1">
                <p className="text-[16px] font-semibold">Cuti bersama Natal</p>
                <p className="text-[14px] text-app-ink-2">Kamis, memotong saldo</p>
              </div>
            </div>
            <div className="flex items-center gap-3.5 px-4 py-3">
              <DateTile day="25" mon="Des" dim />
              <div className="flex-1">
                <p className="text-[16px] font-semibold">Hari Raya Natal</p>
                <p className="text-[14px] text-app-ink-2">Jumat, libur nasional</p>
              </div>
            </div>
            <div className="flex items-center gap-3.5 px-4 py-3">
              <DateTile day="28" mon="Des" />
              <div className="flex-1">
                <p className="text-[16px] font-semibold">Cuti tahunan</p>
                <p className="text-[14px] text-app-ink-2">28–30 Des, 3 hari</p>
              </div>
              <Pill s="pending" />
            </div>
          </White>
        </section>
      </div>
      <Cta />
    </Phone>
  );
}
