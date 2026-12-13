/**
 * Design board: resigning from ESS, end to end, in step with the dashboard's
 * Offboarding page.
 *
 * What the law asks (PP 35/2021) decides what the form asks: a written
 * resignation (the app writes the letter from the person's data and they sign
 * it on the phone), at least 30 days ahead, and working on until the last day
 * (the offboarding list). Beyond that the form only asks the reason (HR's
 * records, the same choices as the exit interview) and where to send the
 * final documents. No free notes, no chat.
 *
 * Demo person: Wulan Santoso, AR & Billing Staff at Head Office Asemka,
 * joined 19 Dec 2022; manager Nadia Manurung, HR Rina Kartika.
 */
import { createFileRoute } from "@tanstack/react-router";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Check, ChevronLeft, ChevronRight, Clock3, Download, PenLine, Star } from "lucide-react";
import { cn } from "@/lib/app/cn";

export const Route = createFileRoute("/board/resign")({
  component: Board,
});

// ── Board ─────────────────────────────────────────────────────────────────

function Board() {
  return (
    <div className="min-h-dvh bg-[#e9e3e7] pb-24 text-app-ink">
      <div className="mx-auto max-w-[1560px] px-10 pt-14">
        <img src="/brand/sbp-logo.png" alt="SBP" className="h-8" />
        <h1 className="mt-6 text-[40px] leading-[44px] font-bold tracking-[-0.03em]">
          Pengunduran diri di ESS
        </h1>
        <p className="mt-3 max-w-[920px] text-[17px] leading-[26px] text-app-ink-2">
          Karyawan hanya mengisi yang memang wajib, menandatangani suratnya di HP, lalu mengikuti
          satu daftar sampai hari terakhir. Setiap tahap di ESS sama dengan status di halaman
          Offboarding dashboard.
        </p>

        <Required />
        <SyncMap />

        <Section
          tag="1"
          title="Mengajukan"
          body="Empat langkah, satu pertanyaan per layar. Semua wajib diisi."
          screens={[
            [
              "Hari terakhir",
              "Tanggal sebelum batas 30 hari tidak bisa dipilih.",
              <PickDay key="a" />,
            ],
            ["Alasan", "Pilihan yang sama dengan exit interview.", <Reason key="b" />],
            ["Surat", "Dibuat dari data Anda. Tinggal tanda tangan.", <Letter key="c" />],
            ["Kirim", "Periksa, dan ke mana dokumen akhir dikirim.", <Review key="d" />],
          ]}
        />

        <Section
          tag="2"
          title="Persetujuan"
          body="Atasan lalu HR, sama seperti di dashboard. Atasan membaca surat yang sama dengan yang ditandatangani karyawan."
          screens={[
            ["Menunggu", "Siapa yang sedang meninjau. Masih bisa dibatalkan.", <Waiting key="a" />],
            ["Dilihat atasan", "Di menu Persetujuan ESS Nadia.", <ManagerView key="b" />],
            ["Tidak disetujui", "Catatan dari atasan sampai ke karyawan.", <Rejected key="c" />],
            [
              "Disetujui",
              "Surat sudah ditandatangani HR. Offboarding disiapkan.",
              <Approved key="d" />,
            ],
          ]}
        />

        <Section
          tag="3"
          title="Offboarding sampai selesai"
          body="Begitu HR menekan Mulai di dashboard, daftar ini muncul. Centang dari PIC di dashboard langsung terlihat di sini."
          screens={[
            [
              "Sebelum hari terakhir",
              "Satu daftar. Hanya yang perlu dikerjakan karyawan.",
              <Offboarding key="a" />,
            ],
            [
              "Exit interview",
              "Tiga pertanyaan. Alasan diambil dari pengajuan.",
              <ExitInterview key="b" />,
            ],
            [
              "Pembayaran akhir",
              "Perkiraan dari Payroll, angka yang sama dengan dashboard.",
              <FinalPay key="c" />,
            ],
            ["Selesai", "Akses terbatas 90 hari untuk dokumen.", <Done key="d" />],
          ]}
        />
      </div>
    </div>
  );
}

