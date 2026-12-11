/**
 * Design board: the top of Beranda (attendance), after the new quick tools
 * and Ringkasan shipped. Three options, each before and after clock-in, for
 * Dewi Nugroho (emp-161, Gudang Dadap, shift 07:30–15:30):
 * 1. Same structure, refreshed UI.
 * 2. Free: a shift timeline with a progress ring.
 * 3. Free: a digital employee card with slide-to-clock.
 */
import { createFileRoute } from "@tanstack/react-router";
import type { ReactNode } from "react";
import {
  Check,
  ChevronRight,
  ChevronsRight,
  Coffee,
  LogIn,
  LogOut,
  MapPin,
  Timer,
} from "lucide-react";
import { cn } from "@/lib/app/cn";
import { employeeById } from "@/mocks/data/employees";
import { facePhoto } from "@/mocks/time/photos";
import { IllustratedTile, type IllustratedKey } from "@/components/mobile/illustrated-icons";

export const Route = createFileRoute("/board/absen")({
  component: Board,
});

const me = employeeById("emp-161")!;
const photo = facePhoto(me.id, me.gender);

type State = "before" | "after";
const NOW: Record<State, string> = { before: "07:22", after: "13:05" };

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
          Bagian atas Beranda: clock in dan clock out
        </h1>
        <p className="mt-3 max-w-[820px] text-[17px] leading-[26px] text-app-ink-2">
          Tiga opsi, masing-masing dalam dua keadaan: sebelum clock in (07:22) dan setelah clock in
          (13:05, masuk 07:24). Data Dewi Nugroho, Gudang Dadap, jadwal 07:30 – 15:30. Menu cepat di
          bawahnya tetap.
        </p>

        <Row
          n="1"
          title="Struktur sama, tampilan baru"
          note="Urutan tetap: sapaan, tanggal, jam, jadwal dan status, dua tombol. Yang baru: jam besar tanpa kotak dengan titik dua berdenyut, tanggal dan lokasi jadi chip kaca, jadwal dan status dalam satu pil, tombol utama magenta yang menyala dan selalu tombol aksi berikutnya (sebelum masuk: Clock in, setelah masuk: Clock out)."
        >
          <Phone>
            <One state="before" />
          </Phone>
          <Phone>
            <One state="after" />
          </Phone>
        </Row>

        <Row
          n="2"
          title="Linimasa shift"
          note="Jam rata kiri, besar, dengan cincin progres shift di kanan (sebelum masuk: hitung mundur ke jam masuk; setelah masuk: lama bekerja). Di bawahnya linimasa 07:30 – 15:30 dengan istirahat, jam masuk dan posisi sekarang. Tombol utama lebar, tombol kedua ringkas."
        >
          <Phone>
            <Two state="before" />
          </Phone>
          <Phone>
            <Two state="after" />
          </Phone>
        </Row>

        <Row
          n="3"
          title="Kartu karyawan digital"
          note="Kehadiran jadi kartu kaca seperti kartu identitas: foto, nama, lokasi, jam dan status. Absen dengan menggeser, jadi tidak ada salah ketuk, dan hanya aksi berikutnya yang muncul. Beda dari Talenta yang memakai dua tombol."
        >
          <Phone>
            <Three state="before" />
          </Phone>
          <Phone>
            <Three state="after" />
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

/** The dark top of a phone, then the start of the white sheet. */
function Phone({ children }: { children: ReactNode }) {
  return (
    <div className="relative w-[390px] overflow-hidden rounded-[40px] bg-[#1b0819] shadow-[0_40px_80px_-40px_rgba(42,13,39,0.55)] ring-1 ring-black/5">
      <Backdrop />
      <StatusBar />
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

function Backdrop() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className="absolute -top-44 -right-28 h-[440px] w-[440px] rounded-full bg-[radial-gradient(circle,rgb(176_40_160/0.6)_0%,transparent_66%)]" />
      <div className="absolute top-[300px] -left-36 h-[360px] w-[360px] rounded-full bg-[radial-gradient(circle,rgb(196_0_122/0.28)_0%,transparent_66%)]" />
      <img
        src="/brand/sbp-mark.png"
        alt=""
        className="absolute top-6 -right-[78px] w-[230px] rotate-[-8deg] opacity-[0.07] mix-blend-screen"
      />
    </div>
  );
}

