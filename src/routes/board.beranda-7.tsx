/**
 * Design board, round 7: the approved Beranda top (centred clock, schedule |
 * live badge, two buttons) kept exactly, with three ways to make the dark
 * area feel more immersive. Motion runs live on this page.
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

export const Route = createFileRoute("/board/beranda-7")({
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

const GRAIN =
  "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 .55 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>\")";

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
          Beranda, bagian atas lebih imersif
        </h1>
        <p className="mt-3 max-w-[760px] text-[17px] leading-[26px] text-app-ink-2">
          Susunan tetap sama persis. Yang berubah hanya suasana area gelapnya. Gerakannya berjalan
          langsung di halaman ini, pelan dan tidak mengganggu.
        </p>

        <Row
          n="1"
          name="Aurora hidup"
          idea="Tiga cahaya (magenta, ungu, amber) bergerak sangat pelan di belakang, ditambah grain halus seperti foto. Ada cahaya lembut tepat di belakang jam."
        >
          <Phone>
            <Top variant="aurora" />
          </Phone>
        </Row>

        <Row
          n="2"
          stacked
          name="Langit mengikuti waktu"
          idea="Warna area gelap berubah sesuai jam, sejalan dengan sapaan: pagi hangat seperti matahari terbit, siang magenta terang, malam ungu gelap dengan bintang samar."
        >
          <div className="flex gap-8">
            <Labeled label="Pagi, 07:10">
              <Phone>
                <Top variant="sky" period="pagi" time="07:10" />
              </Phone>
            </Labeled>
            <Labeled label="Siang, 13:02">
              <Phone>
                <Top variant="sky" period="siang" time="13:02" />
              </Phone>
            </Labeled>
            <Labeled label="Malam, 21:40">
              <Phone>
                <Top variant="sky" period="malam" time="21:40" />
              </Phone>
            </Labeled>
          </div>
        </Row>

        <Row
          n="3"
          name="Dial jam"
          idea="Cincin dial samar di belakang jam, dengan titik cahaya yang berputar satu kali per menit seperti jarum detik. Satu elemen yang khas, sisanya tetap tenang."
        >
          <Phone>
            <Top variant="dial" />
          </Phone>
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

type Period = "pagi" | "siang" | "malam";

function Top({
  variant,
  period = "siang",
  time,
}: {
  variant: "aurora" | "sky" | "dial";
  period?: Period;
  time?: string;
}) {
  const now = useNow();
  const hhmm =
    time ??
    `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  const greeting =
    period === "pagi" ? "Selamat pagi" : period === "malam" ? "Selamat malam" : "Selamat siang";
  return (
    <>
      <div className="relative overflow-hidden bg-[#1f0b1d] pb-12">
        {variant === "aurora" && <Aurora />}
        {variant === "sky" && <Sky period={period} />}
        {variant === "dial" && <DialBackdrop seconds={now.getSeconds()} />}
        <img
          src="/brand/sbp-mark.png"
          alt=""
          className="pointer-events-none absolute top-[34px] -right-[78px] w-[230px] rotate-[-8deg] opacity-[0.07] mix-blend-screen"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.07] mix-blend-overlay"
          style={{ backgroundImage: GRAIN }}
        />

        <div className="relative px-5 pt-[60px]">
          <div className="flex items-center gap-3">
            <img
              src={FACE}
              alt=""
              className="h-10 w-10 rounded-full object-cover ring-2 ring-white/20"
            />
            <div className="leading-tight">
              <p className="text-[12.5px] font-medium text-white/55">{greeting}</p>
              <p className="text-[17px] font-bold text-white">Dewi Nugroho</p>
            </div>
          </div>
          <div className="mt-7 flex flex-col items-center text-center">
            <p className="text-[14px] font-medium text-white/60">Selasa, 8 Desember</p>
            <p
              className="mt-1 text-[44px] leading-[48px] font-bold tracking-[-0.045em] text-white tabular-nums"
              style={
                variant === "dial" ? undefined : { textShadow: "0 0 32px rgba(255,170,220,0.28)" }
              }
            >
              {hhmm}
            </p>
            <div className="mt-3 flex items-center gap-3">
              <span className="text-[13px] font-medium text-white/55 tabular-nums">
                Jadwal 07:30 – 15:30
              </span>
              <span className="h-4 w-px bg-white/15" />
              <Badge />
            </div>
          </div>
          <div className="mt-6 grid grid-cols-2 gap-2.5">
            <span className="flex h-11 items-center justify-center gap-2 rounded-full bg-white text-[15px] font-bold text-app-magenta shadow-[0_12px_26px_-14px_rgba(196,0,122,0.9)]">
              <LogIn size={17} strokeWidth={2.3} />
              Clock in
            </span>
            <span className="flex h-11 items-center justify-center gap-2 rounded-full border border-white/15 bg-white/8 text-[15px] font-semibold text-white backdrop-blur-md">
              <LogOut size={17} strokeWidth={2.2} />
              Clock out
            </span>
          </div>
        </div>
      </div>
      <div className="relative -mt-6 rounded-t-[28px] bg-white px-4 pt-6">
        <Tools />
      </div>
    </>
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

/** Three soft lights drifting slowly, plus a glow behind the clock. */
function Aurora() {
  const blob = (style: CSSProperties) => (
    <span aria-hidden className="b7-anim absolute rounded-full blur-3xl" style={style} />
  );
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      {blob({
        top: -120,
        right: -80,
        width: 340,
        height: 340,
        background: "rgba(196,0,122,0.55)",
        animation: "b7-drift-a 22s ease-in-out infinite",
      })}
      {blob({
        top: 120,
        left: -120,
        width: 300,
        height: 300,
        background: "rgba(120,50,170,0.45)",
        animation: "b7-drift-b 26s ease-in-out infinite",
      })}
      {blob({
        bottom: -120,
        right: 20,
        width: 260,
        height: 260,
        background: "rgba(243,183,25,0.16)",
        animation: "b7-drift-c 30s ease-in-out infinite",
      })}
      <span className="absolute top-[110px] left-1/2 h-[220px] w-[300px] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(255,255,255,0.10),transparent)]" />
    </div>
  );
}

