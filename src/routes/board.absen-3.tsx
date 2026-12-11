/**
 * Design board, round 3 for the top of Beranda. The user found round 2 still
 * crowded; option C (the day arc) came closest but felt odd. Three calmer
 * arcs, with less around them (no location chip, no status chip, no break
 * marker), each before and after clock-in, for Dewi Nugroho (emp-161,
 * shift 07:30–15:30):
 * C1. Thin semicircle, only the time inside, the status in the end labels.
 * C2. Horizon: a wide, shallow arc under the clock, like the sun's path.
 * C3. The arc frames one button: only the next action.
 */
import { createFileRoute } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { Check, LogIn, LogOut } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { employeeById } from "@/mocks/data/employees";
import { facePhoto } from "@/mocks/time/photos";
import { IllustratedTile, type IllustratedKey } from "@/components/mobile/illustrated-icons";

export const Route = createFileRoute("/board/absen-3")({
  component: Board,
});

const me = employeeById("emp-161")!;
const photo = facePhoto(me.id, me.gender);

type State = "before" | "after";
const NOW: Record<State, string> = { before: "07:22", after: "13:05" };
/** Share of the 07:30–15:30 shift elapsed. */
const P: Record<State, number> = { before: 0, after: (13 * 60 + 5 - 450) / 480 };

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
          Busur hari, ronde 3
        </h1>
        <p className="mt-3 max-w-[820px] text-[17px] leading-[26px] text-app-ink-2">
          Lebih lega dari opsi C sebelumnya: tanpa chip lokasi, tanpa chip status, tanpa penanda
          istirahat, busur lebih tipis. Kiri: belum clock in (07:22). Kanan: sudah clock in (13:05,
          masuk 07:24).
        </p>

        <Row
          n="C1"
          title="Busur tipis"
          note="Busur setengah lingkaran yang tipis. Di dalamnya hanya tanggal dan jam. Status pindah ke ujung busur: kiri jam masuk (atau Belum masuk), kanan jam pulang. Dua tombol di bawah."
        >
          <Phone>
            <C1 state="before" />
          </Phone>
          <Phone>
            <C1 state="after" />
          </Phone>
        </Row>

        <Row
          n="C2"
          title="Cakrawala"
          note="Jam besar di atas, lalu busur lebar dan landai di bawahnya seperti lintasan matahari di cakrawala. Busur tidak lagi mengurung jam, jadi tidak ada yang bertumpuk. Status satu baris kecil di bawah jam."
        >
          <Phone>
            <C2 state="before" />
          </Phone>
          <Phone>
            <C2 state="after" />
          </Phone>
        </Row>

        <Row
          n="C3"
          title="Satu tombol di dalam busur"
          note="Busur membingkai jam dan satu tombol saja, yaitu aksi berikutnya: Clock in sebelum masuk, Clock out setelahnya. Paling lega. Clock out tanpa clock in (jarang) tetap bisa dari tab Kehadiran."
        >
          <Phone>
            <C3 state="before" />
          </Phone>
          <Phone>
            <C3 state="after" />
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
      <div className="relative flex items-center gap-2.5 px-5 pt-2">
        <img
          src={photo}
          alt=""
          className="h-9 w-9 rounded-full object-cover ring-2 ring-white/20"
        />
        <div className="min-w-0 flex-1 leading-tight">
          <p className="text-[12px] font-medium text-white/55">Selamat pagi</p>
          <p className="truncate text-[15px] font-bold text-white">{me.fullName}</p>
        </div>
      </div>
      {children}
      <div className="relative mt-9 rounded-t-[30px] bg-white px-4 pt-7 pb-6">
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

const GLASS =
  "bg-white/[0.07] backdrop-blur-xl ring-1 ring-white/[0.12] shadow-[inset_0_1px_0_rgb(255_255_255/0.18)]";
const PRIMARY =
  "bg-[linear-gradient(180deg,#e8389f,#c4007a)] text-white shadow-[0_14px_30px_-12px_rgb(232_56_159/0.85),inset_0_1px_0_rgb(255_255_255/0.3)]";

function Clock({ time, size }: { time: string; size: number }) {
  const [h, m] = time.split(":");
  return (
    <p
      className="flex items-center font-bold tracking-[-0.05em] text-white tabular-nums"
      style={{ fontSize: size, lineHeight: `${size}px` }}
    >
      {h}
      <span className="mx-[0.06em] -mt-[0.1em] text-[#ff6cc1]">:</span>
      {m}
    </p>
  );
}

