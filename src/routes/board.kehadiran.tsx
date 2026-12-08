/**
 * Design board: the Kehadiran tab's top (so it stops repeating Beranda) and
 * three ways to choose another period on the attendance log.
 */
import { createFileRoute } from "@tanstack/react-router";
import type { ReactNode } from "react";
import {
  BatteryFull,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  LogIn,
  LogOut,
  Signal,
  Wifi,
} from "lucide-react";
import { cn } from "@/lib/app/cn";

export const Route = createFileRoute("/board/kehadiran")({
  component: Board,
});

function Board() {
  return (
    <div className="min-h-dvh bg-[#ece6ea] pb-24 text-app-ink">
      <div className="mx-auto max-w-[1360px] px-10 pt-14">
        <img src="/brand/sbp-logo.png" alt="SBP" className="h-8" />
        <h1 className="mt-6 text-[40px] leading-[44px] font-bold tracking-[-0.03em]">
          Kehadiran, eksplorasi
        </h1>
        <p className="mt-3 max-w-[760px] text-[17px] leading-[26px] text-app-ink-2">
          Bagian 1: bagian atas tab Kehadiran supaya tidak sama persis dengan Beranda. Bagian 2:
          cara memilih periode lain di Log absen.
        </p>

        <h2 className="mt-14 text-[28px] font-bold tracking-[-0.02em]">1. Bagian atas Kehadiran</h2>
        <div className="mt-8 flex gap-8">
          <Labeled
            title="A. Kartu jadwal ala Talenta"
            note="Jam besar polos di area gelap. Jadwal, status dan dua tombol di kartu putih yang menumpang di batasnya, persis susunan Live Attendance."
          >
            <Phone>
              <TopA />
            </Phone>
          </Labeled>
          <Labeled
            title="B. Slot masuk dan pulang"
            note="Dua slot besar: Masuk dan Pulang, masing-masing dengan jam tercatat dan tombolnya. Langsung terlihat apa yang sudah dan belum."
          >
            <Phone>
              <TopB />
            </Phone>
          </Labeled>
          <Labeled
            title="C. Ringkas"
            note="Tanpa jam besar (sudah ada di status bar dan Beranda). Satu kartu shift dengan dua tombol, sisa layar untuk log."
          >
            <Phone>
              <TopC />
            </Phone>
          </Labeled>
        </div>

        <h2 className="mt-20 text-[28px] font-bold tracking-[-0.02em]">
          2. Memilih periode di Log absen
        </h2>
        <div className="mt-8 flex gap-8">
          <Labeled
            title="P1. Strip bulan"
            note="Bulan-bulan berjejer di bawah judul, geser dan ketuk. Pindah bulan tanpa membuka apa pun."
          >
            <Phone light>
              <PickerStrip />
            </Phone>
          </Labeled>
          <Labeled
            title="P2. Grid bulan"
            note="Tombol bulan membuka lembar berisi tahun dan 12 bulan dalam grid. Bulan yang belum datang tidak bisa dipilih."
          >
            <Phone light>
              <PickerGrid />
            </Phone>
          </Labeled>
          <Labeled
            title="P3. Kalender"
            note="Kalender bulan dengan titik status per hari. Ketuk tanggal mana pun untuk membuka detail hari itu, panah untuk pindah bulan."
          >
            <Phone light>
              <PickerCalendar />
            </Phone>
          </Labeled>
        </div>
      </div>
    </div>
  );
}

function Labeled({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return (
    <div className="w-[416px]">
      {children}
      <p className="mt-4 text-[17px] font-bold">{title}</p>
      <p className="mt-1 text-[15px] leading-[22px] text-app-ink-2">{note}</p>
    </div>
  );
}

function Phone({ children, light }: { children: ReactNode; light?: boolean }) {
  return (
    <div className="rounded-[58px] bg-[linear-gradient(145deg,#5a4a57,#1a1318_55%,#4b3d48)] p-[3px] shadow-[0_50px_80px_-40px_rgba(42,13,39,0.55)]">
      <div className="rounded-[55px] bg-black p-[11px]">
        <div className="relative isolate h-[720px] w-[390px] overflow-hidden rounded-[46px] bg-app-canvas">
          {children}
          <div
            className={cn(
              "pointer-events-none absolute inset-x-0 top-0 z-50 flex h-[50px] items-center justify-between px-[34px] pt-[6px] text-[16px] font-semibold",
              light ? "text-app-ink" : "text-white",
            )}
          >
            <span>14:20</span>
            <span className="flex items-center gap-1.5">
              <Signal size={16} strokeWidth={2.6} />
              <Wifi size={16} strokeWidth={2.6} />
              <BatteryFull size={22} strokeWidth={2} />
            </span>
          </div>
          <div className="pointer-events-none absolute top-[11px] left-1/2 z-50 h-[35px] w-[122px] -translate-x-1/2 rounded-full bg-black" />
        </div>
      </div>
    </div>
  );
}

// ── Shared bits ─────────────────────────────────────────────────────────────

function Dark({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("relative overflow-hidden bg-[#1f0b1d]", className)}>
      <span className="pointer-events-none absolute -top-44 -right-24 h-[400px] w-[400px] rounded-full bg-[radial-gradient(circle,rgba(160,40,150,0.55)_0%,transparent_68%)]" />
      <img
        src="/brand/sbp-mark.png"
        alt=""
        className="pointer-events-none absolute top-[34px] -right-[78px] w-[230px] rotate-[-8deg] opacity-[0.08] mix-blend-screen"
      />
      <div className="relative">{children}</div>
    </div>
  );
}

