/**
 * Design board: the Chat tab (replacing Kehadiran in the bottom bar), where
 * employees ask Sabrina about leave, pay, schedules and the rules, in free text
 * or from templates.
 *
 * Sabrina is the SBP butterfly drawn as four brush strokes (see `sabi-glyph`).
 * Every answer is a chat bubble: the person's in magenta, Sabrina's in one of
 * the tones explored here. Sabrina answers and points the way; it does not do the work. When a
 * question leads to something to do (request leave, overtime), the bubble
 * carries a button that opens that menu.
 */
import { createFileRoute } from "@tanstack/react-router";
import {
  createContext,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { ArrowUp, ChevronRight, Plus } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { ChatIcon, HomeIcon, InboxIcon } from "@/components/mobile/tab-bar";
import {
  IllustratedIcon,
  IllustratedTile,
  type IllustratedKey,
} from "@/components/mobile/illustrated-icons";
import { SabiGlyph, SabiTile } from "@/components/mobile/chat/sabi-glyph";
import {
  SABI_TONE,
  SABI_TONES,
  SabiBubble,
  SabiGenerating,
  sabiAction,
  type SabiTone,
} from "@/components/mobile/chat/sabi-chat";

/** The colour of Sabrina's bubbles in the phones below. */
const Tone = createContext<SabiTone>(SABI_TONE);

export const Route = createFileRoute("/board/chat")({
  component: Board,
});

// ── Board ─────────────────────────────────────────────────────────────────

const SCREENS = [
  ["1", "Sambutan", "Sabrina menyapa. Pilih pertanyaan atau ketik sendiri."],
  ["2", "Jawaban dari data Anda", "Sisa cuti dari saldo sendiri, dengan tombol ke menu Cuti."],
  [
    "3",
    "Sabrina sedang mencari",
    "Sabrina menyebut apa yang sedang dicek, lalu jawabannya ditulis.",
  ],
  [
    "4",
    "Mengarahkan ke menu",
    "Sabrina tidak mengerjakan pengajuan. Ia memberi tombol ke menunya.",
  ],
] as const;

const TONE_NOTES: Record<SabiTone, string> = {
  white: "Bersih dan tenang. Magenta jadi satu-satunya warna kuat.",
  blush: "Lembut dan masih SBP, tapi sekeluarga dengan bubble Anda.",
  plum: "Tegas, senada dengan ikon Sabrina. Dua bubble gelap terasa berat.",
  peach: "Hangat, mengambil warna kupu-kupu Sabrina, tanpa gradasi tajam.",
};

function Board() {
  return (
    <div className="min-h-dvh bg-[#e9e3e7] pb-24 text-app-ink">
      <div className="mx-auto max-w-[1560px] px-10 pt-14">
        <img src="/brand/sbp-logo.png" alt="SBP" className="h-8" />
        <h1 className="mt-6 text-[40px] leading-[44px] font-bold tracking-[-0.03em]">
          Chat: tanya Sabrina
        </h1>
        <p className="mt-3 max-w-[900px] text-[17px] leading-[26px] text-app-ink-2">
          Tab Kehadiran di nav bawah diganti Chat. Karyawan bertanya soal cuti, gaji, jadwal atau
          aturan kantor, ketik bebas atau pilih pertanyaan. Absen tetap dari kartu di Beranda.
        </p>

        <SabiStage />

        <section className="mt-12 border-t border-black/5 pt-10">
          <p className="text-[15px] font-bold text-app-magenta">Warna</p>
          <p className="mt-1 text-[28px] leading-8 font-bold tracking-[-0.02em]">
            Warna jawaban Sabrina
          </p>
          <p className="mt-3 max-w-[900px] text-[15px] leading-[23px] text-app-ink-2">
            Tombol di bawah jawaban ikut warna bubble-nya. Sekarang app memakai{" "}
            {SABI_TONES[SABI_TONE].name}.
          </p>
          <div className="mt-8 grid grid-cols-4 gap-6">
            {(Object.keys(SABI_TONES) as SabiTone[]).map((k) => (
              <div key={k}>
                <p className="text-[17px] font-bold">{SABI_TONES[k].name}</p>
                <p className="mt-1 text-[14px] leading-[21px] text-app-ink-2">{TONE_NOTES[k]}</p>
              </div>
            ))}
          </div>
          <div className="mt-5 grid grid-cols-4 gap-6">
            {(Object.keys(SABI_TONES) as SabiTone[]).map((k) => (
              <Tone.Provider key={k} value={k}>
                <Phone>
                  <ToneSample />
                </Phone>
              </Tone.Provider>
            ))}
          </div>
        </section>

        <section className="mt-12 border-t border-black/5 pt-10">
          <p className="text-[15px] font-bold text-app-magenta">Layar</p>
          <p className="mt-1 text-[28px] leading-8 font-bold tracking-[-0.02em]">
            Semua jawaban berupa gelembung chat
          </p>
          <p className="mt-3 max-w-[900px] text-[15px] leading-[23px] text-app-ink-2">
            Chat baru mulai dari atas. Pertanyaan Anda di gelembung magenta, jawaban Sabrina di
            bawahnya. Kalau ada yang bisa dilakukan, ada tombol ke menunya.
          </p>
          <div className="mt-8 grid grid-cols-4 gap-6">
            {SCREENS.map(([n, t, d]) => (
              <div key={n}>
                <p className="text-[17px] font-bold">
                  {n}. {t}
                </p>
                <p className="mt-1 text-[14px] leading-[21px] text-app-ink-2">{d}</p>
              </div>
            ))}
          </div>
          <div className="mt-5 grid grid-cols-4 gap-6">
            <Phone>
              <Welcome />
            </Phone>
            <Phone>
              <AnswerData />
            </Phone>
            <Phone>
              <Searching />
            </Phone>
            <Phone>
              <PointTheWay />
            </Phone>
          </div>
        </section>
      </div>
    </div>
  );
}

/** Sabrina, as chosen: the tile, in colour, in the header and in the tab bar. */
function SabiStage() {
  return (
    <section className="mt-12 border-t border-black/5 pt-10">
      <p className="text-[15px] font-bold text-app-magenta">Sabrina</p>
      <p className="mt-1 text-[28px] leading-8 font-bold tracking-[-0.02em]">Kupu pusaran</p>
      <div className="mt-8 flex gap-6">
        <div className="flex h-[260px] w-[260px] items-center justify-center rounded-[28px] bg-[#12040f]">
          <SabiTile size={150} />
        </div>
        <div className="flex h-[260px] w-[260px] items-center justify-center rounded-[28px] bg-white shadow-app-card">
          <SabiGlyph size={170} />
        </div>
        <div className="flex h-[260px] flex-1 items-center justify-around rounded-[28px] bg-white px-8 shadow-app-card">
          <Usage label="Icon app">
            <SabiTile size={64} />
          </Usage>
          <Usage label="Sambutan">
            <SabiGlyph size={100} />
          </Usage>
          <Usage label="Header chat">
            <span className="flex items-center gap-2">
              <SabiGlyph size={34} />
              <span className="text-[18px] font-bold">Sabrina</span>
            </span>
          </Usage>
          <Usage label="Tab">
            <span className="flex gap-4">
              <span className="text-app-ink-3">
                <SabiGlyph size={24} paint="mono" />
              </span>
              <span className="text-app-magenta">
                <SabiGlyph size={24} paint="mono" accent />
              </span>
            </span>
          </Usage>
        </div>
      </div>
    </section>
  );
}

function Usage({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4">
      <div className="flex h-[110px] items-center">{children}</div>
      <span className="text-[13px] font-medium text-app-ink-2">{label}</span>
    </div>
  );
}

/** A phone screen at 390×844, scaled to the cell. */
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

// ── The chat screen ───────────────────────────────────────────────────────

/** The warm light behind Sabrina: amber into pink, very soft. */
function Glow({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "pointer-events-none absolute left-1/2 h-[300px] w-[340px] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgb(255_197_61/0.32),rgb(240_112_150/0.18)_55%,transparent)] blur-2xl",
        className,
      )}
    />
  );
}