function Buttons({ after }: { after: boolean }) {
  const base = "flex h-[52px] items-center justify-center gap-2 rounded-full text-[16px]";
  return (
    <div className="relative mx-5 grid grid-cols-2 gap-3">
      {after ? (
        <>
          <span className={cn(base, "bg-white/[0.06] font-semibold text-white/55")}>
            <Check size={18} className="text-[#4fd69c]" /> Clock in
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

/** An arc on a circle (cx, cy, r) from angle a0 to a1 (radians, 0 = right, counter-clockwise up). */
function arcPath(cx: number, cy: number, r: number, a0: number, a1: number) {
  const x0 = cx + r * Math.cos(a0);
  const y0 = cy - r * Math.sin(a0);
  const x1 = cx + r * Math.cos(a1);
  const y1 = cy - r * Math.sin(a1);
  return `M${x0.toFixed(1)} ${y0.toFixed(1)}A${r} ${r} 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`;
}

function Dot({ x, y }: { x: number; y: number }) {
  return (
    <>
      <circle cx={x} cy={y} r="14" fill="rgb(255 108 193 / 0.22)" />
      <circle cx={x} cy={y} r="6.5" fill="#fff" />
      <circle cx={x} cy={y} r="3.5" fill="#e8389f" />
    </>
  );
}

function Grad({ id }: { id: string }) {
  return (
    <defs>
      <linearGradient id={id} x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stopColor="#ff6cc1" />
        <stop offset="1" stopColor="#ffc53d" />
      </linearGradient>
    </defs>
  );
}

// ── C1. Thin semicircle ─────────────────────────────────────────────────────

function C1({ state }: { state: State }) {
  const after = state === "after";
  const p = P[state];
  const W = 320;
  const r = 148;
  const cx = W / 2;
  const cy = 158;
  const a = Math.PI * (1 - p);
  const id = `c1-${state}`;
  return (
    <div className="relative">
      <div className="relative mx-auto mt-6" style={{ width: W, height: cy + 6 }}>
        <svg width={W} height={cy + 6} className="absolute inset-0 overflow-visible">
          <Grad id={id} />
          <path
            d={arcPath(cx, cy, r, Math.PI, 0)}
            stroke="rgb(255 255 255 / 0.12)"
            strokeWidth="3"
            strokeLinecap="round"
            fill="none"
          />
          {p > 0 && (
            <path
              d={arcPath(cx, cy, r, Math.PI, a)}
              stroke={`url(#${id})`}
              strokeWidth="3"
              strokeLinecap="round"
              fill="none"
            />
          )}
          <Dot x={cx + r * Math.cos(a)} y={cy - r * Math.sin(a)} />
        </svg>
        <div className="absolute inset-x-0 top-[62px] flex flex-col items-center">
          <p className="text-[14px] font-medium text-white/55">Kamis, 10 Desember</p>
          <Clock time={NOW[state]} size={68} />
        </div>
      </div>
      <div className="relative mx-auto mt-2 flex w-[340px] justify-between text-[13px] font-semibold tabular-nums">
        <span className={after ? "text-white" : "text-[#ffd76a]"}>
          {after ? (
            <span className="flex items-center gap-1">
              <Check size={13} className="text-[#4fd69c]" /> Masuk 07:24
            </span>
          ) : (
            "Belum masuk"
          )}
        </span>
        <span className="text-white/55">Pulang 15:30</span>
      </div>
      <div className="mt-6">
        <Buttons after={after} />
      </div>
    </div>
  );
}

// ── C2. Horizon ─────────────────────────────────────────────────────────────

function C2({ state }: { state: State }) {
  const after = state === "after";
  const p = P[state];
  const W = 390;
  // A shallow arc: chord 340 (x 25..365), rising 44px in the middle.
  const chord = 340;
  const sag = 44;
  const r = (chord * chord) / 4 / (2 * sag) + sag / 2;
  const cx = W / 2;
  const baseY = 58;
  const cy = baseY + (r - sag);
  const half = Math.asin(chord / 2 / r);
  const a0 = Math.PI / 2 + half;
  const a1 = Math.PI / 2 - half;
  const a = a0 - (a0 - a1) * p;
  // The faint track runs past both ends to the edges.
  const ext = 0.09;
  const id = `c2-${state}`;
  return (
    <div className="relative">
      <div className="relative mt-7 flex flex-col items-center">
        <p className="text-[14px] font-medium text-white/55">Kamis, 10 Desember</p>
        <Clock time={NOW[state]} size={76} />
        <p
          className={cn(
            "mt-2 flex items-center gap-1.5 text-[14px] font-semibold",
            after ? "text-[#7fe0b6]" : "text-[#ffd76a]",
          )}
        >
          <span
            className={cn(
              "h-1.5 w-1.5 rounded-full",
              after
                ? "bg-[#4fd69c] shadow-[0_0_8px_#4fd69c]"
                : "bg-[#ffc53d] shadow-[0_0_8px_#ffc53d]",
            )}
          />
          {after ? "Bekerja 5j 41m" : "Belum clock in · jadwal 07:30"}
        </p>
      </div>
      <div className="relative mt-3" style={{ height: 84 }}>
        <svg width={W} height={84} className="absolute inset-0 overflow-visible">
          <Grad id={id} />
          <path
            d={arcPath(cx, cy, r, a0 + ext, a1 - ext)}
            stroke="rgb(255 255 255 / 0.06)"
            strokeWidth="2"
            fill="none"
          />
          <path
            d={arcPath(cx, cy, r, a0, a1)}
            stroke="rgb(255 255 255 / 0.14)"
            strokeWidth="3"
            strokeLinecap="round"
            fill="none"
          />
          {p > 0 && (
            <path
              d={arcPath(cx, cy, r, a0, a)}
              stroke={`url(#${id})`}
              strokeWidth="3"
              strokeLinecap="round"
              fill="none"
            />
          )}
          <Dot x={cx + r * Math.cos(a)} y={cy - r * Math.sin(a)} />
        </svg>
        <span className="absolute bottom-0 left-[25px] -translate-x-1/2 text-[12px] font-semibold text-white/55 tabular-nums">
          {after ? "07:24" : "07:30"}
        </span>
        <span className="absolute right-[25px] bottom-0 translate-x-1/2 text-[12px] font-semibold text-white/55 tabular-nums">
          15:30
        </span>
      </div>
      <div className="mt-5">
        <Buttons after={after} />
      </div>
    </div>
  );
}

// ── C3. One button inside the arc ───────────────────────────────────────────

function C3({ state }: { state: State }) {
  const after = state === "after";
  const p = P[state];
  const W = 330;
  const r = 152;
  const cx = W / 2;
  const cy = 170;
  const a = Math.PI * (1 - p);
  const id = `c3-${state}`;
  return (
    <div className="relative">
      <div className="relative mx-auto mt-6" style={{ width: W, height: cy + 52 }}>
        <svg width={W} height={cy + 52} className="absolute inset-0 overflow-visible">
          <Grad id={id} />
          <path
            d={arcPath(cx, cy, r, Math.PI, 0)}
            stroke="rgb(255 255 255 / 0.12)"
            strokeWidth="3"
            strokeLinecap="round"
            fill="none"
          />
          {p > 0 && (
            <path
              d={arcPath(cx, cy, r, Math.PI, a)}
              stroke={`url(#${id})`}
              strokeWidth="3"
              strokeLinecap="round"
              fill="none"
            />
          )}
          <Dot x={cx + r * Math.cos(a)} y={cy - r * Math.sin(a)} />
        </svg>
        <div className="absolute inset-x-0 top-[40px] flex flex-col items-center">
          <p className="text-[14px] font-medium text-white/55">Kamis, 10 Desember</p>
          <Clock time={NOW[state]} size={66} />
          <p
            className={cn(
              "mt-1 text-[13px] font-semibold",
              after ? "text-[#7fe0b6]" : "text-[#ffd76a]",
            )}
          >
            {after ? "Masuk 07:24 · pulang 15:30" : "Jadwal 07:30 – 15:30"}
          </p>
        </div>
        <span
          className={cn(
            "absolute bottom-0 left-1/2 flex h-[54px] w-[210px] -translate-x-1/2 items-center justify-center gap-2 rounded-full text-[17px] font-bold",
            PRIMARY,
          )}
        >
          {after ? <LogOut size={19} /> : <LogIn size={19} />}
          {after ? "Clock out" : "Clock in"}
        </span>
      </div>
    </div>
  );
}
