/**
 * Design board, round 4 for the top of Beranda. The user clarified that what
 * they liked in /board/absen option 2 was the information, not the arc:
 * minutes until clock-in, hours worked, time left until clock-out, and a
 * note once clock-out time has passed. It must feel seamless, not crowded.
 *
 * The approved top stays (date, clock tiles, two buttons); only how that
 * information appears changes. Three ways, each across the five states of a
 * day for Dewi Nugroho (shift 07:30–15:30):
 * 1. before (07:22)  2. late, not in (07:42)  3. working (13:05, in 07:24)
 * 4. past clock-out time (15:55)  5. done (15:40, out 15:34)
 */
import { createFileRoute } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { Check, LogIn, LogOut } from "lucide-react";
import { cn } from "@/lib/app/cn";

export const Route = createFileRoute("/board/absen-4")({
  component: Board,
});

type Tone = "amber" | "red" | "green" | "plain";
interface S {
  key: string;
  caption: string;
  now: string;
  /** Clocked in / out at. */
  inAt?: string;
  outAt?: string;
  /** The one-line status. */
  lead: string;
  tail?: string;
  tone: Tone;
  /** Share of the shift elapsed; >1 means past clock-out time. */
  p: number;
  /** Hints for the buttons (variant 3). */
  inHint: string;
  outHint: string;
}

const STATES: S[] = [
  {
    key: "before",
    caption: "Sebelum masuk",
    now: "07:22",
    lead: "Masuk 8 menit lagi",
    tone: "amber",
    p: 0,
    inHint: "8 menit lagi",
    outHint: "Jadwal 15:30",
  },
  {
    key: "late",
    caption: "Terlambat, belum clock in",
    now: "07:42",
    lead: "Terlambat 12 menit",
    tone: "red",
    p: 12 / 480,
    inHint: "Terlambat 12 mnt",
    outHint: "Jadwal 15:30",
  },
  {
    key: "working",
    caption: "Sedang bekerja",
    now: "13:05",
    inAt: "07:24",
    lead: "Bekerja 5j 41m",
    tail: "pulang 2j 25m lagi",
    tone: "green",
    p: 335 / 480,
    inHint: "07:24",
    outHint: "2j 25m lagi",
  },
  {
    key: "over",
    caption: "Lewat jam pulang",
    now: "15:55",
    inAt: "07:24",
    lead: "Lewat jam pulang 25 menit",
    tone: "amber",
    p: 505 / 480,
    inHint: "07:24",
    outHint: "Lewat 25 mnt",
  },
  {
    key: "done",
    caption: "Selesai",
    now: "15:40",
    inAt: "07:24",
    outAt: "15:34",
    lead: "Selesai, kerja 8j 10m",
    tone: "plain",
    p: 1,
    inHint: "07:24",
    outHint: "15:34",
  },
];

const TONE: Record<Tone, { text: string; dot: string }> = {
  amber: { text: "text-[#ffd76a]", dot: "bg-[#ffc53d] shadow-[0_0_8px_#ffc53d]" },
  red: { text: "text-[#ff9aa8]", dot: "bg-[#ff5a6e] shadow-[0_0_8px_#ff5a6e]" },
  green: { text: "text-[#7fe0b6]", dot: "bg-[#4fd69c] shadow-[0_0_8px_#4fd69c]" },
  plain: { text: "text-white/80", dot: "bg-white/70" },
};