function Screen({ children, glow = "top" }: { children: ReactNode; glow?: "center" | "top" }) {
  return (
    <div className="relative flex h-full flex-col overflow-hidden bg-app-canvas text-app-ink">
      <Glow className={glow === "center" ? "top-[90px]" : "top-[-150px] opacity-70"} />
      <StatusBar />
      {children}
      <TabBar />
    </div>
  );
}

function StatusBar() {
  return (
    <div className="relative flex h-[54px] shrink-0 items-end justify-between px-8 pb-2 text-[16px] font-semibold">
      <span className="tabular-nums">08:15</span>
      <span className="flex items-center gap-1.5">
        <span className="h-2.5 w-4 rounded-[3px] bg-app-ink/85" />
        <span className="h-3 w-6 rounded-[4px] border border-app-ink/50 p-[1.5px]">
          <span className="block h-full w-3/4 rounded-[2px] bg-app-ink" />
        </span>
      </span>
    </div>
  );
}

/** Header once a conversation is going: Sabrina and its name. */
function Header() {
  return (
    <div className="relative flex h-14 shrink-0 items-center gap-2.5 px-5">
      <SabiGlyph size={34} />
      <p className="text-[18px] font-bold tracking-[-0.01em]">Sabrina</p>
    </div>
  );
}

