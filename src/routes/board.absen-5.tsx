/**
 * Design board, round 5 for the clock card at the top of Beranda, back to
 * the reference the user gave (the Mitha card): left aligned, a label with
 * a chip on the right, one big figure, a bar, one wide button; past the
 * shift, the full day small over a full bar and the time beyond it large on
 * the right. What made the first build look poor was the units: tiny
 * subscript "j"/"m". Here they are the figure's own size and weight, as in
 * the reference. Late sits under the figure in every state. Two settings:
 * inside a gradient card, and straight on the dark top.
 */
import { createFileRoute } from "@tanstack/react-router";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { AlarmClock, Check, Clock3, LogIn, LogOut } from "lucide-react";
import { cn } from "@/lib/app/cn";

export const Route = createFileRoute("/board/absen-5")({
  component: Board,
});

type Big = { time: string } | { h: number; m: number; plus?: boolean };

interface S {
  key: string;
  caption: string;
  label: string;
  big: Big;
  lateNow?: string;
  lateIn?: string;
  /** Past the shift: the full day, shown small over the bar. */
  full?: { h: number; m: number };
  p?: number;
  bar?: "working" | "full" | "done";
  button: "in" | "out" | null;
  doneLine?: string;
}

const SHIFT = "07:30 – 15:30";

const STATES: S[] = [
  {
    key: "before",
    caption: "Belum clock in",
    label: "Belum clock in",
    big: { time: "06:50" },
    button: "in",
  },
  {
    key: "late",
    caption: "Terlambat, belum clock in",
    label: "Belum clock in",
    big: { time: "08:12" },
    lateNow: "Terlambat 42 m · insentif Rp 300 rb hangus",
    button: "in",
  },
  {
    key: "working",
    caption: "Sedang bekerja (masuk telat)",
    label: "Clock in 07:42",
    big: { h: 3, m: 5 },
    lateIn: "Terlambat 12 menit",
    p: 0.41,
    bar: "working",
    button: "out",
  },
  {
    key: "over",
    caption: "Lewat jam kerja",
    label: "Clock in 07:22",
    big: { h: 2, m: 3, plus: true },
    full: { h: 8, m: 0 },
    p: 1,
    bar: "full",
    button: "out",
  },
  {
    key: "done",
    caption: "Sudah clock out",
    label: "Clock out 17:33",
    big: { h: 10, m: 11 },
    p: 1,
    bar: "done",
    button: null,
    doneLine: "Masuk 07:22 · Pulang 17:33",
  },
];