function Board() {
  return (
    <div className="min-h-dvh bg-[#e9e3e7] pb-24 text-app-ink">
      <div className="mx-auto max-w-[1520px] px-10 pt-14">
        <img src="/brand/sbp-logo.png" alt="SBP" className="h-8" />
        <h1 className="mt-6 text-[40px] leading-[44px] font-bold tracking-[-0.03em]">
          Info waktu di bagian atas Beranda
        </h1>
        <p className="mt-3 max-w-[900px] text-[17px] leading-[26px] text-app-ink-2">
          Tampilan atas tetap seperti sekarang (tanggal, jam, dua tombol). Yang berubah hanya cara
          info waktunya muncul: berapa menit lagi masuk, sudah berapa lama bekerja, berapa lama lagi
          pulang, dan keterangan kalau sudah lewat jam pulang. Lima keadaan dalam sehari, jadwal
          07:30 – 15:30.
        </p>

        <div className="mt-10 grid grid-cols-5 gap-5 pl-[300px]">
          {STATES.map((s, i) => (
            <p key={s.key} className="text-[14px] font-semibold text-app-ink-2">
              {i + 1}. {s.caption}
              <span className="block font-medium text-app-ink-3">Jam {s.now}</span>
            </p>
          ))}
        </div>

        <Variant
          n="1"
          title="Satu baris pintar"
          note="Baris di bawah jam yang sekarang berisi jadwal dan status diganti satu kalimat yang berubah sesuai waktu. Tidak ada elemen baru sama sekali."
        >
          {STATES.map((s) => (
            <Top key={s.key} s={s}>
              <Line s={s} />
            </Top>
          ))}
        </Variant>

        <Variant
          n="2"
          title="Baris pintar dan garis tipis"
          note="Kalimat yang sama, ditambah garis progres setipis rambut di atas tombol dengan jam masuk dan pulang di ujungnya. Lewat jam pulang garisnya penuh dan ujungnya menyala kuning."
        >
          {STATES.map((s) => (
            <Top key={s.key} s={s} bar>
              <Line s={s} />
            </Top>
          ))}
        </Variant>

        <Variant
          n="3"
          title="Info di tombol"
          note="Baris di bawah jam hanya status singkat. Hitungan waktunya ada di dalam tombol sebagai baris kedua: Clock in '8 menit lagi', Clock out '2j 25m lagi' atau 'Lewat 25 mnt'. Info muncul tepat di tombol yang akan diketuk."
        >
          {STATES.map((s) => (
            <Top key={s.key} s={s} hints>
              <Line s={s} short />
            </Top>
          ))}
        </Variant>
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
    <section className="mt-6 grid grid-cols-[280px_1fr] items-start gap-5 border-t border-black/5 pt-6">
      <div className="pt-2 pr-4">
        <p className="text-[15px] font-bold text-app-magenta">Opsi {n}</p>
        <p className="mt-1 text-[22px] leading-7 font-bold tracking-[-0.02em]">{title}</p>
        <p className="mt-2 text-[15px] leading-[23px] text-app-ink-2">{note}</p>
      </div>
      <div className="grid grid-cols-5 gap-5">{children}</div>
    </section>
  );
}

/**
 * The approved dark top at 390px, scaled to fit five across: date, clock
 * tiles, the status line, two buttons, and the edge of the white sheet.
 */
function Top({
  s,
  bar,
  hints,
  children,
}: {
  s: S;
  bar?: boolean;
  hints?: boolean;
  children: ReactNode;
}) {
  const scale = 0.56;
  return (
    <div style={{ width: 390 * scale, height: 316 * scale }}>
      <div
        className="relative w-[390px] origin-top-left overflow-hidden rounded-[36px] bg-[#1d0a1b] shadow-[0_30px_60px_-30px_rgba(42,13,39,0.6)]"
        style={{ transform: `scale(${scale})`, height: 316 }}
      >
        <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="absolute -top-44 -right-24 h-[400px] w-[400px] rounded-full bg-[radial-gradient(circle,rgb(160_40_150/0.55)_0%,transparent_68%)]" />
          <img
            src="/brand/sbp-mark.png"
            alt=""
            className="absolute -top-4 -right-[78px] w-[230px] rotate-[-8deg] opacity-[0.08] mix-blend-screen"
          />
        </div>
        <div className="relative px-5 pt-8">
          <p className="text-center text-[14px] font-medium text-white/60">Kamis, 10 Desember</p>
          <div className="mt-2 flex items-center justify-center gap-1.5">
            {s.now.split("").map((d, i) =>
              d === ":" ? (
                <span key={i} className="px-0.5 text-[26px] font-bold text-white/60">
                  :
                </span>
              ) : (
                <span
                  key={i}
                  className="flex h-[66px] w-[52px] items-center justify-center rounded-[14px] bg-white/[0.06] text-[42px] font-bold text-white ring-1 ring-white/12"
                >
                  {d}
                </span>
              ),
            )}
          </div>
          <div className="mt-4 flex justify-center">{children}</div>
          {bar ? <Bar s={s} /> : <div className="h-7" />}
          <Buttons s={s} hints={hints} />
        </div>
        <div className="absolute inset-x-0 bottom-0 h-7 rounded-t-[28px] bg-white" />
      </div>
    </div>
  );
}