/**
 * Free text at the bottom, with room below it so it clears the raised
 * Ajukan button in the tab bar. Once a conversation is going, the starter
 * questions stay as chips above the field.
 */
function Composer({ chips }: { chips?: boolean }) {
  return (
    <div className="relative shrink-0 pt-2 pb-10">
      {chips && (
        <div className="mb-2.5 flex gap-2 overflow-hidden px-4">
          {STARTERS.map(([art, text]) => (
            <span
              key={text}
              className="flex h-10 shrink-0 items-center gap-2 rounded-full bg-white pr-3.5 pl-2.5 text-[14px] font-semibold whitespace-nowrap text-app-ink shadow-app-card"
            >
              <IllustratedIcon name={art} size={22} />
              {text}
            </span>
          ))}
        </div>
      )}
      <div className="mx-4 flex h-14 items-center gap-2 rounded-full bg-white pr-2 pl-5 shadow-app-raised ring-1 ring-app-line">
        <span className="flex-1 truncate text-[16px] text-app-ink-3">Tanya Sabrina…</span>
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-app-sunken text-app-ink-3">
          <ArrowUp size={20} strokeWidth={2.6} />
        </span>
      </div>
    </div>
  );
}

/** The app's bottom bar, as in the app, with Chat in place of Kehadiran. */
function TabBar() {
  const tab = "flex min-w-0 flex-1 flex-col items-center gap-1 pt-2";
  const label = "text-[12px] leading-4 tracking-[-0.005em] whitespace-nowrap";
  const icon = "flex h-8 w-[52px] items-center justify-center rounded-full";
  return (
    <div className="relative shrink-0 border-t border-app-line/70 bg-app-surface/92 pb-[30px] backdrop-blur-xl">
      <div className="flex h-[62px] items-start px-1">
        <span className={tab}>
          <span className={cn(icon, "text-app-ink-3")}>
            <HomeIcon active={false} />
          </span>
          <span className={cn(label, "font-medium text-app-ink-3")}>Beranda</span>
        </span>
        <span className={tab}>
          <span className={cn(icon, "bg-app-magenta-tint text-app-magenta")}>
            <ChatIcon active />
          </span>
          <span className={cn(label, "font-bold text-app-ink")}>Chat</span>
        </span>
        <span className={tab}>
          <span className="relative h-8 w-[52px]">
            <span className="absolute top-[-34px] left-1/2 h-[62px] w-[84px] -translate-x-1/2 rounded-full bg-app-surface" />
            <span className="absolute top-[-34px] left-1/2 h-[62px] w-[84px] -translate-x-1/2 rounded-full border border-app-line [clip-path:inset(0_0_calc(100%-25px)_0)]" />
            <span className="absolute top-[-28px] left-1/2 flex h-[50px] w-[72px] -translate-x-1/2 items-center justify-center rounded-full bg-app-magenta text-white">
              <Plus size={26} strokeWidth={2.5} />
            </span>
          </span>
          <span className={cn(label, "font-medium text-app-ink-3")}>Ajukan</span>
        </span>
        <span className={tab}>
          <span className={cn(icon, "text-app-ink-3")}>
            <InboxIcon active={false} />
          </span>
          <span className={cn(label, "font-medium text-app-ink-3")}>Notifikasi</span>
        </span>
        <span className={tab}>
          <span className={icon}>
            <span className="h-7 w-7 rounded-full bg-[#e9c9d9] ring-1 ring-app-line" />
          </span>
          <span className={cn(label, "font-medium text-app-ink-3")}>Akun</span>
        </span>
      </div>
      <span className="absolute bottom-2 left-1/2 h-[5px] w-[134px] -translate-x-1/2 rounded-full bg-app-ink/80" />
    </div>
  );
}

// ── Messages ──────────────────────────────────────────────────────────────

/** The person's message: magenta. */
function Mine({ children }: { children: ReactNode }) {
  return (
    <div className="flex justify-end pl-14">
      <p className="rounded-[22px] rounded-br-[8px] bg-app-magenta px-4 py-2.5 text-[16px] leading-[23px] text-white">
        {children}
      </p>
    </div>
  );
}

