/**
 * Design board, round 2 of the Kehadiran top: no big clock (Beranda has it)
 * and no punch times (the log below has them). The top shows what only this
 * tab should: today's schedule, the week, or where to scan.
 */
import { createFileRoute } from "@tanstack/react-router";
import type { ReactNode } from "react";
import {
  BatteryFull,
  LogIn,
  LogOut,
  MapPin,
  Signal,
  Wifi,
} from "lucide-react";
import { cn } from "@/lib/app/cn";

export const Route = createFileRoute("/board/kehadiran-2")({
  component: Board,
});

function Board() {
  return (
    <div className="min-h-dvh bg-[#ece6ea] pb-24 text-app-ink">
      <div className="mx-auto max-w-[1360px] px-10 pt-14">
        <img src="/brand/sbp-logo.png" alt="SBP" className="h-8" />
        <h1 className="mt-6 text-[40px] leading-[44px] font-bold tracking-[-0.03em]">
          Kehadiran, bagian atas (putaran 2)
        </h1>
        <p className="mt-3 max-w-[780px] text-[17px] leading-[26px] text-app-ink-2">
          Dari opsi B, tanpa jam besar (sudah ada di Beranda) dan tanpa jam absen (sudah ada di log
          di bawahnya). Bagian atas hanya menampilkan hal yang khas tab ini.
        </p>
        <div className="mt-10 flex gap-8">
          <Labeled
            title="B1. Jadwal hari ini"
            note="Tiga slot dari jadwal: masuk, istirahat, pulang. Status dan dua tombol di bawahnya."
          >
            <Phone>
              <TopB1 />
            </Phone>
          </Labeled>
          <Labeled
            title="B2. Shift dan minggu ini"
            note="Shift hari ini dan tujuh hari minggu ini: hari kerja, libur, cuti. Ketuk hari untuk melihat jadwalnya."
          >
            <Phone>
              <TopB2 />
            </Phone>
          </Labeled>
          <Labeled
            title="B3. Shift dan pos absen"
            note="Jam masuk dan pulang, lalu pos QR di lokasi Anda. Berguna bagi karyawan baru atau saat pindah lokasi."
          >
            <Phone>
              <TopB3 />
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

// ── Tops ────────────────────────────────────────────────────────────────────

function Buttons() {
  return (
    <div className="grid grid-cols-2 gap-2.5">
      <span className="flex h-11 items-center justify-center gap-2 rounded-full bg-white text-[15px] font-bold text-app-magenta">
        <LogIn size={17} /> Clock in
      </span>
      <span className="flex h-11 items-center justify-center gap-2 rounded-full border border-white/15 bg-white/8 text-[15px] font-semibold text-white">
        <LogOut size={17} /> Clock out
      </span>
    </div>
  );
}

function Head() {
  return (
    <div className="flex items-end justify-between pr-5">
      <Title />
      <span className="pb-0.5 text-[14px] font-semibold text-white/70">Selasa, 8 Des</span>
    </div>
  );
}

function Slot({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-[18px] border border-white/12 bg-white/[0.07] px-3 py-3 backdrop-blur-md">
      <p className="text-[12px] font-medium text-white/60">{label}</p>
      <p className="mt-0.5 text-[20px] leading-7 font-bold tracking-[-0.02em] text-white tabular-nums">
        {value}
      </p>
      {sub && <p className="text-[12px] text-white/50 tabular-nums">{sub}</p>}
    </div>
  );
}

/** Today's schedule as three slots. */
function TopB1() {
  return (
    <>
      <Dark className="pb-12">
        <Head />
        <div className="mt-5 flex items-center justify-between px-5">
          <p className="text-[14px] font-semibold text-white">Pabrik reguler</p>
          <Status />
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2 px-5">
          <Slot label="Masuk" value="07:30" />
          <Slot label="Istirahat" value="11:30" sub="sampai 12:30" />
          <Slot label="Pulang" value="15:30" />
        </div>
        <div className="mt-5 px-5">
          <Buttons />
        </div>
      </Dark>
      <div className="relative -mt-6 rounded-t-[28px] bg-app-canvas">
        <LogStub />
      </div>
    </>
  );
}

/** Today's shift and the week at a glance. */
function TopB2() {
  const week = [
    ["Sen", 7, "work"],
    ["Sel", 8, "today"],
    ["Rab", 9, "work"],
    ["Kam", 10, "work"],
    ["Jum", 11, "work"],
    ["Sab", 12, "half"],
    ["Min", 13, "off"],
  ] as const;
  return (
    <>
      <Dark className="pb-12">
        <Head />
        <div className="mt-5 flex items-end justify-between px-5">
          <div>
            <p className="text-[13px] font-medium text-white/60">Pabrik reguler</p>
            <p className="text-[24px] leading-8 font-bold tracking-[-0.02em] text-white tabular-nums">
              07:30 – 15:30
            </p>
          </div>
          <span className="pb-1">
            <Status />
          </span>
        </div>
        <div className="mt-4 grid grid-cols-7 gap-1.5 px-5">
          {week.map(([d, n, k]) => (
            <span
              key={d}
              className={cn(
                "flex flex-col items-center rounded-[14px] py-2",
                k === "today" ? "bg-white text-app-plum" : "bg-white/[0.07] text-white",
              )}
            >
              <span
                className={cn(
                  "text-[11px] font-semibold",
                  k === "today" ? "text-app-plum/70" : "text-white/55",
                )}
              >
                {d}
              </span>
              <span
                className={cn("text-[16px] font-bold tabular-nums", k === "off" && "text-white/40")}
              >
                {n}
              </span>
              <span
                className={cn(
                  "mt-0.5 h-1 w-1 rounded-full",
                  k === "off"
                    ? "bg-transparent"
                    : k === "today"
                      ? "bg-app-magenta"
                      : k === "half"
                        ? "bg-app-amber"
                        : "bg-white/60",
                )}
              />
            </span>
          ))}
        </div>
        <div className="mt-5 px-5">
          <Buttons />
        </div>
      </Dark>
      <div className="relative -mt-6 rounded-t-[28px] bg-app-canvas">
        <LogStub />
      </div>
    </>
  );
}

/** The shift and where to scan at this site. */
function TopB3() {
  const posts = ["Main gate", "Line A", "Assembly hall", "Kantin"];
  return (
    <>
      <Dark className="pb-12">
        <Head />
        <div className="mt-5 flex items-center justify-between px-5">
          <p className="text-[14px] font-semibold text-white">Pabrik reguler</p>
          <Status />
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2 px-5">
          <Slot label="Masuk" value="07:30" />
          <Slot label="Pulang" value="15:30" />
        </div>
        <div className="mt-4 px-5">
          <p className="flex items-center gap-1.5 text-[13px] font-medium text-white/60">
            <MapPin size={14} className="text-app-amber" /> Pos absen di Factory Cikupa
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {posts.map((p) => (
              <span
                key={p}
                className="rounded-full border border-white/12 bg-white/[0.07] px-3 py-1.5 text-[13px] font-semibold text-white/85"
              >
                {p}
              </span>
            ))}
          </div>
        </div>
        <div className="mt-5 px-5">
          <Buttons />
        </div>
      </Dark>
      <div className="relative -mt-6 rounded-t-[28px] bg-app-canvas">
        <LogStub />
      </div>
    </>
  );
}
