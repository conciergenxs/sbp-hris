/**
 * Design board, round 2 for the top of Beranda. The user liked option 2 of
 * /board/absen (the clock-in/clock-out tracker) but not its arrangement.
 * Three arrangements of the tracker, each before and after clock-in, for
 * Dewi Nugroho (emp-161, Gudang Dadap, shift 07:30–15:30):
 * A. Centred clock, then one tracker card holding the bar and the buttons.
 * B. Clock-in and clock-out tiles (as Talenta shows the times) that are also
 *    the buttons, joined by the progress line.
 * C. A day arc: the shift as an arc, the time in the middle.
 */
import { createFileRoute } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { Check, Coffee, LogIn, LogOut, MapPin } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { employeeById } from "@/mocks/data/employees";
import { facePhoto } from "@/mocks/time/photos";
import { IllustratedTile, type IllustratedKey } from "@/components/mobile/illustrated-icons";

export const Route = createFileRoute("/board/absen-2")({
  component: Board,
});

const me = employeeById("emp-161")!;
const photo = facePhoto(me.id, me.gender);

type State = "before" | "after";
const NOW: Record<State, string> = { before: "07:22", after: "13:05" };

/** Share of the 07:30–15:30 shift elapsed at a time. */
function pos(hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number);
  return Math.max(0, Math.min(1, (h! * 60 + m! - 450) / 480));
}
const BREAK = [pos("12:00"), pos("13:00")] as const;

const QUICK_ROW: { key: IllustratedKey; label: string }[] = [
  { key: "leave", label: "Cuti" },
  { key: "overtime", label: "Lembur" },
  { key: "reimburse", label: "Reimburse" },
  { key: "payslip", label: "Slip gaji" },
];

function Board() {
  return (
    <div className="min-h-dvh bg-[#e9e3e7] pb-24 text-app-ink">
      <div className="mx-auto max-w-[1400px] px-10 pt-14">
        <img src="/brand/sbp-logo.png" alt="SBP" className="h-8" />
        <h1 className="mt-6 text-[40px] leading-[44px] font-bold tracking-[-0.03em]">
          Pelacak clock in dan clock out, ronde 2
        </h1>
        <p className="mt-3 max-w-[820px] text-[17px] leading-[26px] text-app-ink-2">
          Tiga susunan baru dari opsi 2 (linimasa shift). Kiri: belum clock in (07:22). Kanan: sudah
          clock in (13:05, masuk 07:24). Data Dewi Nugroho, Gudang Dadap, jadwal 07:30 – 15:30.
        </p>

        <Row
          n="A"
          title="Jam di tengah, satu kartu pelacak"
          note="Jam besar tetap di tengah seperti sekarang. Di bawahnya satu kartu kaca yang memuat semuanya: jadwal dan status di atas, garis progres shift dengan istirahat, jam masuk dan pulang di kedua ujung, lalu dua tombol di dalam kartu."
        >
          <Phone>
            <A state="before" />
          </Phone>
          <Phone>
            <A state="after" />
          </Phone>
        </Row>

        <Row
          n="B"
          title="Kotak clock in dan clock out"
          note="Seperti Talenta yang menampilkan jam Clock in dan Clock out berdampingan, tapi kotaknya sekaligus tombol. Kotak aksi berikutnya menyala magenta; setelah dipakai berubah jadi catatan jamnya. Garis progres dan lama bekerja menyambung kedua kotak."
        >
          <Phone>
            <B state="before" />
          </Phone>
          <Phone>
            <B state="after" />
          </Phone>
        </Row>

        <Row
          n="C"
          title="Busur hari"
          note="Shift digambar sebagai busur seperti lintasan matahari dari jam masuk ke jam pulang, dengan titik yang bergerak dan istirahat di tengah. Jam besar berada di dalam busur. Paling khas dan paling imersif, tombol tetap dua di bawahnya."
        >
          <Phone>
            <C state="before" />
          </Phone>
          <Phone>
            <C state="after" />
          </Phone>
        </Row>
      </div>
    </div>
  );
}

function Row({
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
    <section className="mt-14 grid grid-cols-[auto_auto_1fr] items-start gap-8">
      {children}
      <div className="pt-6">
        <p className="text-[15px] font-bold text-app-magenta">Opsi {n}</p>
        <p className="mt-1 text-[26px] leading-8 font-bold tracking-[-0.02em]">{title}</p>
        <p className="mt-3 max-w-[420px] text-[16px] leading-[25px] text-app-ink-2">{note}</p>
        <div className="mt-5 flex gap-6 text-[14px] font-semibold text-app-ink-3">
          <span>Kiri: belum clock in</span>
          <span>Kanan: sudah clock in</span>
        </div>
      </div>
    </section>
  );
}