function Title({ light }: { light?: boolean }) {
  return (
    <p
      className={cn(
        "px-5 pt-[60px] text-[22px] leading-7 font-bold tracking-[-0.02em]",
        light ? "text-app-ink" : "text-white",
      )}
    >
      Kehadiran
    </p>
  );
}

function Status({ light }: { light?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2 text-[13px] font-semibold">
      <span className="h-2 w-2 rounded-full bg-[#f3b719] shadow-[0_0_8px_1px_rgba(243,183,25,0.5)]" />
      <span className={light ? "text-app-warning" : "text-[#ffd977]"}>Belum clock in</span>
    </span>
  );
}

function LogStub() {
  return (
    <div className="px-4 pt-6">
      <div className="mb-3 flex items-center justify-between px-1">
        <p className="text-[18px] font-bold tracking-[-0.015em]">Log absen hari ini</p>
        <span className="text-[14px] font-semibold text-app-magenta">Lihat log</span>
      </div>
      <p className="rounded-[24px] bg-white px-4 py-5 text-center text-[14px] text-app-ink-2 shadow-app-card">
        Belum ada absen hari ini
      </p>
    </div>
  );
}

// ── Kehadiran tops ──────────────────────────────────────────────────────────

/** Talenta's Live Attendance: big plain clock on the dark top, a white card on the seam. */
function TopA() {
  return (
    <>
      <Dark className="pb-24">
        <Title />
        <div className="mt-6 text-center">
          <p className="text-[52px] leading-[56px] font-bold tracking-[-0.045em] text-white tabular-nums">
            14:20
          </p>
          <p className="mt-1 text-[14px] font-medium text-white/60">Selasa, 8 Desember 2026</p>
        </div>
      </Dark>
      <div className="relative -mt-[72px] px-4">
        <div className="rounded-[26px] bg-white p-5 shadow-[0_24px_44px_-22px_rgba(42,13,39,0.55)]">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[13px] font-medium text-app-ink-2">Pabrik reguler</p>
              <p className="mt-0.5 text-[20px] font-bold tabular-nums">07:30 – 15:30</p>
            </div>
            <Status light />
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <span className="flex h-11 items-center justify-center gap-2 rounded-full bg-app-magenta text-[15px] font-bold text-white">
              <LogIn size={17} /> Clock in
            </span>
            <span className="flex h-11 items-center justify-center gap-2 rounded-full border border-app-line text-[15px] font-semibold">
              <LogOut size={17} /> Clock out
            </span>
          </div>
        </div>
      </div>
      <LogStub />
    </>
  );
}

/** Two slots: what is recorded for in and out, each with its button. */
function TopB() {
  const slot = (label: string, time: string, btn: ReactNode, done?: boolean) => (
    <div className="flex flex-col rounded-[22px] border border-white/12 bg-white/[0.07] p-4 backdrop-blur-md">
      <p className="text-[13px] font-medium text-white/60">{label}</p>
      <p
        className={cn(
          "mt-1 text-[30px] leading-9 font-bold tracking-[-0.03em] tabular-nums",
          done ? "text-white" : "text-white/35",
        )}
      >
        {time}
      </p>
      <div className="mt-3">{btn}</div>
    </div>
  );
  return (
    <>
      <Dark className="pb-12">
        <div className="flex items-end justify-between pr-5">
          <Title />
          <span className="pb-0.5 text-[14px] font-semibold text-white/70 tabular-nums">
            Sel, 8 Des
          </span>
        </div>
        <div className="mt-5 flex items-center justify-between px-5">
          <p className="text-[14px] font-medium text-white/70">
            Pabrik reguler <span className="text-white">07:30 – 15:30</span>
          </p>
          <Status />
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3 px-5">
          {slot(
            "Masuk",
            "--:--",
            <span className="flex h-10 items-center justify-center gap-2 rounded-full bg-white text-[14px] font-bold text-app-magenta">
              <LogIn size={16} /> Clock in
            </span>,
          )}
          {slot(
            "Pulang",
            "--:--",
            <span className="flex h-10 items-center justify-center gap-2 rounded-full border border-white/15 bg-white/8 text-[14px] font-semibold text-white">
              <LogOut size={16} /> Clock out
            </span>,
          )}
        </div>
      </Dark>
      <div className="relative -mt-6 rounded-t-[28px] bg-app-canvas">
        <LogStub />
      </div>
    </>
  );
}

