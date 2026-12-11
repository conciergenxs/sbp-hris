/**
 * Design board, round 3 for Beranda's quick tools and "Ringkasan", after the
 * user pointed at OVO: round tinted circles like round 1's option C, but
 * with full-colour layered icons instead of line icons, an OVO-style badge,
 * and a summary that matches. Same content as the app for Wulan (emp-007).
 */
import { createFileRoute } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { ChevronRight, LogIn, LogOut } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { employeeById } from "@/mocks/data/employees";
import { facePhoto } from "@/mocks/time/photos";
import { IllustratedTile, type IllustratedKey } from "@/components/mobile/illustrated-icons";

export const Route = createFileRoute("/board/ringkasan-3")({
  component: Board,
});

const QUICK: { key: IllustratedKey; label: string; badge?: string }[] = [
  { key: "leave", label: "Cuti" },
  { key: "overtime", label: "Lembur" },
  { key: "reimburse", label: "Reimburse" },
  { key: "payslip", label: "Slip gaji" },
  { key: "cashAdvance", label: "Kasbon" },
  { key: "schedule", label: "Jadwal" },
  { key: "correction", label: "Koreksi" },
  { key: "all", label: "Semua" },
];

const me = employeeById("emp-007")!;

function Board() {
  return (
    <div className="min-h-dvh bg-[#e9e3e7] pb-24 text-app-ink">
      <div className="mx-auto max-w-[1360px] px-10 pt-14">
        <img src="/brand/sbp-logo.png" alt="SBP" className="h-8" />
        <h1 className="mt-6 text-[40px] leading-[44px] font-bold tracking-[-0.03em]">
          Menu cepat gaya OVO, ronde 3
        </h1>
        <p className="mt-3 max-w-[800px] text-[17px] leading-[26px] text-app-ink-2">
          Lingkaran berwarna lembut seperti opsi C ronde pertama, tapi ikonnya ilustrasi penuh warna
          (bukan garis), dengan label badge seperti OVO. Ringkasan memakai gaya ikon yang sama.
        </p>

        {/* The icon set, large. */}
        <div className="mt-10 rounded-[32px] bg-white p-8 shadow-[0_30px_60px_-30px_rgba(42,13,39,0.3)]">
          <p className="text-[15px] font-semibold text-app-ink-2">Set ikon</p>
          <div className="mt-5 grid grid-cols-10 gap-4">
            {[
              ...QUICK,
              { key: "requests" as const, label: "Pengajuan" },
              { key: "payday" as const, label: "Gajian" },
            ].map((q) => (
              <div key={q.key} className="flex flex-col items-center gap-3">
                <IllustratedTile name={q.key} size={92} />
                <span className="text-[14px] font-semibold">{q.label}</span>
              </div>
            ))}
          </div>
          <p className="mt-5 text-[14px] text-app-ink-3">
            Pengajuan dan Gajian hanya dipakai di Ringkasan.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-3 gap-8">
          <Col
            title="A. Kartu dengan ikon"
            note="Ringkasan tetap 4 kartu, putih dengan garis tipis. Ikon ilustrasi di pojok kiri atas, angka besar di bawah. Paling dekat dengan yang sekarang, tapi senada dengan menu."
          >
            <Phone>
              <Quick />
              <Title>Ringkasan</Title>
              <SummaryA />
            </Phone>
          </Col>
          <Col
            title="B. Kartu utama seperti OVO Cash"
            note="Satu kartu gradien plum seperti kartu saldo OVO: gajian berikutnya di depan, slip gaji jadi chip putih di kanan (seperti Points). Di bawahnya dua kartu kecil: sisa cuti dan pengajuan."
          >
            <Phone>
              <Quick />
              <Title>Ringkasan</Title>
              <SummaryB />
            </Phone>
          </Col>
          <Col
            title="C. Baris dengan ikon"
            note="Ringkasan jadi satu panel daftar: ikon ilustrasi, nama, keterangan, dan angka di kanan. Paling rapi dan ringkas, cocok kalau isinya nanti bertambah."
          >
            <Phone>
              <Quick />
              <Title>Ringkasan</Title>
              <SummaryC />
            </Phone>
          </Col>
        </div>
      </div>
    </div>
  );
}