function Board() {
  return (
    <div className="min-h-dvh bg-[#e9e3e7] pb-24 text-app-ink">
      <div className="mx-auto max-w-[1560px] px-10 pt-14">
        <img src="/brand/sbp-logo.png" alt="SBP" className="h-8" />
        <h1 className="mt-6 text-[40px] leading-[44px] font-bold tracking-[-0.03em]">
          Kartu clock in di Beranda: kartu di atas latar gelap
        </h1>
        <p className="mt-3 max-w-[960px] text-[17px] leading-[26px] text-app-ink-2">
          Latar Beranda tetap gelap seperti sekarang, isi kartu tetap Opsi A. Yang dieksplor bahan
          kartunya.
        </p>

        <div className="mt-10 grid grid-cols-5 gap-5 pl-[300px]">
          {STATES.map((s, i) => (
            <p key={s.key} className="text-[14px] font-semibold text-app-ink-2">
              {i + 1}. {s.caption}
            </p>
          ))}
        </div>

        <Variant
          n="1"
          title="Kaca"
          note="Kartu kaca tipis di atas latar gelap: putih transparan, garis tepi halus dan kilau di tepi atas, latar ungu tetap terlihat menembus. Clock in magenta, Clock out putih."
        >
          {STATES.map((s) => (
            <Phone key={s.key}>
              <DarkPage s={s} look="glass" />
            </Phone>
          ))}
        </Variant>

        <Variant
          n="2"
          title="Tonal"
          note="Kartu plum gelap yang sedikit lebih terang dari latar, tanpa transparansi. Cahaya magenta lembut di sudut kanan atas dan garis lingkaran tipis seperti referensi."
        >
          {STATES.map((s) => (
            <Phone key={s.key}>
              <DarkPage s={s} look="tonal" />
            </Phone>
          ))}
        </Variant>

        <Variant
          n="3"
          title="Garis gradasi"
          note="Kartu hampir transparan dengan garis tepi gradasi pink ke ungu yang memudar ke bawah. Paling ringan, kartu terasa digambar, bukan ditumpuk."
        >
          {STATES.map((s) => (
            <Phone key={s.key}>
              <DarkPage s={s} look="outline" />
            </Phone>
          ))}
        </Variant>

        <Variant
          n="4"
          title="Kaca dengan aksen"
          note="Kaca seperti Opsi 1, tapi ada pita gradasi magenta tipis di tepi atas kartu yang ikut berubah warna: magenta sebelum masuk, hijau setelah jam kerja terpenuhi, abu setelah pulang."
        >
          {STATES.map((s) => (
            <Phone key={s.key}>
              <DarkPage s={s} look="accent" />
            </Phone>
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

/** A phone screen at 390 px, scaled to the cell. */
function Phone({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.6);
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
      className="relative aspect-[390/600] overflow-hidden rounded-[24px] bg-white shadow-[0_20px_40px_-24px_rgb(40_0_30/0.6)]"
    >
      <div
        className="absolute top-0 left-0 h-[600px] w-[390px] origin-top-left overflow-hidden"
        style={{ transform: `scale(${scale})` }}
      >
        {children}
      </div>
    </div>
  );
}

function Greeting({ dark }: { dark?: boolean }) {
  return (
    <div className="relative flex items-center gap-2.5">
      <span className={cn("h-10 w-10 rounded-full", dark ? "bg-[#e3d6e0]" : "bg-white/25")} />
      <div className="leading-tight">
        <p className={cn("text-[13px]", dark ? "text-[#8a7685]" : "text-white/65")}>Selamat pagi</p>
        <p className={cn("text-[16px] font-bold", dark ? "text-[#2a1027]" : "text-white")}>
          Dewi Nugroho
        </p>
      </div>
    </div>
  );
}

const QUICK = [
  { l: "Cuti", c: "#e3efff" },
  { l: "Lembur", c: "#ece6ff" },
  { l: "Reimburse", c: "#e2f6ee" },
  { l: "Slip gaji", c: "#ffe6f1" },
];

function Quick() {
  return (
    <div className="grid grid-cols-4 px-4">
      {QUICK.map((q) => (
        <div key={q.l} className="flex flex-col items-center gap-2">
          <span className="h-[58px] w-[58px] rounded-full" style={{ background: q.c }} />
          <span className="text-[13.5px] text-[#2a1027]">{q.l}</span>
        </div>
      ))}
    </div>
  );
}

type Look = "glass" | "tonal" | "outline" | "accent";

function DarkPage({ s, look }: { s: S; look: Look }) {
  return (
    <div className="h-full bg-white">
      <div className="relative overflow-hidden bg-[#1f0b1d] px-5 pt-6 pb-12">
        <div className="pointer-events-none absolute -top-44 -right-24 h-[400px] w-[400px] rounded-full bg-[radial-gradient(circle,rgb(160_40_150/0.6)_0%,transparent_68%)]" />
        <div className="pointer-events-none absolute top-[180px] -left-24 h-[260px] w-[260px] rounded-full bg-[radial-gradient(circle,rgb(196_0_122/0.28)_0%,transparent_70%)]" />
        <img
          src="/brand/sbp-mark.png"
          alt=""
          className="pointer-events-none absolute -top-2 -right-[78px] w-[230px] rotate-[-8deg] opacity-[0.08] mix-blend-screen"
        />
        <Greeting />
        <div className="relative mt-5">
          <Shell s={s} look={look}>
            <Card s={s} bare />
          </Shell>
        </div>
      </div>
      <div className="relative -mt-7 rounded-t-[28px] bg-white pt-6">
        <Quick />
      </div>
    </div>
  );
}

function Shell({ s, look, children }: { s: S; look: Look; children: ReactNode }) {
  if (look === "tonal")
    return (
      <div className="relative overflow-hidden rounded-[26px] bg-[#34112f] p-5 shadow-[0_24px_40px_-24px_rgb(0_0_0/0.8)]">
        <div className="pointer-events-none absolute -top-24 -right-20 h-[220px] w-[220px] rounded-full bg-[radial-gradient(circle,rgb(232_56_159/0.45)_0%,transparent_70%)]" />
        <span className="pointer-events-none absolute -top-12 right-[-40px] h-[200px] w-[200px] rounded-full border border-white/10" />
        <div className="relative">{children}</div>
      </div>
    );
  if (look === "outline")
    return (
      <div className="relative rounded-[26px] bg-[linear-gradient(180deg,rgb(255_108_193/0.75),rgb(160_80_200/0.35)_45%,rgb(255_255_255/0.06))] p-px">
        <div className="relative overflow-hidden rounded-[25px] bg-[#230d21]/90 p-5">
          <div className="relative">{children}</div>
        </div>
      </div>
    );
  const accent =
    s.bar === "full"
      ? "bg-[#4fe0a6]"
      : s.bar === "done"
        ? "bg-white/35"
        : "bg-[linear-gradient(90deg,#ff6cc1,#c4007a)]";
  return (
    <div className="relative overflow-hidden rounded-[26px] bg-white/[0.08] p-5 shadow-[inset_0_1px_0_rgb(255_255_255/0.18),0_24px_40px_-24px_rgb(0_0_0/0.7)] ring-1 ring-white/12 backdrop-blur-xl">
      {look === "accent" && <span className={cn("absolute inset-x-0 top-0 h-[3px]", accent)} />}
      <div className="relative">{children}</div>
    </div>
  );
}

function InCard({ children }: { children: ReactNode }) {
  return (
    <div className="relative overflow-hidden rounded-[28px] bg-[linear-gradient(130deg,#5a1858_0%,#8a2a82_50%,#c4007a_100%)] p-5 shadow-[0_24px_50px_-24px_rgb(196_0_122/0.7)]">
      <span className="pointer-events-none absolute -top-10 right-[-30px] h-[210px] w-[210px] rounded-full border border-white/15" />
      <span className="pointer-events-none absolute right-[-50px] bottom-[-70px] h-[150px] w-[150px] rounded-full border border-white/12" />
      <div className="relative">{children}</div>
    </div>
  );
}

// ── Figures: units the figure's own size, as in the reference ──────────────

const pad = (n: number) => String(n).padStart(2, "0");

function Figure({ big, size, dim }: { big: Big; size: number; dim?: boolean }) {
  const base = cn(
    "font-bold tracking-[-0.035em] tabular-nums",
    dim ? "text-white/75" : "text-white",
  );
  const style = { fontSize: size, lineHeight: 1 };
  if ("time" in big)
    return (
      <p className={base} style={style}>
        {big.time.replace(":", ".")}
      </p>
    );
  return (
    <p className={base} style={style}>
      {big.plus && "+"}
      {big.h}j<span className="inline-block w-[0.28em]" />
      {pad(big.m)}m
    </p>
  );
}

// ── Parts ──────────────────────────────────────────────────────────────────

function Bar({ p, tone }: { p: number; tone: S["bar"] }) {
  return (
    <div className="h-[7px] rounded-full bg-white/15">
      <div
        className={cn(
          "h-full rounded-full",
          tone === "full"
            ? "bg-[#4fe0a6]"
            : tone === "done"
              ? "bg-white/45"
              : "bg-[linear-gradient(90deg,#ff8fd0,#ffc53d)]",
        )}
        style={{ width: `${Math.min(1, p) * 100}%` }}
      />
    </div>
  );
}

function Button({ kind, bare }: { kind: S["button"]; bare?: boolean }) {
  if (!kind) return null;
  const Icon = kind === "in" ? LogIn : LogOut;
  return (
    <span
      className={cn(
        "flex h-[54px] w-full items-center justify-center gap-2 rounded-full text-[16px] font-bold",
        bare && kind === "in"
          ? "bg-[linear-gradient(180deg,#e8389f,#c4007a)] text-white shadow-[0_14px_30px_-12px_rgb(232_56_159/0.85)]"
          : "bg-white text-[#3a0f36]",
      )}
    >
      <Icon size={18} strokeWidth={2.3} />
      {kind === "in" ? "Clock in" : "Clock out"}
    </span>
  );
}

function Badge({ tone, children }: { tone: "late" | "lateIn"; children: ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-semibold",
        tone === "late" ? "bg-white/15 text-white" : "bg-white/12 text-[#ffd27a]",
      )}
    >
      <AlarmClock size={14} strokeWidth={2.4} />
      {children}
    </span>
  );
}

// ── The card ───────────────────────────────────────────────────────────────

function Card({ s, bare }: { s: S; bare?: boolean }) {
  return (
    <div>
      <div className="flex items-center justify-between">
        <p className="text-[15px] font-medium text-white/80">{s.label}</p>
        <span className="flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-[12.5px] font-semibold text-white/90 tabular-nums">
          <Clock3 size={12} strokeWidth={2.4} />
          {SHIFT}
        </span>
      </div>

      {s.full ? (
        <>
          <div className="mt-3">
            <Figure big={s.full} size={24} dim />
          </div>
          <div className="mt-3">
            <Bar p={1} tone="full" />
          </div>
          <div className="mt-3 flex items-center justify-between">
            <span className="flex items-center gap-2 text-[14px] font-semibold text-white">
              <span className="flex h-[18px] w-[18px] items-center justify-center rounded-full bg-[#4fe0a6] text-[#0b3b2a]">
                <Check size={12} strokeWidth={3.4} />
              </span>
              Jam kerja terpenuhi
            </span>
            <Figure big={s.big} size={40} />
          </div>
        </>
      ) : (
        <>
          <div className="mt-3">
            <Figure big={s.big} size={50} />
          </div>
          {(s.lateNow || s.lateIn) && (
            <div className="mt-3">
              <Badge tone={s.lateNow ? "late" : "lateIn"}>{s.lateNow ?? s.lateIn}</Badge>
            </div>
          )}
          {s.p !== undefined && (
            <div className="mt-4">
              <Bar p={s.p} tone={s.bar} />
            </div>
          )}
          {s.doneLine && <p className="mt-3 text-[14px] font-medium text-white/75">{s.doneLine}</p>}
        </>
      )}

      {s.button && (
        <div className="mt-5">
          <Button kind={s.button} bare={bare} />
        </div>
      )}
    </div>
  );
}