function Phone({ children }: { children: ReactNode }) {
  return (
    <div className="relative w-[390px] overflow-hidden rounded-[40px] bg-[#1b0819] shadow-[0_40px_80px_-40px_rgba(42,13,39,0.55)] ring-1 ring-black/5">
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-44 -right-28 h-[440px] w-[440px] rounded-full bg-[radial-gradient(circle,rgb(176_40_160/0.6)_0%,transparent_66%)]" />
        <div className="absolute top-[300px] -left-36 h-[360px] w-[360px] rounded-full bg-[radial-gradient(circle,rgb(196_0_122/0.28)_0%,transparent_66%)]" />
        <img
          src="/brand/sbp-mark.png"
          alt=""
          className="absolute top-6 -right-[78px] w-[230px] rotate-[-8deg] opacity-[0.07] mix-blend-screen"
        />
      </div>
      <div className="relative flex h-11 items-center justify-between px-8 text-[15px] font-semibold text-white">
        <span>9:41</span>
        <span className="h-3 w-6 rounded-[4px] border border-white/70" />
      </div>
      {children}
      <div className="relative mt-8 rounded-t-[30px] bg-white px-4 pt-7 pb-6">
        <div className="grid grid-cols-4 gap-x-1">
          {QUICK_ROW.map((q) => (
            <div key={q.key} className="flex flex-col items-center gap-2">
              <IllustratedTile name={q.key} size={60} />
              <span className="text-[14px] font-medium">{q.label}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Greeting({ right }: { right?: ReactNode }) {
  return (
    <div className="relative flex items-center gap-2.5 px-5 pt-2">
      <img src={photo} alt="" className="h-9 w-9 rounded-full object-cover ring-2 ring-white/20" />
      <div className="min-w-0 flex-1 leading-tight">
        <p className="text-[12px] font-medium text-white/55">Selamat pagi</p>
        <p className="truncate text-[15px] font-bold text-white">{me.fullName}</p>
      </div>
      {right}
    </div>
  );
}

const GLASS =
  "bg-white/[0.07] backdrop-blur-xl ring-1 ring-white/[0.12] shadow-[inset_0_1px_0_rgb(255_255_255/0.18)]";
const PRIMARY =
  "bg-[linear-gradient(180deg,#e8389f,#c4007a)] text-white shadow-[0_14px_30px_-12px_rgb(232_56_159/0.85),inset_0_1px_0_rgb(255_255_255/0.3)]";
const FILL = "bg-[linear-gradient(90deg,#ff6cc1,#ffc53d)]";

function Place() {
  return (
    <span
      className={cn(
        "flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[12px] font-semibold text-white/80",
        GLASS,
      )}
    >
      <MapPin size={13} /> Gudang Dadap
    </span>
  );
}

function StatusChip({ after }: { after: boolean }) {
  return after ? (
    <span className="flex items-center gap-1.5 rounded-full bg-[#2fb27f]/20 px-2.5 py-1 text-[13px] font-semibold text-[#7fe0b6]">
      <span className="h-1.5 w-1.5 rounded-full bg-[#4fd69c] shadow-[0_0_8px_#4fd69c]" />
      Bekerja 5j 41m
    </span>
  ) : (
    <span className="flex items-center gap-1.5 rounded-full bg-[#ffc53d]/15 px-2.5 py-1 text-[13px] font-semibold text-[#ffd76a]">
      <span className="h-1.5 w-1.5 rounded-full bg-[#ffc53d] shadow-[0_0_8px_#ffc53d]" />
      Belum clock in
    </span>
  );
}

/** The shift bar: elapsed fill, the break, and a glowing "now" dot. */
function Track({ p, className }: { p: number; className?: string }) {
  return (
    <div className={cn("relative h-2 rounded-full bg-white/10", className)}>
      <div
        className={cn("absolute inset-y-0 left-0 rounded-full", FILL)}
        style={{ width: `${p * 100}%` }}
      />
      <div
        className="absolute inset-y-0 rounded-full bg-white/25"
        style={{ left: `${BREAK[0] * 100}%`, width: `${(BREAK[1] - BREAK[0]) * 100}%` }}
      />
      <span
        className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white bg-app-magenta shadow-[0_0_14px_rgb(255_108_193/0.95)]"
        style={{ left: `${p * 100}%` }}
      />
    </div>
  );
}

function BigClock({ time, size = 76 }: { time: string; size?: number }) {
  const [h, m] = time.split(":");
  return (
    <p
      className="flex items-center font-bold tracking-[-0.05em] text-white tabular-nums"
      style={{ fontSize: size, lineHeight: `${size}px` }}
    >
      <span className="bg-gradient-to-b from-white to-white/70 bg-clip-text text-transparent">
        {h}
      </span>
      <span className="mx-1 -mt-2 text-[#ff6cc1]">:</span>
      <span className="bg-gradient-to-b from-white to-white/70 bg-clip-text text-transparent">
        {m}
      </span>
    </p>
  );
}

function Buttons({ after, className }: { after: boolean; className?: string }) {
  const base = "flex h-12 items-center justify-center gap-2 rounded-full text-[16px]";
  return (
    <div className={cn("grid grid-cols-2 gap-2.5", className)}>
      {after ? (
        <>
          <span className={cn(base, "bg-white/[0.06] font-semibold text-white/60")}>
            <Check size={18} className="text-[#4fd69c]" /> Masuk 07:24
          </span>
          <span className={cn(base, PRIMARY, "font-bold")}>
            <LogOut size={18} /> Clock out
          </span>
        </>
      ) : (
        <>
          <span className={cn(base, PRIMARY, "font-bold")}>
            <LogIn size={18} /> Clock in
          </span>
          <span className={cn(base, GLASS, "font-semibold text-white")}>
            <LogOut size={18} /> Clock out
          </span>
        </>
      )}
    </div>
  );
}

// ── A. Centred clock, one tracker card ──────────────────────────────────────

function A({ state }: { state: State }) {
  const after = state === "after";
  return (
    <div className="relative">
      <Greeting right={<Place />} />
      <div className="relative mt-6 flex flex-col items-center">
        <p className="text-[14px] font-semibold text-white/60">Kamis, 10 Desember</p>
        <div className="mt-1">
          <BigClock time={NOW[state]} />
        </div>
      </div>
      <div className={cn("relative mx-4 mt-6 rounded-[26px] p-4", GLASS)}>
        <div className="flex items-center justify-between">
          <span className="text-[13px] font-semibold text-white/65 tabular-nums">
            Shift 07:30 – 15:30
          </span>
          <StatusChip after={after} />
        </div>
        <Track p={after ? pos(NOW.after) : 0} className="mt-5" />
        <div className="mt-3 flex items-start justify-between text-[12px] font-semibold text-white/55 tabular-nums">
          <span>
            <span className="block text-white/45">Masuk</span>
            <span
              className={cn(
                "flex items-center gap-1 text-[14px]",
                after ? "text-white" : "text-white/80",
              )}
            >
              {after && <Check size={13} className="text-[#4fd69c]" />}
              {after ? "07:24" : "07:30"}
            </span>
          </span>
          <span className="flex items-center gap-1 pt-3">
            <Coffee size={12} /> 12:00 – 13:00
          </span>
          <span className="text-right">
            <span className="block text-white/45">Pulang</span>
            <span className="text-[14px] text-white/80">15:30</span>
          </span>
        </div>
        <Buttons after={after} className="mt-4" />
      </div>
    </div>
  );
}

// ── B. Clock-in and clock-out tiles ─────────────────────────────────────────

function Tile({
  label,
  icon: Icon,
  time,
  sub,
  mode,
}: {
  label: string;
  icon: typeof LogIn;
  time: string;
  sub: ReactNode;
  mode: "next" | "done" | "idle";
}) {
  return (
    <div
      className={cn(
        "relative flex h-[118px] flex-col rounded-[24px] p-4",
        mode === "next" ? PRIMARY : GLASS,
      )}
    >
      <span
        className={cn(
          "flex items-center gap-1.5 text-[14px] font-bold",
          mode === "next" ? "text-white" : "text-white/70",
        )}
      >
        <Icon size={16} /> {label}
      </span>
      <span
        className={cn(
          "mt-auto text-[30px] leading-8 font-bold tracking-[-0.03em] tabular-nums",
          mode === "idle" ? "text-white/35" : "text-white",
        )}
      >
        {time}
      </span>
      <span
        className={cn(
          "mt-1 flex items-center gap-1 text-[12px] font-semibold",
          mode === "next" ? "text-white/80" : mode === "done" ? "text-[#7fe0b6]" : "text-white/45",
        )}
      >
        {sub}
      </span>
    </div>
  );
}

function B({ state }: { state: State }) {
  const after = state === "after";
  return (
    <div className="relative">
      <Greeting right={<Place />} />
      <div className="relative mt-6 flex items-end justify-between px-5">
        <div>
          <p className="text-[14px] font-semibold text-white/60">Kamis, 10 Desember</p>
          <BigClock time={NOW[state]} size={64} />
        </div>
        <div className="pb-2">
          <StatusChip after={after} />
        </div>
      </div>

      <div className="relative mt-5 px-4">
        <div className="grid grid-cols-2 gap-3">
          {after ? (
            <>
              <Tile
                label="Clock in"
                icon={LogIn}
                time="07:24"
                sub={
                  <>
                    <Check size={12} /> Tepat waktu
                  </>
                }
                mode="done"
              />
              <Tile
                label="Clock out"
                icon={LogOut}
                time="--:--"
                sub="Jadwal 15:30 · ketuk untuk pulang"
                mode="next"
              />
            </>
          ) : (
            <>
              <Tile
                label="Clock in"
                icon={LogIn}
                time="--:--"
                sub="Jadwal 07:30 · ketuk untuk masuk"
                mode="next"
              />
              <Tile label="Clock out" icon={LogOut} time="--:--" sub="Jadwal 15:30" mode="idle" />
            </>
          )}
        </div>
        {/* The bridge: shift progress under both tiles. */}
        <div className={cn("mt-3 rounded-[20px] px-4 py-3", GLASS)}>
          <Track p={after ? pos(NOW.after) : 0} />
          <div className="mt-2.5 flex items-center justify-between text-[12px] font-semibold text-white/55 tabular-nums">
            <span>07:30</span>
            <span className="flex items-center gap-1">
              <Coffee size={12} /> Istirahat 12:00
            </span>
            <span>15:30</span>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── C. Day arc ──────────────────────────────────────────────────────────────

const W = 340;
const R = 150;
const CX = W / 2;
const CY = 168;

function arcPoint(p: number) {
  const a = Math.PI * (1 - p);
  return { x: CX + R * Math.cos(a), y: CY - R * Math.sin(a) };
}

function arc(p0: number, p1: number) {
  const a = arcPoint(p0);
  const b = arcPoint(p1);
  return `M${a.x.toFixed(1)} ${a.y.toFixed(1)}A${R} ${R} 0 0 1 ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
}

function C({ state }: { state: State }) {
  const after = state === "after";
  const p = after ? pos(NOW.after) : 0;
  const dot = arcPoint(p);
  return (
    <div className="relative">
      <Greeting right={<Place />} />
      <div className="relative mx-auto mt-5" style={{ width: W, height: CY + 16 }}>
        <svg width={W} height={CY + 16} className="absolute inset-0 overflow-visible">
          <defs>
            <linearGradient id="dayArc" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor="#ff6cc1" />
              <stop offset="1" stopColor="#ffc53d" />
            </linearGradient>
          </defs>
          <path
            d={arc(0, 1)}
            stroke="rgb(255 255 255 / 0.1)"
            strokeWidth="8"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d={arc(BREAK[0], BREAK[1])}
            stroke="rgb(255 255 255 / 0.28)"
            strokeWidth="8"
            fill="none"
          />
          {p > 0 && (
            <path
              d={arc(0, p)}
              stroke="url(#dayArc)"
              strokeWidth="8"
              strokeLinecap="round"
              fill="none"
            />
          )}
          <circle cx={dot.x} cy={dot.y} r="13" fill="rgb(255 108 193 / 0.25)" />
          <circle cx={dot.x} cy={dot.y} r="8" fill="#c4007a" stroke="#fff" strokeWidth="3" />
        </svg>
        <div className="absolute inset-x-0 top-[58px] flex flex-col items-center">
          <p className="text-[14px] font-semibold text-white/60">Kamis, 10 Desember</p>
          <BigClock time={NOW[state]} size={60} />
          <div className="mt-2">
            <StatusChip after={after} />
          </div>
        </div>
        <span className="absolute bottom-[-14px] left-0 text-[12px] font-semibold text-white/60 tabular-nums">
          {after ? (
            <span className="flex items-center gap-1">
              <Check size={12} className="text-[#4fd69c]" /> Masuk 07:24
            </span>
          ) : (
            "Masuk 07:30"
          )}
        </span>
        <span className="absolute right-0 bottom-[-14px] text-[12px] font-semibold text-white/60 tabular-nums">
          Pulang 15:30
        </span>
      </div>
      <Buttons after={after} className="relative mx-5 mt-8" />
    </div>
  );
}