function StatusBar() {
  return (
    <div className="relative flex h-11 items-center justify-between px-8 text-[15px] font-semibold text-white">
      <span>9:41</span>
      <span className="h-3 w-6 rounded-[4px] border border-white/70" />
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

// ── 1. Same structure, refreshed ────────────────────────────────────────────

function One({ state }: { state: State }) {
  const after = state === "after";
  const [h, m] = NOW[state].split(":");
  return (
    <div className="relative">
      <Greeting
        right={
          <span
            className={cn(
              "flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[12px] font-semibold text-white/80",
              GLASS,
            )}
          >
            <MapPin size={13} /> Gudang Dadap
          </span>
        }
      />
      <div className="relative mt-7 flex flex-col items-center px-5">
        <span
          className={cn("rounded-full px-3 py-1 text-[13px] font-semibold text-white/75", GLASS)}
        >
          Kamis, 10 Desember
        </span>
        <p className="mt-3 flex items-center text-[80px] leading-[80px] font-bold tracking-[-0.05em] text-white tabular-nums">
          <span className="bg-gradient-to-b from-white to-white/70 bg-clip-text text-transparent">
            {h}
          </span>
          <span className="mx-1 -mt-2 text-[#ff6cc1]">:</span>
          <span className="bg-gradient-to-b from-white to-white/70 bg-clip-text text-transparent">
            {m}
          </span>
        </p>
        <div
          className={cn(
            "mt-4 flex items-center gap-2.5 rounded-full py-1.5 pr-3.5 pl-2 text-[13px] font-semibold",
            GLASS,
          )}
        >
          {after ? (
            <span className="flex items-center gap-1.5 rounded-full bg-[#2fb27f]/20 px-2 py-0.5 text-[#7fe0b6]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#4fd69c] shadow-[0_0_8px_#4fd69c]" />
              Masuk 07:24
            </span>
          ) : (
            <span className="flex items-center gap-1.5 rounded-full bg-[#ffc53d]/15 px-2 py-0.5 text-[#ffd76a]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#ffc53d] shadow-[0_0_8px_#ffc53d]" />
              Belum clock in
            </span>
          )}
          <span className="text-white/60 tabular-nums">Jadwal 07:30 – 15:30</span>
        </div>
      </div>
      <div className="relative mt-7 grid grid-cols-2 gap-3 px-5">
        {after ? (
          <>
            <span
              className={cn(
                "flex h-[54px] items-center justify-center gap-2 rounded-full text-[16px] font-semibold text-white/65",
                GLASS,
              )}
            >
              <Check size={18} className="text-[#4fd69c]" /> Clock in 07:24
            </span>
            <span
              className={cn(
                "flex h-[54px] items-center justify-center gap-2 rounded-full text-[16px] font-bold",
                PRIMARY,
              )}
            >
              <LogOut size={18} /> Clock out
            </span>
          </>
        ) : (
          <>
            <span
              className={cn(
                "flex h-[54px] items-center justify-center gap-2 rounded-full text-[16px] font-bold",
                PRIMARY,
              )}
            >
              <LogIn size={18} /> Clock in
            </span>
            <span
              className={cn(
                "flex h-[54px] items-center justify-center gap-2 rounded-full text-[16px] font-semibold text-white",
                GLASS,
              )}
            >
              <LogOut size={18} /> Clock out
            </span>
          </>
        )}
      </div>
    </div>
  );
}

// ── 2. Shift timeline ───────────────────────────────────────────────────────

/** Minutes from the shift start (07:30) to a time, as a share of 8 hours. */
function pos(hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number);
  const mins = h! * 60 + m! - (7 * 60 + 30);
  return Math.max(0, Math.min(1, mins / 480));
}

function Two({ state }: { state: State }) {
  const after = state === "after";
  const progress = after ? pos(NOW.after) : 0.92;
  const r = 34;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative">
      <Greeting />
      <div className="relative mt-7 flex items-end justify-between px-6">
        <div>
          <p className="text-[14px] font-semibold text-white/60">Kamis, 10 Desember</p>
          <p className="mt-1 text-[68px] leading-[64px] font-bold tracking-[-0.05em] text-white tabular-nums">
            {NOW[state]}
          </p>
          <p
            className={cn(
              "mt-3 flex items-center gap-1.5 text-[14px] font-semibold",
              after ? "text-[#7fe0b6]" : "text-[#ffd76a]",
            )}
          >
            <span
              className={cn(
                "h-2 w-2 rounded-full",
                after
                  ? "bg-[#4fd69c] shadow-[0_0_8px_#4fd69c]"
                  : "bg-[#ffc53d] shadow-[0_0_8px_#ffc53d]",
              )}
            />
            {after ? "Bekerja sejak 07:24" : "Belum clock in"}
          </p>
        </div>
        <div className="relative mb-1 h-[92px] w-[92px]">
          <svg viewBox="0 0 80 80" className="h-full w-full -rotate-90">
            <circle
              cx="40"
              cy="40"
              r={r}
              fill="none"
              stroke="rgb(255 255 255 / 0.1)"
              strokeWidth="7"
            />
            <circle
              cx="40"
              cy="40"
              r={r}
              fill="none"
              stroke={after ? "url(#ringA)" : "#ffc53d"}
              strokeWidth="7"
              strokeLinecap="round"
              strokeDasharray={`${progress * c} ${c}`}
            />
            <defs>
              <linearGradient id="ringA" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#ff6cc1" />
                <stop offset="1" stopColor="#ffc53d" />
              </linearGradient>
            </defs>
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-white">
            <span className="text-[17px] leading-5 font-bold tabular-nums">
              {after ? "5j 41m" : "8 mnt"}
            </span>
            <span className="text-[11px] font-medium text-white/55">
              {after ? "bekerja" : "lagi masuk"}
            </span>
          </div>
        </div>
      </div>

      {/* Shift timeline. */}
      <div className={cn("relative mx-5 mt-6 rounded-[22px] px-4 pt-4 pb-3.5", GLASS)}>
        <div className="relative h-2 rounded-full bg-white/10">
          <div
            className="absolute inset-y-0 left-0 rounded-full bg-[linear-gradient(90deg,#ff6cc1,#ffc53d)]"
            style={{ width: `${(after ? pos(NOW.after) : 0) * 100}%` }}
          />
          {/* Break 12:00–13:00. */}
          <div
            className="absolute inset-y-0 rounded-full bg-white/25"
            style={{
              left: `${pos("12:00") * 100}%`,
              width: `${(pos("13:00") - pos("12:00")) * 100}%`,
            }}
          />
          <span
            className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white bg-app-magenta shadow-[0_0_12px_rgb(255_108_193/0.9)]"
            style={{ left: `${(after ? pos(NOW.after) : 0) * 100}%` }}
          />
        </div>
        <div className="mt-2.5 flex items-center justify-between text-[12px] font-semibold text-white/60 tabular-nums">
          <span className="flex items-center gap-1">
            {after && <Check size={12} className="text-[#4fd69c]" />}
            {after ? "Masuk 07:24" : "07:30"}
          </span>
          <span className="flex items-center gap-1">
            <Coffee size={12} /> 12:00 – 13:00
          </span>
          <span>15:30</span>
        </div>
      </div>

      <div className="relative mt-5 flex gap-3 px-5">
        <span
          className={cn(
            "flex h-[54px] flex-1 items-center justify-center gap-2 rounded-full text-[16px] font-bold",
            PRIMARY,
          )}
        >
          {after ? <LogOut size={18} /> : <LogIn size={18} />}
          {after ? "Clock out" : "Clock in"}
        </span>
        <span
          className={cn(
            "flex h-[54px] items-center justify-center gap-2 rounded-full px-5 text-[15px] font-semibold text-white/80",
            GLASS,
          )}
        >
          {after ? (
            <>
              <Timer size={17} /> Lembur
            </>
          ) : (
            <>
              <LogOut size={17} /> Clock out
            </>
          )}
        </span>
      </div>
    </div>
  );
}