function Line({ s, short }: { s: S; short?: boolean }) {
  const t = TONE[s.tone];
  const lead = short
    ? {
        before: "Belum clock in",
        late: "Belum clock in",
        working: "Bekerja 5j 41m",
        over: "Belum clock out",
        done: "Selesai, kerja 8j 10m",
      }[s.key]!
    : s.lead;
  return (
    <p className="flex items-center gap-2 text-[15px] font-semibold whitespace-nowrap">
      {s.key === "done" ? (
        <Check size={16} className="text-[#7fe0b6]" />
      ) : (
        <span className={cn("h-2 w-2 rounded-full", t.dot)} />
      )}
      <span className={t.text}>{lead}</span>
      {!short && s.tail && <span className="text-white/55">· {s.tail}</span>}
      {(short || (!s.tail && s.key !== "done" && s.key !== "over")) && (
        <span className="text-white/45 tabular-nums">· 07:30 – 15:30</span>
      )}
    </p>
  );
}

function Bar({ s }: { s: S }) {
  const over = s.p > 1;
  const fill = Math.min(1, s.p);
  return (
    <div className="mt-5 mb-4 px-1">
      <div className="relative h-[3px] rounded-full bg-white/12">
        <div
          className={cn(
            "absolute inset-y-0 left-0 rounded-full",
            s.key === "done"
              ? "bg-white/50"
              : s.tone === "red"
                ? "bg-[#ff5a6e]"
                : "bg-[linear-gradient(90deg,#ff6cc1,#ffc53d)]",
          )}
          style={{ width: `${fill * 100}%` }}
        />
        {s.key !== "done" && (
          <span
            className={cn(
              "absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full",
              over
                ? "bg-[#ffc53d] shadow-[0_0_10px_#ffc53d]"
                : "bg-white shadow-[0_0_10px_rgb(255_108_193/0.9)]",
            )}
            style={{ left: `${fill * 100}%` }}
          />
        )}
      </div>
      <div className="mt-1.5 flex justify-between text-[12px] font-semibold text-white/45 tabular-nums">
        <span>{s.inAt ? `Masuk ${s.inAt}` : "07:30"}</span>
        <span>{s.outAt ? `Pulang ${s.outAt}` : "15:30"}</span>
      </div>
    </div>
  );
}

function Buttons({ s, hints }: { s: S; hints?: boolean }) {
  const inDone = !!s.inAt;
  const outDone = !!s.outAt;
  const h = hints ? "h-[58px]" : "h-12";
  const base = cn(
    "flex min-w-0 items-center justify-center gap-2 rounded-full px-3 whitespace-nowrap",
    h,
  );
  const filled = "bg-white text-app-magenta shadow-[0_12px_26px_-14px_rgb(196_0_122/0.9)]";
  const quiet = "border border-white/15 bg-white/8 text-white";
  const done = "bg-white/8 text-white/60";

  const inStyle = inDone ? done : filled;
  const outStyle = outDone ? done : inDone ? filled : quiet;

  return (
    <div className="grid grid-cols-2 gap-2.5">
      <span className={cn(base, inStyle)}>
        {inDone ? <Check size={18} className="text-[#7fe0b6]" /> : <LogIn size={18} />}
        <Label
          main={inDone && !hints ? `Masuk ${s.inAt}` : "Clock in"}
          hint={hints ? s.inHint : undefined}
          warn={hints && s.key === "late"}
          strong={!inDone}
        />
      </span>
      <span className={cn(base, outStyle)}>
        {outDone ? <Check size={18} className="text-[#7fe0b6]" /> : <LogOut size={18} />}
        <Label
          main={outDone && !hints ? `Pulang ${s.outAt}` : "Clock out"}
          hint={hints ? s.outHint : undefined}
          warn={hints && s.key === "over"}
          strong={inDone && !outDone}
        />
      </span>
    </div>
  );
}

function Label({
  main,
  hint,
  warn,
  strong,
}: {
  main: string;
  hint?: string;
  warn?: boolean;
  strong?: boolean;
}) {
  return (
    <span className="flex flex-col items-start leading-tight">
      <span className={cn("text-[16px]", strong ? "font-bold" : "font-semibold")}>{main}</span>
      {hint && (
        <span
          className={cn(
            "text-[12px] font-semibold tabular-nums opacity-75",
            warn && "text-[#e0457a] opacity-100",
          )}
        >
          {hint}
        </span>
      )}
    </span>
  );
}
