/**
 * Design board: four directions for the top of the employee app's sign-in
 * screen (the form below stays the same). The current one felt empty, with
 * a headline that said little.
 */
import { createFileRoute } from "@tanstack/react-router";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Check, Eye, KeyRound, UserRound } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { employeeById } from "@/mocks/data/employees";
import { Avatar } from "@/components/mobile/avatar";
import { IllustratedTile } from "@/components/mobile/illustrated-icons";
import { SabiTile } from "@/components/mobile/chat/sabi-glyph";

export const Route = createFileRoute("/board/masuk")({
  component: Board,
});

const OPTIONS = [
  [
    "1",
    "Isi aplikasi",
    "Tiga kartu kecil memperlihatkan apa yang bisa dilakukan: absen, gajian, cuti. Atasnya jadi berisi tanpa ilustrasi tambahan.",
    <Preview key="1" />,
  ],
  [
    "2",
    "Selamat datang kembali",
    "Seperti aplikasi bank: foto dan nama orang yang terakhir masuk di HP ini. Paling personal, atasnya pendek.",
    <WelcomeBack key="2" />,
  ],
  [
    "3",
    "Sabrina menyambut",
    "Ikon Sabrina menyala di tengah. Mengenalkan asisten sejak layar pertama.",
    <SabiHello key="3" />,
  ],
  [
    "4",
    "Logo saja",
    "Paling tenang: logo SBP dan satu kalimat. Formnya naik, ruang kosong hilang.",
    <LogoOnly key="4" />,
  ],
] as const;