/** Compact: no big clock; one shift card with the buttons, the rest is the log. */
function TopC() {
  return (
    <>
      <Dark className="pb-10">
        <Title />
        <div className="mx-5 mt-5 rounded-[22px] border border-white/12 bg-white/[0.07] p-4 backdrop-blur-md">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-[14px] bg-white/12 text-white">
              <Clock3 size={20} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-medium text-white/60">Selasa, 8 Des, Pabrik reguler</p>
              <p className="text-[18px] font-bold text-white tabular-nums">07:30 – 15:30</p>
            </div>
            <Status />
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <span className="flex h-11 items-center justify-center gap-2 rounded-full bg-white text-[15px] font-bold text-app-magenta">
              <LogIn size={17} /> Clock in
            </span>
            <span className="flex h-11 items-center justify-center gap-2 rounded-full border border-white/15 bg-white/8 text-[15px] font-semibold text-white">
              <LogOut size={17} /> Clock out
            </span>
          </div>
        </div>
      </Dark>
      <div className="relative -mt-6 rounded-t-[28px] bg-app-canvas">
        <LogStub />
      </div>
    </>
  );
}

// ── Period pickers ──────────────────────────────────────────────────────────

function LogHeader() {
  return (
    <div className="flex items-center gap-2 px-4 pt-[58px] pb-2">
      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-app-plum text-white">
        <ChevronLeft size={20} />
      </span>
      <p className="flex-1 pr-12 text-center text-[17px] font-bold">Log absen</p>
    </div>
  );
}

const FIG = [
  ["Terlambat", 3],
  ["Pulang awal", 0],
  ["Tidak hadir", 0],
  ["Tidak clock out", 0],
] as const;

function Figures() {
  return (
    <div className="grid grid-cols-2 gap-2">
      {FIG.map(([l, v]) => (
        <span
          key={l}
          className="flex h-12 items-center justify-between rounded-[14px] bg-app-sunken/70 px-3.5"
        >
          <span className="text-[14px] font-medium text-app-ink-2">{l}</span>
          <span className={cn("text-[18px] font-bold", v ? "text-app-magenta" : "text-app-ink-3")}>
            {v}
          </span>
        </span>
      ))}
    </div>
  );
}

const DAYS = [
  ["Sel, 8 Des", "Pabrik reguler", "–", "–"],
  ["Sen, 7 Des", "Pabrik reguler", "07:14", "17:00"],
  ["Min, 6 Des", "Libur", "–", "–"],
  ["Sab, 5 Des", "Cuti tahunan", "–", "–"],
  ["Jum, 4 Des", "Terlambat 19 m", "07:49", "19:36"],
] as const;

function DayTable() {
  return (
    <div className="mt-4 border-y border-app-line bg-white">
      {DAYS.map(([d, s, a, b], i) => (
        <div
          key={d}
          className={cn(
            "grid grid-cols-[1fr_60px_60px_14px] items-center gap-2 px-5 py-2.5",
            i > 0 && "border-t border-app-line",
          )}
        >
          <span>
            <span
              className={cn("block text-[15px] font-semibold", s === "Libur" && "text-app-danger")}
            >
              {d}
            </span>
            <span
              className={cn(
                "text-[13px]",
                s === "Libur"
                  ? "text-app-danger/80"
                  : s.startsWith("Terlambat")
                    ? "font-semibold text-app-warning"
                    : "text-app-ink-2",
              )}
            >
              {s}
            </span>
          </span>
          <span className="text-center text-[15px] font-semibold tabular-nums">{a}</span>
          <span className="text-center text-[15px] font-semibold tabular-nums">{b}</span>
          <ChevronRight size={16} className="text-app-ink-3" />
        </div>
      ))}
    </div>
  );
}

function PickerStrip() {
  const months = ["Des 2026", "Nov 2026", "Okt 2026", "Sep 2026", "Agu 2026"];
  return (
    <>
      <LogHeader />
      <div className="flex gap-2 overflow-hidden px-4 pt-1 pb-3">
        {months.map((m, i) => (
          <span
            key={m}
            className={cn(
              "flex h-10 shrink-0 items-center rounded-full px-4 text-[14px] font-semibold",
              i === 0 ? "bg-app-plum text-white" : "bg-white text-app-ink shadow-app-card",
            )}
          >
            {m}
          </span>
        ))}
      </div>
      <div className="mx-4 rounded-[24px] bg-white p-4 shadow-app-card">
        <p className="mb-3 px-1 text-[13px] font-semibold text-app-ink-2">
          1 Des 2026 – 31 Des 2026
        </p>
        <Figures />
      </div>
      <DayTable />
    </>
  );
}

