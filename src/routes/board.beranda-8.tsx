/**
 * Design board, round 8: same content and order as the approved Beranda top,
 * three different forms: the clock as tiles, the clock in a watch face, and
 * a joined button pair with a curved edge into the white sheet.
 */
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import {
  BatteryFull,
  CalendarClock,
  CalendarDays,
  HandCoins,
  LayoutGrid,
  LogIn,
  LogOut,
  ReceiptText,
  Signal,
  Timer,
  TreePalm,
  Wallet,
  Wifi,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/app/cn";
import { TILE_TONES, type TileTone } from "@/components/mobile/icon-tile";
import { employeeById } from "@/mocks/data/employees";
import { facePhoto } from "@/mocks/time/photos";

export const Route = createFileRoute("/board/beranda-8")({
  component: Board,
});

const DEWI = employeeById("emp-161");
const FACE = DEWI ? facePhoto(DEWI.id, DEWI.gender) : "";

const CSS = `
@keyframes b7-drift-a { 0%,100% { transform: translate(0,0) scale(1) } 50% { transform: translate(-60px,40px) scale(1.15) } }
@keyframes b7-drift-b { 0%,100% { transform: translate(0,0) scale(1) } 50% { transform: translate(70px,-30px) scale(0.9) } }
@keyframes b7-drift-c { 0%,100% { transform: translate(0,0) scale(1) } 50% { transform: translate(-30px,-50px) scale(1.2) } }
@keyframes b7-orbit { from { transform: rotate(var(--b7-start)) } to { transform: rotate(calc(var(--b7-start) + 360deg)) } }
@keyframes b7-twinkle { 0%,100% { opacity: .25 } 50% { opacity: .9 } }
@keyframes b7-ping { 75%,100% { transform: scale(2); opacity: 0 } }
@media (prefers-reduced-motion: reduce) { .b7-anim { animation: none !important } }
`;

function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  return now;
}

// ── Board ───────────────────────────────────────────────────────────────────

function Board() {
  return (
    <div className="min-h-dvh bg-[#ece6ea] pb-24 text-app-ink">
      <style>{CSS}</style>
      <div className="mx-auto max-w-[1360px] px-10 pt-14">
        <img src="/brand/sbp-logo.png" alt="SBP" className="h-8" />
        <h1 className="mt-6 text-[40px] leading-[44px] font-bold tracking-[-0.03em]">
          Beranda, bentuk bagian atas
        </h1>
        <p className="mt-3 max-w-[760px] text-[17px] leading-[26px] text-app-ink-2">
          Isi dan urutannya tetap: tanggal, jam, jadwal dan status, dua tombol. Yang berubah
          bentuknya. Sebelah kiri tiap opsi adalah versi sekarang untuk pembanding.
        </p>

        <Row
          n="A"
          name="Ubin angka"
          idea="Setiap angka jam di ubin kaca sendiri, seperti jam flip. Dua tombol menjadi satu kapsul bersambung."
        >
          <div className="flex gap-8">
            <Labeled label="Sekarang">
              <Phone>
                <Top form="now" />
              </Phone>
            </Labeled>
            <Labeled label="Opsi A">
              <Phone>
                <Top form="tiles" />
              </Phone>
            </Labeled>
          </div>
        </Row>

        <Row
          n="B"
          name="Jam bundar"
          idea="Jam di dalam lingkaran kaca seperti muka jam tangan, status di dalamnya. Area gelap berakhir dengan lengkungan lembut."
        >
          <Labeled label="Opsi B">
            <Phone>
              <Top form="watch" />
            </Phone>
          </Labeled>
        </Row>

        <Row
          n="C"
          name="Tombol bersambung"
          idea="Paling dekat dengan sekarang: jam tetap, dua tombol menjadi satu kapsul, dan batas ke lembar putih melengkung ke atas di tengah."
        >
          <Labeled label="Opsi C">
            <Phone>
              <Top form="joined" />
            </Phone>
          </Labeled>
        </Row>
      </div>
    </div>
  );
}