function Col({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return (
    <div>
      {children}
      <p className="mt-4 text-[17px] font-bold">{title}</p>
      <p className="mt-1 text-[15px] leading-[22px] text-app-ink-2">{note}</p>
    </div>
  );
}

/** A phone with the approved dark top and the white sheet. */
function Phone({ children }: { children: ReactNode }) {
  return (
    <div className="relative w-[390px] overflow-hidden rounded-[40px] bg-[#1d0a1b] shadow-[0_40px_80px_-40px_rgba(42,13,39,0.5)] ring-1 ring-black/5">
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-40 -right-24 h-[420px] w-[420px] rounded-full bg-[radial-gradient(circle,rgb(160_40_150/0.55)_0%,transparent_68%)]" />
        <img
          src="/brand/sbp-mark.png"
          alt=""
          className="absolute -top-4 -right-[78px] w-[230px] rotate-[-8deg] opacity-[0.08] mix-blend-screen"
        />
      </div>
      <Top />
      <div className="relative mt-8 rounded-t-[30px] bg-white px-4 pt-7 pb-8">{children}</div>
    </div>
  );
}

function Top() {
  return (
    <div className="relative px-5 pt-6">
      <div className="flex items-center gap-2.5">
        <img
          src={facePhoto(me.id, me.gender)}
          alt=""
          className="h-9 w-9 rounded-full object-cover ring-2 ring-white/20"
        />
        <div className="leading-tight">
          <p className="text-[12px] font-medium text-white/55">Selamat pagi</p>
          <p className="text-[15px] font-bold text-white">{me.fullName}</p>
        </div>
      </div>
      <p className="mt-6 text-center text-[14px] font-medium text-white/60">Kamis, 10 Desember</p>
      <div className="mt-2 flex items-center justify-center gap-1.5">
        {["1", "0", ":", "3", "0"].map((d, i) =>
          d === ":" ? (
            <span key={i} className="px-0.5 text-[26px] font-bold text-white/60">
              :
            </span>
          ) : (
            <span
              key={i}
              className="flex h-[58px] w-[46px] items-center justify-center rounded-[14px] bg-white/[0.06] text-[38px] font-bold text-white ring-1 ring-white/12"
            >
              {d}
            </span>
          ),
        )}
      </div>
      <p className="mt-3 text-center text-[13px] font-medium text-white/60">
        Jadwal 08:30 – 17:30 <span className="mx-2 text-white/25">|</span>
        <span className="font-semibold text-[#ffd34d]">● Belum clock in</span>
      </p>
      <div className="mt-5 grid grid-cols-2 gap-2.5">
        <span className="flex h-12 items-center justify-center gap-2 rounded-full bg-white text-[16px] font-bold text-app-magenta">
          <LogIn size={18} /> Clock in
        </span>
        <span className="flex h-12 items-center justify-center gap-2 rounded-full bg-white/[0.06] text-[16px] font-bold text-white ring-1 ring-white/15">
          <LogOut size={18} /> Clock out
        </span>
      </div>
    </div>
  );
}

function Title({ children }: { children: ReactNode }) {
  return (
    <p className="mt-9 mb-3 px-1 text-[20px] leading-6 font-bold tracking-[-0.02em]">{children}</p>
  );
}

function Quick() {
  return (
    <div className="grid grid-cols-4 gap-x-1 gap-y-5">
      {QUICK.map((q) => (
        <div key={q.key} className="flex flex-col items-center gap-2">
          <IllustratedTile name={q.key} size={60} badge={q.badge} />
          <span className="text-[14px] leading-[18px] font-medium">{q.label}</span>
        </div>
      ))}
    </div>
  );
}

const CARD =
  "rounded-[22px] bg-white ring-1 ring-app-line shadow-[0_8px_20px_-14px_rgb(42_13_39/0.25)]";

function Big({ value, unit }: { value: string; unit?: string }) {
  return (
    <p className="flex items-baseline gap-1">
      <span className="text-[28px] leading-8 font-bold tracking-[-0.035em]">{value}</span>
      {unit && <span className="text-[14px] font-semibold text-app-ink-2">{unit}</span>}
    </p>
  );
}

// ── A. Cards with icons ─────────────────────────────────────────────────────

function SummaryA() {
  const items: {
    key: IllustratedKey;
    label: string;
    value: string;
    unit?: string;
    note: string;
    brand?: boolean;
  }[] = [
    { key: "requests", label: "Pengajuan", value: "2", note: "Menunggu atasan" },
    { key: "payday", label: "Gajian", value: "24", unit: "Des", note: "14 hari lagi" },
    { key: "leave", label: "Sisa cuti", value: "8", unit: "hari", note: "3 hari diajukan" },
    {
      key: "payslip",
      label: "Slip gaji",
      value: "Nov",
      unit: "2026",
      note: "Baru terbit",
      brand: true,
    },
  ];
  return (
    <div className="grid grid-cols-2 gap-3">
      {items.map((it) => (
        <div key={it.key} className={cn("flex h-[148px] flex-col p-4", CARD)}>
          <div className="flex items-center gap-2.5">
            <IllustratedTile name={it.key} size={40} />
            <span className="text-[14px] font-semibold text-app-ink-2">{it.label}</span>
          </div>
          <div className="mt-auto">
            <Big value={it.value} unit={it.unit} />
            <p
              className={cn(
                "mt-1 text-[13px] font-medium",
                it.brand ? "font-semibold text-app-magenta" : "text-app-ink-2",
              )}
            >
              {it.note}
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}

// ── B. OVO Cash style ───────────────────────────────────────────────────────

function SummaryB() {
  return (
    <div className="flex flex-col gap-3">
      <div
        className="relative overflow-hidden rounded-[24px] p-5 text-white shadow-[0_18px_34px_-20px_rgb(101_39_97/0.9)]"
        style={{
          background: [
            "radial-gradient(90% 120% at 100% 0%, rgb(236 74 166 / 0.55) 0%, transparent 60%)",
            "radial-gradient(80% 100% at 0% 100%, rgb(255 181 71 / 0.25) 0%, transparent 60%)",
            "linear-gradient(135deg, #7a2f75, #4a1745)",
          ].join(","),
        }}
      >
        <img
          src="/brand/sbp-mark.png"
          alt=""
          className="absolute -right-6 -bottom-8 w-[130px] rotate-[-8deg] opacity-[0.12] mix-blend-screen"
        />
        <p className="relative text-[14px] font-semibold text-white/75">Gajian berikutnya</p>
        <p className="relative mt-1 text-[28px] leading-8 font-bold tracking-[-0.03em]">
          Kamis, 24 Des
        </p>
        <div className="relative mt-4 flex items-center justify-between">
          <span className="text-[14px] font-medium text-white/75">14 hari lagi</span>
          <span className="flex items-center gap-1.5 rounded-full bg-white py-1.5 pr-2.5 pl-1.5 text-[14px] font-bold text-app-ink">
            <IllustratedTile name="payslip" size={24} />
            Slip Nov
            <ChevronRight size={16} className="text-app-ink-3" />
          </span>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {[
          { key: "leave" as const, label: "Sisa cuti", value: "8", unit: "hari" },
          { key: "requests" as const, label: "Pengajuan", value: "2", unit: "menunggu" },
        ].map((it) => (
          <div key={it.key} className={cn("flex items-center gap-3 p-3.5", CARD)}>
            <IllustratedTile name={it.key} size={44} />
            <div className="min-w-0">
              <p className="text-[13px] font-semibold text-app-ink-2">{it.label}</p>
              <p className="flex items-baseline gap-1">
                <span className="text-[22px] leading-7 font-bold tracking-[-0.03em]">
                  {it.value}
                </span>
                <span className="truncate text-[13px] font-semibold text-app-ink-2">{it.unit}</span>
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── C. Rows with icons ──────────────────────────────────────────────────────

function SummaryC() {
  const rows: {
    key: IllustratedKey;
    label: string;
    note: string;
    value: string;
    brand?: boolean;
  }[] = [
    { key: "requests", label: "Pengajuan", note: "Menunggu atasan", value: "2" },
    { key: "payday", label: "Gajian", note: "Kamis, 24 Des", value: "14 hari" },
    { key: "leave", label: "Sisa cuti", note: "3 hari sedang diajukan", value: "8 hari" },
    { key: "payslip", label: "Slip gaji November", note: "Baru terbit", value: "", brand: true },
  ];
  return (
    <div className={cn("overflow-hidden", CARD)}>
      {rows.map((r, i) => (
        <div key={r.key} className="relative flex items-center gap-3 px-4 py-3">
          {i > 0 && <span className="absolute top-0 right-0 left-[72px] h-px bg-app-line" />}
          <IllustratedTile name={r.key} size={44} />
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-semibold">{r.label}</p>
            <p
              className={cn(
                "text-[13px] font-medium",
                r.brand ? "font-semibold text-app-magenta" : "text-app-ink-2",
              )}
            >
              {r.note}
            </p>
          </div>
          {r.value ? (
            <span className="text-[18px] font-bold tracking-[-0.02em]">{r.value}</span>
          ) : (
            <ChevronRight size={18} className="text-app-ink-3" />
          )}
        </div>
      ))}
    </div>
  );
}