// ── 3. Digital employee card ────────────────────────────────────────────────

function Three({ state }: { state: State }) {
  const after = state === "after";
  return (
    <div className="relative">
      <div className="relative flex items-center justify-between px-5 pt-2">
        <div className="leading-tight">
          <p className="text-[13px] font-medium text-white/55">Selamat pagi,</p>
          <p className="text-[20px] font-bold tracking-[-0.02em] text-white">Dewi</p>
        </div>
      </div>

      <div
        className="relative mx-4 mt-5 overflow-hidden rounded-[28px] p-5 text-white ring-1 ring-white/15"
        style={{
          background: [
            "radial-gradient(100% 90% at 100% 0%, rgb(236 74 166 / 0.45) 0%, transparent 60%)",
            "radial-gradient(80% 80% at 0% 100%, rgb(255 181 71 / 0.18) 0%, transparent 60%)",
            "linear-gradient(160deg, rgb(255 255 255 / 0.12), rgb(255 255 255 / 0.03))",
          ].join(","),
          boxShadow: "inset 0 1px 0 rgb(255 255 255 / 0.25), 0 30px 50px -30px rgb(0 0 0 / 0.8)",
        }}
      >
        <img
          src="/brand/sbp-mark.png"
          alt=""
          className="pointer-events-none absolute -right-8 -bottom-10 w-[150px] rotate-[-8deg] opacity-[0.1] mix-blend-screen"
        />
        <div className="relative flex items-center gap-3">
          <img
            src={photo}
            alt=""
            className="h-12 w-12 rounded-[16px] object-cover ring-2 ring-white/25"
          />
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate text-[16px] font-bold">{me.fullName}</p>
            <p className="mt-0.5 flex items-center gap-1 text-[13px] font-medium text-white/65">
              <MapPin size={12} /> Gudang Dadap · BHJ-0045
            </p>
          </div>
        </div>

        <div className="relative mt-6 flex items-end justify-between">
          <div>
            <p className="text-[13px] font-semibold text-white/60">Kamis, 10 Des</p>
            <p className="text-[56px] leading-[56px] font-bold tracking-[-0.05em] tabular-nums">
              {NOW[state]}
            </p>
          </div>
          <div className="pb-1 text-right">
            <p className="text-[12px] font-semibold text-white/55">Jadwal</p>
            <p className="text-[15px] font-bold tabular-nums">07:30 – 15:30</p>
            <p
              className={cn(
                "mt-1 inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[12px] font-bold",
                after ? "bg-[#2fb27f]/25 text-[#8fe8c1]" : "bg-[#ffc53d]/20 text-[#ffd76a]",
              )}
            >
              <span
                className={cn("h-1.5 w-1.5 rounded-full", after ? "bg-[#4fd69c]" : "bg-[#ffc53d]")}
              />
              {after ? "Masuk 07:24" : "Belum clock in"}
            </p>
          </div>
        </div>

        {/* Slide to clock in / out. */}
        <div className="relative mt-5 flex h-[58px] items-center rounded-full bg-black/25 p-1.5 ring-1 ring-white/10">
          <span
            className={cn(
              "flex h-[46px] w-[46px] items-center justify-center rounded-full",
              PRIMARY,
            )}
          >
            {after ? <LogOut size={19} /> : <LogIn size={19} />}
          </span>
          <span className="flex-1 text-center text-[15px] font-semibold text-white/85">
            {after ? "Geser untuk clock out" : "Geser untuk clock in"}
          </span>
          <span className="flex w-[46px] justify-center text-white/35">
            <ChevronsRight size={22} />
          </span>
        </div>
      </div>

      <p className="relative mt-3 flex items-center justify-center gap-1 text-[13px] font-semibold text-white/55">
        {after ? "Lama bekerja 5j 41m" : "Riwayat kehadiran"}
        <ChevronRight size={14} />
      </p>
    </div>
  );
}