/** Sabrina's answer, in the board's tone, with a button to the menu when there is one. */
function Sabrina({ children, action }: { children: ReactNode; action?: string }) {
  const tone = useContext(Tone);
  return (
    <div className="flex flex-col items-start gap-2 pr-10">
      <SabiBubble tone={tone}>{children}</SabiBubble>
      {action && (
        <span className={sabiAction(tone)}>
          {action}
          <ChevronRight size={17} strokeWidth={2.4} />
        </span>
      )}
    </div>
  );
}

function Thread({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex min-h-0 flex-1 flex-col gap-5 px-5 pt-3 pb-3">{children}</div>
  );
}

// ── 1. Welcome ────────────────────────────────────────────────────────────

const STARTERS: [IllustratedKey, string][] = [
  ["leave", "Sisa cuti saya berapa?"],
  ["payday", "Kapan gajian bulan ini?"],
  ["overtime", "Cara mengajukan lembur"],
  ["schedule", "Jadwal kerja minggu depan"],
];

function Welcome() {
  return (
    <Screen glow="center">
      <div className="relative flex min-h-0 flex-1 flex-col px-5">
        <div className="flex flex-col items-center px-6 pt-12 text-center">
          <SabiGlyph size={100} />
          <p className="mt-5 text-[28px] leading-[34px] font-[750] tracking-[-0.03em] text-balance">
            Mau tanya apa ke Sabrina?
          </p>
          <p className="mt-2 text-[16px] leading-6 text-balance text-app-ink-2">
            Sabrina menjawab dari data kerja Anda dan peraturan perusahaan.
          </p>
        </div>
        <div className="mt-auto mb-1 overflow-hidden rounded-[24px] bg-white shadow-app-card">
          {STARTERS.map(([art, text], i) => (
            <div key={text} className="relative flex h-[62px] items-center gap-3.5 px-4">
              {i > 0 && <span className="absolute inset-x-4 top-0 h-px bg-app-line/80" />}
              <IllustratedTile name={art} size={40} />
              <span className="flex-1 text-[16px] font-medium">{text}</span>
              <ChevronRight size={18} className="text-app-ink-3" />
            </div>
          ))}
        </div>
      </div>
      <Composer />
    </Screen>
  );
}

// ── 2. Answer from the person's own data ──────────────────────────────────

function AnswerData() {
  return (
    <Screen>
      <Header />
      <Thread>
        <Mine>Sisa cuti saya berapa?</Mine>
        <Sabrina action="Ajukan cuti">
          Cuti tahunan Anda tinggal <b className="font-bold">8 hari</b>.
        </Sabrina>
      </Thread>
      <Composer chips />
    </Screen>
  );
}

// ── 3. Sabrina looking for the answer ────────────────────────────────────────

function Searching() {
  return (
    <Screen>
      <Header />
      <Thread>
        <Mine>Kalau telat 10 menit gimana?</Mine>
        <Sabrina>
          Menurut Peraturan Perusahaan, ada toleransi 5 menit. Lebih dari itu dihitung terlambat,
          dan insentif kehadiran bulan itu dipotong 25%.
        </Sabrina>
        <Mine>Berarti hari ini saya pulang jam berapa?</Mine>
        <SabiGenerating label="Mengecek jadwal Anda…" />
      </Thread>
      <Composer chips />
    </Screen>
  );
}

// ── Tone samples ──────────────────────────────────────────────────────────

/** One conversation, to compare Sabrina's tones side by side. */
function ToneSample() {
  return (
    <Screen>
      <Header />
      <Thread>
        <Mine>Sisa cuti saya berapa?</Mine>
        <Sabrina action="Ajukan cuti">
          Cuti tahunan Anda tinggal <b className="font-bold">8 hari</b>.
        </Sabrina>
        <Mine>Kalau telat 10 menit gimana?</Mine>
        <Sabrina>
          Menurut Peraturan Perusahaan, ada toleransi 5 menit. Lebih dari itu dihitung terlambat.
        </Sabrina>
        <Mine>Kapan gajian bulan ini?</Mine>
        <SabiGenerating label="Mengecek jadwal gajian…" />
      </Thread>
      <Composer chips />
    </Screen>
  );
}

// ── 4. Pointing the way to the menu ───────────────────────────────────────

function PointTheWay() {
  return (
    <Screen>
      <Header />
      <Thread>
        <Mine>Saya mau cuti tanggal 22 sampai 23 Desember, pulang kampung</Mine>
        <Sabrina action="Ajukan cuti">
          Bisa. Sisa cuti Anda masih 8 hari, cukup untuk 22–23 Desember.
        </Sabrina>
      </Thread>
      <Composer chips />
    </Screen>
  );
}