function Board() {
  return (
    <div className="min-h-dvh bg-[#e9e3e7] pb-24 text-app-ink">
      <div className="mx-auto max-w-[1560px] px-10 pt-14">
        <img src="/brand/sbp-logo.png" alt="SBP" className="h-8" />
        <h1 className="mt-6 text-[40px] leading-[44px] font-bold tracking-[-0.03em]">
          Halaman masuk
        </h1>
        <p className="mt-3 max-w-[900px] text-[17px] leading-[26px] text-app-ink-2">
          Empat arah untuk bagian atas. Form di bawahnya sama di semua opsi.
        </p>
        <div className="mt-10 grid grid-cols-4 gap-6">
          {OPTIONS.map(([n, t, d, phone]) => (
            <div key={n}>
              <p className="text-[17px] font-bold">
                {n}. {t}
              </p>
              <p className="mt-1 min-h-[63px] text-[14px] leading-[21px] text-app-ink-2">{d}</p>
              <div className="mt-4">
                <Phone>{phone}</Phone>
              </div>
            </div>
          ))}
        </div>
      </div>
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
      className="relative aspect-[390/844] overflow-hidden rounded-[36px] shadow-[0_30px_60px_-30px_rgb(40_0_30/0.45)] ring-1 ring-black/5"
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

function StatusBar() {
  return (
    <div className="relative flex h-[54px] shrink-0 items-end justify-between px-8 pb-2 text-[16px] font-semibold text-white">
      <span className="tabular-nums">09:41</span>
      <span className="flex items-center gap-1.5">
        <span className="h-2.5 w-4 rounded-[3px] bg-white/85" />
        <span className="h-3 w-6 rounded-[4px] border border-white/50 p-[1.5px]">
          <span className="block h-full w-3/4 rounded-[2px] bg-white" />
        </span>
      </span>
    </div>
  );
}

/** The sign-in screen: a dark top (each option's), then the same white form. */
function Screen({ top, title = "Masuk" }: { top: ReactNode; title?: string }) {
  return (
    <div className="app-night-surface relative flex h-full flex-col">
      <StatusBar />
      <div className="relative flex min-h-0 flex-1 flex-col">{top}</div>
      <Form title={title} />
    </div>
  );
}

function Field({ label, icon, value }: { label: string; icon: ReactNode; value: ReactNode }) {
  return (
    <div>
      <p className="px-1 pb-2 text-[15px] font-semibold text-app-ink">{label}</p>
      <div className="flex h-[54px] items-center gap-3 rounded-[18px] border border-app-line bg-white px-4 text-[16px] text-app-ink">
        <span className="text-app-ink-3">{icon}</span>
        <span className="flex-1">{value}</span>
      </div>
    </div>
  );
}

function Form({ title }: { title: string }) {
  return (
    <div className="relative rounded-t-[32px] bg-white px-6 pt-8 pb-[42px]">
      <p className="text-[22px] leading-7 font-bold tracking-[-0.02em] text-app-ink">{title}</p>
      <div className="mt-6 flex flex-col gap-4">
        <Field
          label="Email atau ID karyawan"
          icon={<UserRound size={20} />}
          value="wulan.santoso@sbpgroup.id"
        />
        <Field
          label="Kata sandi"
          icon={<KeyRound size={20} />}
          value={
            <span className="flex items-center justify-between">
              •••••••
              <Eye size={20} className="text-app-ink-3" />
            </span>
          }
        />
      </div>
      <p className="mt-3 text-right text-[14px] font-semibold text-app-magenta">Lupa kata sandi?</p>
      <span className="mt-5 flex h-14 items-center justify-center rounded-full bg-app-magenta text-[17px] font-bold text-white">
        Masuk
      </span>
    </div>
  );
}

// ── 1. What the app does ──────────────────────────────────────────────────

function Glass({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div
      className={cn(
        "absolute flex items-center gap-3 rounded-[20px] bg-white/10 py-3 pr-5 pl-3 shadow-[0_20px_40px_-20px_rgb(0_0_0/0.6)] ring-1 ring-white/15 backdrop-blur-md",
        className,
      )}
    >
      {children}
    </div>
  );
}

function Preview() {
  return (
    <Screen
      top={
        <>
          <div className="relative h-[230px]">
            <Glass className="top-6 left-6 rotate-[-4deg]">
              <IllustratedTile name="clock" size={40} />
              <div>
                <p className="text-[12px] font-semibold text-white/60">Clock in</p>
                <p className="flex items-center gap-1.5 text-[17px] font-bold text-white">
                  08:22
                  <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#3ddc97] text-[#0b3b2a]">
                    <Check size={11} strokeWidth={3.4} />
                  </span>
                </p>
              </div>
            </Glass>
            <Glass className="top-[86px] right-6 rotate-[3deg]">
              <IllustratedTile name="payday" size={40} />
              <div>
                <p className="text-[12px] font-semibold text-white/60">Gajian berikutnya</p>
                <p className="text-[17px] font-bold text-white">Kamis, 24 Des</p>
              </div>
            </Glass>
            <Glass className="top-[152px] left-10 rotate-[-2deg]">
              <IllustratedTile name="leave" size={40} />
              <div>
                <p className="text-[12px] font-semibold text-white/60">Sisa cuti</p>
                <p className="text-[17px] font-bold text-white">8 hari</p>
              </div>
            </Glass>
          </div>
          <div className="mt-auto px-7 pb-8">
            <p className="text-[30px] leading-[36px] font-[750] tracking-[-0.03em] text-white">
              Absen, cuti, dan gaji di satu tempat
            </p>
          </div>
        </>
      }
    />
  );
}

// ── 2. Welcome back ───────────────────────────────────────────────────────

function WelcomeBack() {
  const wulan = employeeById("emp-007");
  return (
    <Screen
      title="Masuk ke akun Anda"
      top={
        <div className="mt-auto flex flex-col items-center px-7 pb-9 text-center">
          {wulan && <Avatar employee={wulan} size={88} className="ring-4 ring-white/15" />}
          <p className="mt-5 text-[28px] leading-[34px] font-[750] tracking-[-0.03em] text-white">
            Selamat datang kembali, Wulan
          </p>
          <p className="mt-2 text-[15px] text-white/70">AR & Billing Staff · Head Office Asemka</p>
        </div>
      }
    />
  );
}

// ── 3. Sabrina says hello ────────────────────────────────────────────────────

function SabiHello() {
  return (
    <Screen
      top={
        <div className="flex flex-1 flex-col items-center justify-center px-7 pb-6 text-center">
          <SabiTile size={96} />
          <p className="mt-7 text-[28px] leading-[34px] font-[750] tracking-[-0.03em] text-white">
            Masuk ke SBP People
          </p>
          <p className="mt-2 max-w-[280px] text-[15px] leading-[22px] text-white/70">
            Ada Sabrina yang siap menjawab soal cuti, gaji, dan jadwal Anda.
          </p>
        </div>
      }
    />
  );
}

// ── 4. Just the logo ──────────────────────────────────────────────────────

function LogoOnly() {
  return (
    <Screen
      top={
        <div className="mt-auto px-7 pb-9">
          <span className="flex items-center gap-2.5">
            <img src="/brand/sbp-mark.png" alt="" className="h-10 w-10" />
            <span className="text-[20px] font-bold tracking-[-0.02em] text-white">SBP People</span>
          </span>
          <p className="mt-5 text-[28px] leading-[34px] font-[750] tracking-[-0.03em] text-white">
            Masuk dengan akun kantor Anda
          </p>
        </div>
      }
    />
  );
}