const SKY: Record<Period, { base: string; glows: CSSProperties[]; stars?: boolean }> = {
  pagi: {
    base: "linear-gradient(180deg,#22102a 0%,#3d1534 50%,#6b2a3a 100%)",
    glows: [
      { bottom: -140, left: -60, width: 420, height: 300, background: "rgba(243,160,60,0.45)" },
      { top: -100, right: -80, width: 300, height: 300, background: "rgba(196,0,122,0.25)" },
    ],
  },
  siang: {
    base: "linear-gradient(180deg,#2a0d27 0%,#3a1236 60%,#4a1744 100%)",
    glows: [
      { top: -140, right: -60, width: 380, height: 380, background: "rgba(214,21,140,0.6)" },
      { bottom: -120, left: -80, width: 300, height: 260, background: "rgba(243,183,25,0.14)" },
    ],
  },
  malam: {
    base: "linear-gradient(180deg,#0e0716 0%,#1a0b26 60%,#24102f 100%)",
    glows: [
      { top: -120, left: -60, width: 320, height: 320, background: "rgba(90,62,194,0.35)" },
      { bottom: -140, right: -60, width: 300, height: 260, background: "rgba(196,0,122,0.18)" },
    ],
    stars: true,
  },
};

const STARS = Array.from({ length: 26 }, (_, i) => ({
  x: (i * 53) % 100,
  y: (i * 37) % 70,
  d: 2 + (i % 5),
  s: i % 3 === 0 ? 2 : 1.4,
}));

/** The sky follows the time of day. */
function Sky({ period }: { period: Period }) {
  const p = SKY[period];
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0"
      style={{ background: p.base }}
    >
      {p.glows.map((g, i) => (
        <span key={i} className="absolute rounded-full blur-3xl" style={g} />
      ))}
      {p.stars &&
        STARS.map((s, i) => (
          <span
            key={i}
            className="b7-anim absolute rounded-full bg-white"
            style={{
              left: `${s.x}%`,
              top: `${s.y}%`,
              width: s.s,
              height: s.s,
              animation: `b7-twinkle ${s.d}s ease-in-out ${i * 0.3}s infinite`,
            }}
          />
        ))}
    </div>
  );
}

/** A faint watch dial behind the clock; a light dot goes round once a minute. */
function DialBackdrop({ seconds }: { seconds: number }) {
  const [start] = useState(() => `${seconds * 6}deg`);
  const R = 92;
  const ticks = Array.from({ length: 60 }, (_, i) => i);
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      <span className="absolute -top-36 -right-24 h-[380px] w-[380px] rounded-full bg-[radial-gradient(circle,rgba(196,0,122,0.55)_0%,transparent_68%)]" />
      <span className="absolute -bottom-24 -left-28 h-[260px] w-[260px] rounded-full bg-[radial-gradient(circle,rgba(196,0,122,0.18)_0%,transparent_65%)]" />
      <div className="absolute top-[186px] left-1/2 h-0 w-0">
        <span className="absolute h-[240px] w-[240px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(255,255,255,0.08),transparent)]" />
        <svg
          width={2 * R + 20}
          height={2 * R + 20}
          viewBox={`${-R - 10} ${-R - 10} ${2 * R + 20} ${2 * R + 20}`}
          className="absolute -translate-x-1/2 -translate-y-1/2"
        >
          <circle r={R} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
          {ticks.map((i) => {
            const a = (i / 60) * Math.PI * 2;
            const long = i % 5 === 0;
            const r1 = R - (long ? 10 : 5);
            return (
              <line
                key={i}
                x1={Math.sin(a) * r1}
                y1={-Math.cos(a) * r1}
                x2={Math.sin(a) * R}
                y2={-Math.cos(a) * R}
                stroke={long ? "rgba(255,255,255,0.22)" : "rgba(255,255,255,0.10)"}
                strokeWidth={long ? 1.6 : 1}
                strokeLinecap="round"
              />
            );
          })}
        </svg>
        <span
          className="b7-anim absolute top-0 left-0 h-0 w-0"
          style={
            {
              "--b7-start": start,
              animation: "b7-orbit 60s linear infinite",
            } as CSSProperties
          }
        >
          <span
            className="absolute h-2.5 w-2.5 -translate-x-1/2 rounded-full bg-[#ff7cc4]"
            style={{ top: -R - 5, boxShadow: "0 0 12px 3px rgba(255,124,196,0.7)" }}
          />
        </span>
      </div>
    </div>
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