function Section({
  tag,
  title,
  body,
  screens,
}: {
  tag: string;
  title: string;
  body: string;
  screens: [string, string, ReactNode][];
}) {
  return (
    <section className="mt-12 border-t border-black/5 pt-10">
      <p className="text-[15px] font-bold text-app-magenta">Tahap {tag}</p>
      <p className="mt-1 text-[28px] leading-8 font-bold tracking-[-0.02em]">{title}</p>
      <p className="mt-3 max-w-[920px] text-[15px] leading-[23px] text-app-ink-2">{body}</p>
      <div className="mt-8 grid grid-cols-4 gap-6">
        {screens.map(([t, d, phone]) => (
          <div key={t}>
            <p className="text-[17px] font-bold">{t}</p>
            <p className="mt-1 min-h-[42px] text-[14px] leading-[21px] text-app-ink-2">{d}</p>
            <div className="mt-4">
              <Phone>{phone}</Phone>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

// ── What is required, and the sync with the dashboard ────────────────────

const RULES = [
  [
    "Tertulis",
    "PP 35/2021 mewajibkan permohonan tertulis.",
    "App membuat surat dari data karyawan, karyawan tanda tangan di HP. Surat yang sama dibuka HR di dashboard.",
  ],
  [
    "Paling lambat 30 hari sebelumnya",
    "Supaya perusahaan sempat mencari pengganti dan serah terima.",
    "Tanggal sebelum batas tidak bisa dipilih. Kalau perlu lebih cepat, karyawan bicara dengan atasan dulu.",
  ],
  [
    "Tetap bekerja sampai hari terakhir",
    "Termasuk serah terima dan mengembalikan barang kantor.",
    "Menjadi daftar Sebelum hari terakhir di tahap offboarding.",
  ],
] as const;

function Required() {
  return (
    <section className="mt-12 border-t border-black/5 pt-10">
      <p className="text-[15px] font-bold text-app-magenta">Yang wajib</p>
      <p className="mt-1 text-[28px] leading-8 font-bold tracking-[-0.02em]">
        Aturan yang membentuk formnya
      </p>
      <div className="mt-8 grid grid-cols-3 gap-4">
        {RULES.map(([t, why, app]) => (
          <div key={t} className="rounded-[24px] bg-white p-6 shadow-app-card">
            <p className="text-[18px] font-bold">{t}</p>
            <p className="mt-1 text-[14px] leading-[21px] text-app-ink-2">{why}</p>
            <p className="mt-4 border-t border-app-line pt-4 text-[14px] leading-[21px]">
              <span className="font-bold text-app-magenta">Di app: </span>
              {app}
            </p>
          </div>
        ))}
      </div>
      <p className="mt-4 max-w-[920px] text-[14px] leading-[21px] text-app-ink-2">
        Selain itu form hanya menanyakan alasan (untuk catatan HR) dan email pribadi, karena akun
        kantor ditutup setelah hari terakhir. Catatan bebas dan unggah dokumen tidak diminta.
      </p>
    </section>
  );
}

const SYNC = [
  ["Menunggu persetujuan", "Requests", "Atasan, lalu HR", true],
  ["Tidak disetujui", "Cancelled · Rejected", "Atasan atau HR, dengan catatan", false],
  ["Dibatalkan", "Cancelled · Withdrawn", "Karyawan, sebelum disetujui", true],
  ["Disetujui", "Ready to offboard", "HR memeriksa daftar, lalu Mulai", true],
  ["Offboarding", "In progress", "Karyawan dan PIC", false],
  ["Selesai", "Completed", "HR menyelesaikan", false],
] as const;

const NEW_IN_DASHBOARD = [
  "Surat yang ditandatangani karyawan tampil di menu Resignation letter.",
  "Catatan penolakan tampil di ESS, seperti yang sudah dijanjikan di dialog Tolak.",
  "Exit interview diisi di ESS. Setelah dikirim, tugasnya selesai sendiri.",
  "Akses ESS jadi terbatas 90 hari setelah hari terakhir, bukan langsung ditutup.",
] as const;

function SyncMap() {
  return (
    <section className="mt-12 border-t border-black/5 pt-10">
      <p className="text-[15px] font-bold text-app-magenta">Sinkron</p>
      <p className="mt-1 text-[28px] leading-8 font-bold tracking-[-0.02em]">
        Status di ESS dan dashboard
      </p>
      <div className="mt-8 grid grid-cols-[1.4fr_1fr] gap-6">
        <div className="overflow-hidden rounded-[24px] bg-white shadow-app-card">
          <div className="grid grid-cols-[1fr_1fr_1.2fr_110px] gap-4 border-b border-app-line px-6 py-3 text-[13px] font-bold text-app-ink-2">
            <span>Di ESS</span>
            <span>Di dashboard</span>
            <span>Yang bergerak</span>
            <span>Sekarang</span>
          </div>
          {SYNC.map(([ess, dash, who, ok]) => (
            <div
              key={ess}
              className="grid grid-cols-[1fr_1fr_1.2fr_110px] gap-4 border-b border-app-line/70 px-6 py-3.5 text-[15px] last:border-0"
            >
              <span className="font-bold">{ess}</span>
              <span>{dash}</span>
              <span className="text-app-ink-2">{who}</span>
              <span
                className={cn(
                  "text-[13px] font-bold",
                  ok ? "text-app-success" : "text-app-warning",
                )}
              >
                {ok ? "Sudah sinkron" : "Belum tampil"}
              </span>
            </div>
          ))}
        </div>
        <div className="rounded-[24px] bg-white p-6 shadow-app-card">
          <p className="text-[18px] font-bold">Yang ditambah di dashboard</p>
          <div className="mt-3 flex flex-col">
            {NEW_IN_DASHBOARD.map((x) => (
              <div key={x} className="flex gap-3 border-t border-app-line/70 py-3 first:border-0">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-app-magenta-tint text-app-magenta">
                  <Check size={12} strokeWidth={3} />
                </span>
                <p className="text-[14px] leading-[21px]">{x}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

// ── Phone parts ───────────────────────────────────────────────────────────

function Phone({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.8);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setScale(el.clientWidth / 390));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div
      ref={box}
      className="relative aspect-[390/844] overflow-hidden rounded-[36px] bg-app-canvas shadow-[0_30px_60px_-30px_rgb(40_0_30/0.45)] ring-1 ring-black/5"
    >
      <div
        className="absolute top-0 left-0 h-[844px] w-[390px] origin-top-left overflow-hidden"
        style={{ transform: `scale(${scale})` }}
      >
        {children}
      </div>
    </div>
  );
}

function StatusBar({ light }: { light?: boolean }) {
  return (
    <div
      className={cn(
        "relative flex h-[54px] shrink-0 items-end justify-between px-8 pb-2 text-[16px] font-semibold",
        light && "text-white",
      )}
    >
      <span className="tabular-nums">09:41</span>
      <span className="flex items-center gap-1.5">
        <span className={cn("h-2.5 w-4 rounded-[3px]", light ? "bg-white/85" : "bg-app-ink/85")} />
        <span
          className={cn(
            "h-3 w-6 rounded-[4px] border p-[1.5px]",
            light ? "border-white/50" : "border-app-ink/50",
          )}
        >
          <span
            className={cn("block h-full w-3/4 rounded-[2px]", light ? "bg-white" : "bg-app-ink")}
          />
        </span>
      </span>
    </div>
  );
}

function Back({ light }: { light?: boolean }) {
  return (
    <span
      className={cn(
        "flex h-10 w-10 shrink-0 items-center justify-center rounded-full",
        light ? "bg-white/14 text-white" : "bg-app-surface text-app-ink shadow-app-card",
      )}
    >
      <ChevronLeft size={20} strokeWidth={2.1} />
    </span>
  );
}

/** A plain screen: status bar, a header with a back button, the body, an optional footer. */
function Shot({
  title,
  sub,
  children,
  footer,
}: {
  title?: string;
  sub?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="relative flex h-full flex-col bg-app-canvas text-app-ink">
      <StatusBar />
      <div className="flex h-[56px] shrink-0 items-center gap-3 px-4">
        <Back />
        {title && (
          <div className="min-w-0 flex-1 pr-[52px] text-center">
            <p className="truncate text-[17px] font-bold tracking-[-0.015em]">{title}</p>
            {sub && <p className="text-[13px] leading-4 text-app-ink-2">{sub}</p>}
          </div>
        )}
      </div>
      <div className="relative flex min-h-0 flex-1 flex-col gap-4 overflow-hidden px-4 pt-2 pb-4">
        {children}
      </div>
      {footer && <div className="shrink-0 px-5 pt-2 pb-[34px]">{footer}</div>}
    </div>
  );
}

function Button({
  children,
  tone = "brand",
}: {
  children: ReactNode;
  tone?: "brand" | "ghost" | "quiet";
}) {
  return (
    <span
      className={cn(
        "flex h-[54px] w-full items-center justify-center rounded-full text-[17px] font-bold",
        tone === "brand" && "bg-app-magenta text-white",
        tone === "ghost" && "bg-white text-app-ink shadow-app-card",
        tone === "quiet" && "text-app-magenta",
      )}
    >
      {children}
    </span>
  );
}

function Card({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("overflow-hidden rounded-[22px] bg-white shadow-app-card", className)}>
      {children}
    </div>
  );
}

function Label({ children }: { children: ReactNode }) {
  return <p className="px-1 pt-1 text-[15px] font-bold text-app-ink">{children}</p>;
}

function Fact({ label, value, first }: { label: string; value: ReactNode; first?: boolean }) {
  return (
    <div className="relative flex items-start justify-between gap-4 px-4 py-3">
      {!first && <span className="absolute inset-x-4 top-0 h-px bg-app-line/80" />}
      <span className="text-[14px] text-app-ink-2">{label}</span>
      <span className="text-right text-[14px] font-semibold">{value}</span>
    </div>
  );
}

function Avatar({ initials, tone = "#e9c9d9" }: { initials: string; tone?: string }) {
  return (
    <span
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[14px] font-bold text-app-ink"
      style={{ background: tone }}
    >
      {initials}
    </span>
  );
}

/** Where the resignation is: four stages, the same as the dashboard's tabs. */
function Stages({ at, light }: { at: number; light?: boolean }) {
  const names = ["Diajukan", "Disetujui", "Offboarding", "Selesai"];
  return (
    <div className="flex items-start">
      {names.map((n, i) => {
        const done = i < at;
        const now = i === at;
        return (
          <div key={n} className="relative flex flex-1 flex-col items-center gap-1.5">
            {i > 0 && (
              <span
                className={cn(
                  "absolute top-[9px] right-1/2 h-[2px] w-full",
                  i <= at
                    ? light
                      ? "bg-white/80"
                      : "bg-app-magenta"
                    : light
                      ? "bg-white/20"
                      : "bg-app-line",
                )}
              />
            )}
            <span
              className={cn(
                "relative flex h-5 w-5 items-center justify-center rounded-full",
                done && (light ? "bg-white text-app-plum-deep" : "bg-app-magenta text-white"),
                now &&
                  (light
                    ? "bg-white ring-4 ring-white/25"
                    : "bg-app-magenta ring-4 ring-app-magenta/15"),
                !done && !now && (light ? "bg-white/20" : "bg-app-line"),
              )}
            >
              {done && <Check size={12} strokeWidth={3.2} />}
            </span>
            <span
              className={cn(
                "text-[12px] leading-4",
                light
                  ? now
                    ? "font-bold text-white"
                    : "text-white/65"
                  : now
                    ? "font-bold text-app-ink"
                    : "text-app-ink-3",
              )}
            >
              {n}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function Step({
  name,
  role,
  state,
  last,
}: {
  name: string;
  role: string;
  state: "done" | "now" | "next";
  last?: boolean;
}) {
  return (
    <div className="relative flex gap-3 pb-5">
      {!last && (
        <span
          className={cn(
            "absolute top-6 bottom-0 left-[11px] w-[2px]",
            state === "done" ? "bg-app-magenta" : "bg-app-line",
          )}
        />
      )}
      <span
        className={cn(
          "relative flex h-6 w-6 shrink-0 items-center justify-center rounded-full",
          state === "done" && "bg-app-magenta text-white",
          state === "now" && "bg-app-warning-tint text-app-warning ring-4 ring-app-warning-tint/60",
          state === "next" && "bg-app-sunken",
        )}
      >
        {state === "done" && <Check size={13} strokeWidth={3} />}
        {state === "now" && <Clock3 size={13} strokeWidth={2.6} />}
      </span>
      <div className="-mt-0.5">
        <p className={cn("text-[15px] font-semibold", state === "next" && "text-app-ink-3")}>
          {name}
        </p>
        <p className="text-[13px] text-app-ink-2">{role}</p>
      </div>
    </div>
  );
}

function Scale({ value }: { value: number }) {
  return (
    <div className="flex gap-2">
      {[1, 2, 3, 4, 5].map((i) => (
        <span
          key={i}
          className={cn(
            "flex h-11 flex-1 items-center justify-center rounded-[14px]",
            i <= value ? "bg-app-amber-tint text-app-amber" : "bg-app-sunken text-app-ink-3",
          )}
        >
          <Star size={20} fill={i <= value ? "currentColor" : "none"} strokeWidth={2} />
        </span>
      ))}
    </div>
  );
}

function Money({
  label,
  sub,
  value,
  first,
  minus,
}: {
  label: string;
  sub?: string;
  value: string;
  first?: boolean;
  minus?: boolean;
}) {
  return (
    <div className="relative flex items-start justify-between gap-4 px-4 py-3.5">
      {!first && <span className="absolute inset-x-4 top-0 h-px bg-app-line/80" />}
      <div>
        <p className="text-[15px] font-semibold">{label}</p>
        {sub && <p className="text-[13px] text-app-ink-2">{sub}</p>}
      </div>
      <p className={cn("text-[15px] font-bold tabular-nums", minus && "text-app-danger")}>
        {minus ? "−" : ""}
        {value}
      </p>
    </div>
  );
}

function Title({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <div className="px-1 pt-1">
      <p className="text-[24px] leading-[30px] font-bold tracking-[-0.02em]">{children}</p>
      {sub && <p className="mt-1.5 text-[15px] leading-[22px] text-app-ink-2">{sub}</p>}
    </div>
  );
}

function StepBar({ step }: { step: number }) {
  return (
    <div className="flex gap-1.5 px-1">
      {[1, 2, 3, 4].map((i) => (
        <span
          key={i}
          className={cn("h-1 flex-1 rounded-full", i <= step ? "bg-app-magenta" : "bg-app-ink/8")}
        />
      ))}
    </div>
  );
}

/** A plain list row with an inset divider. */
function Line({
  title,
  sub,
  end,
  first,
}: {
  title: ReactNode;
  sub?: ReactNode;
  end?: ReactNode;
  first?: boolean;
}) {
  return (
    <div className="relative flex min-h-[60px] items-center gap-3 px-4 py-3">
      {!first && <span className="absolute inset-x-4 top-0 h-px bg-app-line/80" />}
      <div className="min-w-0 flex-1">
        <p className="text-[15px] leading-5 font-semibold">{title}</p>
        {sub && <p className="mt-0.5 text-[13px] leading-[18px] text-app-ink-2">{sub}</p>}
      </div>
      {end}
    </div>
  );
}

function Radio({ on }: { on?: boolean }) {
  return (
    <span
      className={cn(
        "flex h-6 w-6 shrink-0 items-center justify-center rounded-full",
        on ? "bg-app-magenta text-white" : "ring-2 ring-app-line ring-inset",
      )}
    >
      {on && <span className="h-2.5 w-2.5 rounded-full bg-white" />}
    </span>
  );
}

/** A to-do mark: ticked when done. */
function Tick({ done }: { done?: boolean }) {
  return (
    <span
      className={cn(
        "flex h-6 w-6 shrink-0 items-center justify-center rounded-full",
        done ? "bg-app-success text-white" : "ring-2 ring-app-line ring-inset",
      )}
    >
      {done && <Check size={14} strokeWidth={3} />}
    </span>
  );
}

/** A status screen: where the resignation is, what it means, then its content. */
function StatusShot({
  at,
  title,
  body,
  children,
  footer,
}: {
  at: number;
  title: string;
  body: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <Shot title="Pengunduran diri" footer={footer}>
      <div className="px-1 pt-1">
        <Stages at={at} />
      </div>
      <Title sub={body}>{title}</Title>
      {children}
    </Shot>
  );
}

// ── Tahap 1: Mengajukan ───────────────────────────────────────────────────

/** January 2027 starts on a Friday; days before the 30-day limit can't be picked. */
function PickDay() {
  const lead = 4; // Mon..Thu before the 1st
  const days = Array.from({ length: 31 }, (_, i) => i + 1);
  return (
    <Shot title="Pengunduran diri" sub="1 dari 4" footer={<Button>Lanjut</Button>}>
      <StepBar step={1} />
      <Title sub="Paling cepat 30 hari dari hari ini.">Kapan hari kerja terakhir Anda?</Title>
      <Card className="px-4 pt-4 pb-3">
        <div className="flex items-center justify-between px-1">
          <ChevronLeft size={18} className="text-app-ink-3" />
          <p className="text-[15px] font-bold">Januari 2027</p>
          <ChevronRight size={18} className="text-app-ink" />
        </div>
        <div className="mt-3 grid grid-cols-7 text-center text-[12px] font-semibold text-app-ink-3">
          {["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"].map((d) => (
            <span key={d}>{d}</span>
          ))}
        </div>
        <div className="mt-1 grid grid-cols-7 gap-y-1 text-center text-[15px]">
          {Array.from({ length: lead }, (_, i) => (
            <span key={`x${i}`} />
          ))}
          {days.map((d) => {
            const off = d < 11;
            const on = d === 11;
            return (
              <span key={d} className="flex h-10 items-center justify-center">
                <span
                  className={cn(
                    "flex h-10 w-10 items-center justify-center rounded-full",
                    off && "text-app-ink-3/50",
                    on && "bg-app-magenta font-bold text-white",
                  )}
                >
                  {d}
                </span>
              </span>
            );
          })}
        </div>
      </Card>
      <p className="px-1 text-[15px]">
        <span className="font-bold">Senin, 11 Januari 2027</span>
      </p>
    </Shot>
  );
}

const REASONS = [
  "Gaji lebih baik di tempat lain",
  "Jenjang karier",
  "Pindah domisili",
  "Jadwal kerja",
  "Pribadi atau keluarga",
  "Lainnya",
];

function Reason() {
  return (
    <Shot title="Pengunduran diri" sub="2 dari 4" footer={<Button>Lanjut</Button>}>
      <StepBar step={2} />
      <Title sub="Hanya dilihat atasan dan HR.">Apa alasan utama Anda?</Title>
      <Card>
        {REASONS.map((r, i) => (
          <Line key={r} first={i === 0} title={r} end={<Radio on={i === 1} />} />
        ))}
      </Card>
    </Shot>
  );
}

/** A hand-drawn signature. */
function Signature({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 160 50" className={className} fill="none" aria-hidden>
      <path
        d="M8 34c8-14 14-24 18-22s-6 26-2 26 10-20 14-20-2 16 2 16 8-12 12-12 0 10 4 10 10-14 16-14-4 14 2 14c8 0 14-12 22-14 6-2 4 8 10 8 8 0 18-6 28-10"
        stroke="#1e1220"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** The letter the app writes from the person's data. */
function Paper({ signed, hr }: { signed?: boolean; hr?: boolean }) {
  return (
    <div className="rounded-[18px] bg-white px-5 py-5 text-[12.5px] leading-[19px] text-app-ink shadow-app-card">
      <p className="text-right text-app-ink-2">Jakarta, 12 Desember 2026</p>
      <p className="mt-3">Kepada HR PT Sumber Bintang Perkasa</p>
      <p className="mt-3">
        Saya, <b>Wulan Santoso</b> (SBP-0007), AR & Billing Staff, mengundurkan diri dengan hari
        kerja terakhir <b>Senin, 11 Januari 2027</b>.
      </p>
      <p className="mt-2">
        Terima kasih atas kesempatan dan pengalaman selama bekerja di SBP Group.
      </p>
      <div className="mt-3 flex items-end justify-between">
        <div>
          <p className="text-app-ink-2">Hormat saya,</p>
          {signed ? <Signature className="h-9 w-24" /> : <span className="block h-9" />}
          <p className="font-semibold">Wulan Santoso</p>
        </div>
        {hr && (
          <div className="text-right">
            <p className="text-app-ink-2">Diterima,</p>
            <span className="block h-9 pt-2 text-[11px] font-semibold text-app-success">
              Disetujui 15 Des
            </span>
            <p className="font-semibold">Rina Kartika</p>
          </div>
        )}
      </div>
    </div>
  );
}

function Letter() {
  return (
    <Shot title="Pengunduran diri" sub="3 dari 4" footer={<Button>Lanjut</Button>}>
      <StepBar step={3} />
      <Title sub="Surat ini dibuat dari data Anda.">Tanda tangani surat Anda</Title>
      <Paper />
      <div className="relative flex h-[120px] items-center justify-center rounded-[18px] border-2 border-dashed border-app-line bg-white">
        <Signature className="h-14 w-44" />
        <span className="absolute top-3 right-4 text-[13px] font-bold text-app-magenta">
          Ulangi
        </span>
        <span className="absolute bottom-3 left-4 flex items-center gap-1 text-[12px] text-app-ink-3">
          <PenLine size={13} /> Tanda tangan di sini
        </span>
      </div>
    </Shot>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[16px] bg-white px-4 py-2.5 shadow-app-card">
      <p className="text-[12px] font-semibold text-app-ink-2">{label}</p>
      <p className="text-[15px]">{value}</p>
    </div>
  );
}

function Review() {
  return (
    <Shot title="Pengunduran diri" sub="4 dari 4" footer={<Button>Kirim pengajuan</Button>}>
      <StepBar step={4} />
      <Title>Periksa lalu kirim</Title>
      <Card>
        <Fact first label="Hari kerja terakhir" value="Senin, 11 Januari 2027" />
        <Fact label="Alasan" value="Jenjang karier" />
        <Fact
          label="Surat"
          value={<span className="text-app-magenta">Sudah ditandatangani</span>}
        />
      </Card>
      <div className="flex flex-col gap-2 pt-2">
        <p className="px-1 text-[15px] font-bold">Kirim dokumen akhir ke</p>
        <Field label="Email pribadi" value="wulan.santoso@gmail.com" />
        <Field label="Nomor HP" value="0812 9031 4470" />
        <p className="px-1 text-[13px] leading-[19px] text-app-ink-2">
          Untuk slip gaji terakhir dan surat keterangan kerja.
        </p>
      </div>
    </Shot>
  );
}

// ── Tahap 2: Persetujuan ──────────────────────────────────────────────────

function Waiting() {
  return (
    <StatusShot
      at={0}
      title="Menunggu persetujuan"
      body="Dikirim 12 Desember. Hari kerja terakhir Anda Senin, 11 Januari 2027."
      footer={<Button tone="quiet">Batalkan pengajuan</Button>}
    >
      <Card className="px-5 pt-5 pb-0">
        <Step name="Nadia Manurung" role="Atasan · sedang meninjau" state="now" />
        <Step name="Rina Kartika" role="HR" state="next" last />
      </Card>
      <Card>
        <Line
          first
          title="Surat pengunduran diri"
          sub="PDF"
          end={<ChevronRight size={18} className="text-app-ink-3" />}
        />
      </Card>
    </StatusShot>
  );
}

function ManagerView() {
  return (
    <Shot
      title="Pengunduran diri"
      sub="Persetujuan"
      footer={
        <div className="flex gap-3">
          <span className="flex h-[54px] flex-1 items-center justify-center rounded-full bg-white text-[17px] font-bold shadow-app-card">
            Tolak
          </span>
          <span className="flex h-[54px] flex-[1.4] items-center justify-center rounded-full bg-app-magenta text-[17px] font-bold text-white">
            Setujui
          </span>
        </div>
      }
    >
      <div className="flex items-center gap-3 px-1 pt-1">
        <Avatar initials="WS" tone="#f6d7c3" />
        <div>
          <p className="text-[18px] font-bold">Wulan Santoso</p>
          <p className="text-[14px] text-app-ink-2">AR & Billing Staff · 4 tahun</p>
        </div>
      </div>
      <Card>
        <Fact first label="Hari kerja terakhir" value="Senin, 11 Januari 2027" />
        <Fact label="Alasan" value="Jenjang karier" />
      </Card>
      <Paper signed />
    </Shot>
  );
}

function Rejected() {
  return (
    <StatusShot
      at={0}
      title="Tidak disetujui"
      body="Anda tetap bekerja seperti biasa."
      footer={<Button tone="ghost">Ajukan lagi</Button>}
    >
      <Card className="px-4 py-4">
        <div className="flex items-center gap-3">
          <Avatar initials="NM" />
          <div>
            <p className="text-[15px] font-bold">Nadia Manurung</p>
            <p className="text-[13px] text-app-ink-2">Atasan · 14 Desember</p>
          </div>
        </div>
        <p className="mt-3 text-[15px] leading-[22px]">
          Closing akhir tahun masih butuh kamu. Kita bicarakan tanggalnya Senin, ya.
        </p>
      </Card>
    </StatusShot>
  );
}

function Approved() {
  return (
    <StatusShot
      at={1}
      title="Disetujui"
      body="HR sedang menyiapkan offboarding. Daftarnya muncul di sini begitu dimulai."
    >
      <Paper signed hr />
    </StatusShot>
  );
}

// ── Tahap 3: Offboarding ──────────────────────────────────────────────────

function Offboarding() {
  return (
    <Shot title="Pengunduran diri">
      <div className="px-1 pt-1">
        <Stages at={2} />
      </div>
      <div className="px-1">
        <p className="text-[14px] font-semibold text-app-ink-2">Hari kerja terakhir</p>
        <p className="mt-0.5 flex items-baseline gap-2">
          <span className="text-[28px] leading-9 font-bold tracking-[-0.02em]">11 Januari</span>
          <span className="text-[15px] font-semibold text-app-magenta">26 hari lagi</span>
        </p>
      </div>
      <Card>
        <Line first title="Pertanggungjawaban kasbon" sub="Selesai 15 Des" end={<Tick done />} />
        <Line
          title="Isi exit interview"
          sub="Sebelum 8 Jan"
          end={<ChevronRight size={18} className="text-app-ink-3" />}
        />
        <Line title="Serah terima pekerjaan ke Nadia" sub="Sebelum 10 Jan" end={<Tick />} />
        <Line
          title="Kembalikan laptop, ID card dan kartu akses"
          sub="Ke GA, 11 Jan"
          end={<Tick />}
        />
      </Card>
      <Card>
        <Line
          first
          title="Pembayaran akhir"
          sub="Perkiraan Rp2.850.000, 16 Januari"
          end={<ChevronRight size={18} className="text-app-ink-3" />}
        />
      </Card>
    </Shot>
  );
}

function Choice({ children, on }: { children: ReactNode; on?: boolean }) {
  return (
    <span
      className={cn(
        "flex h-11 flex-1 items-center justify-center rounded-[14px] text-[15px] font-semibold",
        on ? "bg-app-magenta text-white" : "bg-white text-app-ink shadow-app-card",
      )}
    >
      {children}
    </span>
  );
}

function ExitInterview() {
  return (
    <Shot title="Exit interview" footer={<Button>Kirim</Button>}>
      <Title sub="Hanya dibaca HR.">Tiga pertanyaan singkat</Title>
      <div>
        <p className="px-1 pb-2.5 text-[15px] font-bold">Seberapa betah Anda di SBP?</p>
        <Scale value={4} />
      </div>
      <div>
        <p className="px-1 pb-2.5 text-[15px] font-bold">Mau kembali suatu hari nanti?</p>
        <div className="flex gap-2">
          <Choice on>Ya</Choice>
          <Choice>Mungkin</Choice>
          <Choice>Tidak</Choice>
        </div>
      </div>
      <div>
        <p className="px-1 pb-2.5 text-[15px] font-bold">
          Ada pesan untuk HR? <span className="font-medium text-app-ink-3">(opsional)</span>
        </p>
        <div className="h-[96px] rounded-[18px] bg-white px-4 py-3 text-[15px] text-app-ink-3 shadow-app-card">
          Tulis di sini
        </div>
      </div>
    </Shot>
  );
}

function FinalPay() {
  return (
    <Shot title="Pembayaran akhir">
      <div className="px-1 pt-1">
        <p className="text-[14px] font-semibold text-app-ink-2">Perkiraan yang Anda terima</p>
        <p className="mt-1 text-[34px] leading-10 font-bold tracking-[-0.02em] tabular-nums">
          Rp2.850.000
        </p>
        <p className="mt-1 text-[14px] text-app-ink-2">16 Januari ke BCA •••• 7702</p>
      </div>
      <Card>
        <Money
          first
          label="Uang pisah"
          sub="1 bulan gaji, masa kerja 4 tahun"
          value="Rp7.500.000"
        />
        <Money label="Sisa cuti" sub="2 hari" value="Rp600.000" />
        <Money label="Sisa pinjaman" value="Rp5.250.000" minus />
      </Card>
      <p className="px-1 text-[13px] leading-[19px] text-app-ink-2">
        Gaji Januari dibayar terpisah seperti biasa.
      </p>
    </Shot>
  );
}

function Done() {
  return (
    <Shot>
      <div className="px-1 pt-1">
        <Stages at={4} />
      </div>
      <Title sub="Offboarding selesai. Akses Anda sekarang terbatas sampai 11 April.">
        Terima kasih, Wulan
      </Title>
      <Card>
        {[
          ["Surat keterangan kerja", "12 Januari"],
          ["Slip gaji Januari 2027", "25 Januari"],
          ["Bukti potong 1721-A1", "Februari 2027"],
        ].map(([t, d], i) => (
          <Line
            key={t}
            first={i === 0}
            title={t}
            sub={d}
            end={
              i < 2 ? (
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-app-magenta-tint text-app-magenta">
                  <Download size={17} />
                </span>
              ) : undefined
            }
          />
        ))}
      </Card>
      <Card>
        <Line
          first
          title="Klaim JHT BPJS Ketenagakerjaan"
          sub="Pakai surat keterangan kerja"
          end={<ChevronRight size={18} className="text-app-ink-3" />}
        />
      </Card>
    </Shot>
  );
}