function PickerGrid() {
  const months = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "Mei",
    "Jun",
    "Jul",
    "Agu",
    "Sep",
    "Okt",
    "Nov",
    "Des",
  ];
  return (
    <>
      <LogHeader />
      <div className="mx-4 mt-1 rounded-[24px] bg-white p-4 opacity-60 shadow-app-card">
        <span className="flex h-12 items-center gap-3 rounded-[16px] border border-app-line px-3.5">
          <CalendarDays size={20} className="text-app-plum" />
          <span className="flex-1 text-[16px] font-semibold">Desember 2026</span>
          <ChevronDown size={18} className="text-app-ink-3" />
        </span>
        <div className="mt-3">
          <Figures />
        </div>
      </div>
      <div className="absolute inset-0 z-10 bg-[#1a0718]/35 backdrop-blur-[3px]" />
      <div className="absolute inset-x-2 bottom-2 z-20 rounded-[38px] bg-white px-5 pt-3 pb-6 shadow-[0_24px_60px_-20px_rgba(42,13,39,0.45)]">
        <div className="mx-auto h-[5px] w-10 rounded-full bg-app-ink/12" />
        <p className="mt-3 text-center text-[19px] font-bold">Pilih bulan</p>
        <div className="mt-4 flex items-center justify-between px-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-app-sunken">
            <ChevronLeft size={18} />
          </span>
          <span className="text-[17px] font-bold tabular-nums">2026</span>
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-app-sunken text-app-ink-3 opacity-50">
            <ChevronRight size={18} />
          </span>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2">
          {months.map((m) => (
            <span
              key={m}
              className={cn(
                "flex h-12 items-center justify-center rounded-[14px] text-[15px] font-semibold",
                m === "Des" ? "bg-app-plum text-white" : "bg-app-sunken/70 text-app-ink",
              )}
            >
              {m}
            </span>
          ))}
        </div>
      </div>
    </>
  );
}

function PickerCalendar() {
  // December 2026 starts on a Tuesday (Monday-first grid: one blank).
  const cells: (number | null)[] = [null, ...Array.from({ length: 31 }, (_, i) => i + 1)];
  const tone = (d: number) =>
    d > 8
      ? "future"
      : [6, 13].includes(d)
        ? "off"
        : [1, 2, 4].includes(d)
          ? "late"
          : d === 5
            ? "leave"
            : d === 8
              ? "today"
              : "ok";
  return (
    <>
      <LogHeader />
      <div className="mx-4 mt-1 rounded-[24px] bg-white p-4 shadow-app-card">
        <div className="flex items-center justify-between">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-app-sunken">
            <ChevronLeft size={18} />
          </span>
          <span className="text-[16px] font-bold">Desember 2026</span>
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-app-sunken opacity-40">
            <ChevronRight size={18} />
          </span>
        </div>
        <div className="mt-3 grid grid-cols-7 text-center text-[12px] font-semibold text-app-ink-3">
          {["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"].map((d) => (
            <span key={d}>{d}</span>
          ))}
        </div>
        <div className="mt-1 grid grid-cols-7 gap-y-1 text-center">
          {cells.map((d, i) =>
            d === null ? (
              <span key={i} />
            ) : (
              <span key={i} className="flex flex-col items-center py-1">
                <span
                  className={cn(
                    "flex h-8 w-8 items-center justify-center rounded-full text-[14px] font-semibold tabular-nums",
                    tone(d) === "today" && "bg-app-plum text-white",
                    tone(d) === "future" && "text-app-ink-3",
                    tone(d) === "off" && "text-app-danger",
                  )}
                >
                  {d}
                </span>
                <span
                  className={cn(
                    "mt-0.5 h-1 w-1 rounded-full",
                    tone(d) === "ok" && "bg-app-success",
                    tone(d) === "late" && "bg-app-amber",
                    tone(d) === "leave" && "bg-app-info",
                    !["ok", "late", "leave"].includes(tone(d)) && "bg-transparent",
                  )}
                />
              </span>
            ),
          )}
        </div>
        <div className="mt-3 flex justify-center gap-4 border-t border-app-line pt-3 text-[12px] text-app-ink-2">
          <span className="flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-app-success" /> Hadir
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-app-amber" /> Terlambat
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-app-info" /> Cuti
          </span>
          <span className="flex items-center gap-1.5">
            <Check size={12} className="text-app-plum" /> Ketuk tanggal
          </span>
        </div>
      </div>
      <div className="mx-4 mt-3">
        <Figures />
      </div>
    </>
  );
}