function Row({
  n,
  name,
  idea,
  stacked,
  children,
}: {
  n: string;
  name: string;
  idea: string;
  /** Text above the phones instead of beside them (for wide rows). */
  stacked?: boolean;
  children: ReactNode;
}) {
  return (
    <section className={cn("mt-16 flex gap-12", stacked && "flex-col gap-8")}>
      <div className={cn("shrink-0 pt-4", stacked ? "max-w-[640px]" : "w-[320px]")}>
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-app-plum-deep text-[18px] font-bold text-white">
            {n}
          </span>
          <h2 className="text-[26px] font-bold tracking-[-0.02em]">{name}</h2>
        </div>
        <p className="mt-5 text-[16px] leading-[25px] text-app-ink-2">{idea}</p>
      </div>
      {children}
    </section>
  );
}

function Labeled({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      {children}
      <p className="mt-3 text-center text-[14px] font-medium text-app-ink-2">{label}</p>
    </div>
  );
}

function Phone({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-[58px] bg-[linear-gradient(145deg,#5a4a57,#1a1318_55%,#4b3d48)] p-[3px] shadow-[0_50px_80px_-40px_rgba(42,13,39,0.55)]">
      <div className="rounded-[55px] bg-black p-[11px]">
        <div className="relative isolate h-[640px] w-[390px] overflow-hidden rounded-[46px] bg-white">
          {children}
          <div className="pointer-events-none absolute inset-x-0 top-0 z-50 flex h-[50px] items-center justify-between px-[34px] pt-[6px] text-[16px] font-semibold text-white">
            <span>13:02</span>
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

// ── The top, three ways ─────────────────────────────────────────────────────

type Form = "now" | "tiles" | "watch" | "joined";

function Top({ form }: { form: Form }) {
  const now = useNow();
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  const curved = form === "watch" || form === "joined";
  return (
    <>
      <div className={cn("relative overflow-hidden bg-[#1f0b1d]", curved ? "pb-16" : "pb-12")}>
        <span className="pointer-events-none absolute -top-44 -right-24 h-[400px] w-[400px] rounded-full bg-[radial-gradient(circle,rgba(160,40,150,0.55)_0%,transparent_68%)]" />
        <span className="pointer-events-none absolute -bottom-24 -left-28 h-[260px] w-[260px] rounded-full bg-[radial-gradient(circle,rgba(196,0,122,0.2)_0%,transparent_65%)]" />
        <img
          src="/brand/sbp-mark.png"
          alt=""
          className="pointer-events-none absolute top-[34px] -right-[78px] w-[230px] rotate-[-8deg] opacity-[0.07] mix-blend-screen"
        />

        <div className="relative px-5 pt-[60px]">
          <div className="flex items-center gap-3">
            <img
              src={FACE}
              alt=""
              className="h-10 w-10 rounded-full object-cover ring-2 ring-white/20"
            />
            <div className="leading-tight">
              <p className="text-[12.5px] font-medium text-white/55">Selamat siang</p>
              <p className="text-[17px] font-bold text-white">Dewi Nugroho</p>
            </div>
          </div>

          {form === "watch" ? (
            <Watch hh={hh} mm={mm} seconds={now.getSeconds()} />
          ) : (
            <div className="mt-7 flex flex-col items-center text-center">
              <p className="text-[14px] font-medium text-white/60">Selasa, 8 Desember</p>
              {form === "tiles" ? (
                <Tiles hh={hh} mm={mm} />
              ) : (
                <p className="mt-1 text-[44px] leading-[48px] font-bold tracking-[-0.045em] text-white tabular-nums">
                  {hh}:{mm}
                </p>
              )}
              <div className={cn("flex items-center gap-3", form === "tiles" ? "mt-4" : "mt-3")}>
                <span className="text-[13px] font-medium text-white/55 tabular-nums">
                  Jadwal 07:30 – 15:30
                </span>
                <span className="h-4 w-px bg-white/15" />
                <Badge />
              </div>
            </div>
          )}

          <div className="mt-6">{form === "now" ? <TwoButtons /> : <JoinedButtons />}</div>
        </div>

        {curved && <CurveEdge />}
      </div>
      <div
        className={cn(
          "relative bg-white px-4",
          curved ? "-mt-px pt-3" : "-mt-6 rounded-t-[28px] pt-6",
        )}
      >
        <Tools />
      </div>
    </>
  );
}

/** Each digit on its own frosted tile, like a flip clock. */
function Tiles({ hh, mm }: { hh: string; mm: string }) {
  const tile = (d: string, k: string) => (
    <span
      key={k}
      className="relative flex h-[64px] w-[48px] items-center justify-center overflow-hidden rounded-[14px] border border-white/12 bg-white/[0.08] text-[40px] font-bold tracking-[-0.03em] text-white tabular-nums shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_10px_24px_-14px_rgba(0,0,0,0.6)] backdrop-blur-md"
    >
      {d}
      <span className="absolute inset-x-0 top-1/2 h-px bg-black/25" />
    </span>
  );
  return (
    <div className="mt-3 flex items-center gap-1.5">
      {tile(hh[0]!, "h0")}
      {tile(hh[1]!, "h1")}
      <span className="mx-1 flex flex-col gap-2">
        <span className="h-1.5 w-1.5 rounded-full bg-white/70" />
        <span className="h-1.5 w-1.5 rounded-full bg-white/70" />
      </span>
      {tile(mm[0]!, "m0")}
      {tile(mm[1]!, "m1")}
    </div>
  );
}

/** A frosted watch face: date, time and status inside; ticks round the edge. */
function Watch({ hh, mm, seconds }: { hh: string; mm: string; seconds: number }) {
  const R = 104;
  const [start] = useState(() => `${seconds * 6}deg`);
  return (
    <div className="relative mx-auto mt-5 h-[220px] w-[220px]">
      <span className="absolute inset-0 rounded-full border border-white/12 bg-white/[0.06] shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_24px_50px_-24px_rgba(0,0,0,0.7)] backdrop-blur-md" />
      <svg width="220" height="220" viewBox="-110 -110 220 220" className="absolute inset-0">
        {Array.from({ length: 60 }, (_, i) => {
          const a = (i / 60) * Math.PI * 2;
          const long = i % 5 === 0;
          const r1 = R - (long ? 8 : 4);
          return (
            <line
              key={i}
              x1={Math.sin(a) * r1}
              y1={-Math.cos(a) * r1}
              x2={Math.sin(a) * R}
              y2={-Math.cos(a) * R}
              stroke={long ? "rgba(255,255,255,0.28)" : "rgba(255,255,255,0.12)"}
              strokeWidth={long ? 1.6 : 1}
              strokeLinecap="round"
            />
          );
        })}
      </svg>
      <span
        className="b7-anim absolute top-1/2 left-1/2 h-0 w-0"
        style={{ "--b7-start": start, animation: "b7-orbit 60s linear infinite" } as CSSProperties}
      >
        <span
          className="absolute h-2 w-2 -translate-x-1/2 rounded-full bg-[#ff7cc4]"
          style={{ top: -R - 1, boxShadow: "0 0 10px 3px rgba(255,124,196,0.7)" }}
        />
      </span>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <p className="text-[13px] font-medium text-white/60">Sel, 8 Des</p>
        <p className="text-[44px] leading-[48px] font-bold tracking-[-0.045em] text-white tabular-nums">
          {hh}:{mm}
        </p>
        <p className="mt-0.5 text-[12.5px] font-medium text-white/50 tabular-nums">07:30 – 15:30</p>
        <div className="mt-2.5">
          <Badge />
        </div>
      </div>
    </div>
  );
}

function TwoButtons() {
  return (
    <div className="grid grid-cols-2 gap-2.5">
      <span className="flex h-11 items-center justify-center gap-2 rounded-full bg-white text-[15px] font-bold text-app-magenta shadow-[0_12px_26px_-14px_rgba(196,0,122,0.9)]">
        <LogIn size={17} strokeWidth={2.3} />
        Clock in
      </span>
      <span className="flex h-11 items-center justify-center gap-2 rounded-full border border-white/15 bg-white/8 text-[15px] font-semibold text-white backdrop-blur-md">
        <LogOut size={17} strokeWidth={2.2} />
        Clock out
      </span>
    </div>
  );
}

/** One capsule: the next action fills its half, the other half stays glass. */
function JoinedButtons() {
  return (
    <div className="grid h-[52px] grid-cols-2 rounded-full border border-white/12 bg-white/[0.07] p-1 backdrop-blur-md">
      <span className="flex items-center justify-center gap-2 rounded-full bg-white text-[15px] font-bold text-app-magenta shadow-[0_8px_20px_-10px_rgba(196,0,122,0.9)]">
        <LogIn size={17} strokeWidth={2.3} />
        Clock in
      </span>
      <span className="flex items-center justify-center gap-2 rounded-full text-[15px] font-semibold text-white/85">
        <LogOut size={17} strokeWidth={2.2} />
        Clock out
      </span>
    </div>
  );
}

/** The white sheet rises in a soft arc instead of a straight edge. */
function CurveEdge() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 390 40"
      preserveAspectRatio="none"
      className="absolute inset-x-0 bottom-0 h-10 w-full"
    >
      <path d="M0 40 L0 22 Q195 -14 390 22 L390 40 Z" fill="white" />
    </svg>
  );
}

function Badge() {
  return (
    <span
      className="inline-flex h-7 items-center gap-2 rounded-full px-3 text-[12.5px] font-semibold"
      style={{
        background:
          "radial-gradient(120% 140% at 0% 50%, rgb(243 183 25 / 0.22) 0%, rgb(255 255 255 / 0.06) 60%)",
        boxShadow: "inset 0 0 0 1px rgb(243 183 25 / 0.28), 0 0 18px -4px rgb(243 183 25 / 0.45)",
      }}
    >
      <span className="relative flex h-2 w-2">
        <span
          className="b7-anim absolute inset-0 rounded-full bg-[#f3b719] opacity-70"
          style={{ animation: "b7-ping 1.6s cubic-bezier(0,0,.2,1) infinite" }}
        />
        <span className="relative h-2 w-2 rounded-full bg-[#f3b719]" />
      </span>
      <span className="text-[#ffd977]">Belum clock in</span>
    </span>
  );
}

// ── Quick tools (unchanged, for context) ────────────────────────────────────

const TOOLS: { icon: LucideIcon; label: string; tone: TileTone }[] = [
  { icon: TreePalm, label: "Cuti", tone: "blue" },
  { icon: Timer, label: "Lembur", tone: "violet" },
  { icon: ReceiptText, label: "Reimburse", tone: "green" },
  { icon: Wallet, label: "Slip gaji", tone: "magenta" },
  { icon: HandCoins, label: "Kasbon", tone: "amber" },
  { icon: CalendarDays, label: "Jadwal", tone: "teal" },
  { icon: CalendarClock, label: "Koreksi", tone: "orange" },
  { icon: LayoutGrid, label: "Semua", tone: "slate" },
];

function Tools() {
  return (
    <div className="grid grid-cols-4 gap-x-1 gap-y-4">
      {TOOLS.map((t) => (
        <div key={t.label} className="flex flex-col items-center gap-2">
          <span
            className={cn(
              "flex h-[56px] w-[56px] items-center justify-center rounded-[19px] shadow-[inset_0_1px_0_rgba(255,255,255,0.9),inset_0_0_0_1px_rgba(42,13,39,0.04)]",
              TILE_TONES[t.tone],
            )}
          >
            <t.icon size={24} strokeWidth={2} />
          </span>
          <span className="text-[12px] font-semibold text-app-ink">{t.label}</span>
        </div>
      ))}
    </div>
  );
}
