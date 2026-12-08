/**
 * Design board: three directions for the employee app's home (Beranda).
 * Not linked from anywhere; open /board/beranda on the dev server.
 * Each option is drawn twice: an employee before clock-in (Dewi) and a
 * manager after clock-in (Hendra). Everything must fit one screen.
 */
import { createFileRoute } from "@tanstack/react-router";
import type { ReactNode } from "react";
import {
  BatteryFull,
  Bell,
  ChevronRight,
  Clock3,
  Home,
  Inbox,
  Megaphone,
  Plus,
  ScanLine,
  Signal,
  TreePalm,
  User,
  Wallet,
  Wifi,
} from "lucide-react";
import { cn } from "@/lib/app/cn";
import { employeeById, employees } from "@/mocks/data/employees";
import { facePhoto } from "@/mocks/time/photos";

export const Route = createFileRoute("/board/beranda")({
  component: Board,
});

// ── Data (mirrors the seeded demo day) ───────────────────────────────────────

function face(id: string) {
  const e = employeeById(id);
  return e ? facePhoto(e.id, e.gender) : "";
}
const DEWI = "emp-161";
const HENDRA = "emp-118";
const team = () => employees.filter((e) => e.managerId === HENDRA).slice(0, 4);

const DAYS = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const MONTHS = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];
const now = new Date();
const DATE = `${DAYS[now.getDay()]}, ${now.getDate()} ${MONTHS[now.getMonth()]}`;
const DATE_SHORT = `${DAYS[now.getDay()]!.slice(0, 3)}, ${now.getDate()} ${MONTHS[now.getMonth()]!.slice(0, 3)}`;

type Who = "dewi" | "hendra";
/** Shift 07:30–15:30, now 10:30: 3 of 8 hours gone. */
const PROGRESS = 3 / 8;

// ── Board ───────────────────────────────────────────────────────────────────

function Board() {
  return (
    <div className="min-h-dvh bg-[#ece6ea] pb-24 text-app-ink">
      <div className="mx-auto max-w-[1360px] px-10 pt-14">
        <div className="flex items-end justify-between gap-10">
          <div>
            <img src="/brand/sbp-logo.png" alt="SBP" className="h-8" />
            <h1 className="mt-6 text-[40px] leading-[44px] font-bold tracking-[-0.03em]">
              Beranda karyawan, tiga arah
            </h1>
            <p className="mt-3 max-w-[620px] text-[17px] leading-[26px] text-app-ink-2">
              Satu aturan untuk ketiganya: Beranda muat satu layar tanpa scroll. Yang tampil hanya
              hal yang perlu dilakukan atau diketahui karyawan hari ini.
            </p>
          </div>
          <Removed />
        </div>

        <Option
          letter="A"
          name="Fokus"
          idea="Separuh atas adalah momen hari ini: jam besar di atas gradien plum, satu tombol. Lembar terang di bawahnya hanya memuat tiga hal."
          good="Paling dekat dengan app sekarang, jadi paling cepat dipindah. Clock in tetap jadi pusat."
          risk="Gradien tetap besar setelah clock in, padahal saat itu jam tidak lagi penting."
          dewi={<OptionA who="dewi" />}
          hendra={<OptionA who="hendra" />}
        />
        <Option
          letter="B"
          name="Widget malam"
          idea="Seluruh layar gelap dengan widget kaca seperti home screen iPhone. Setiap informasi punya kotaknya sendiri dan angkanya besar."
          good="Paling imersif dan paling berbeda dari HRIS lain. Mudah ditambah widget baru tanpa terasa ramai."
          risk="Tema gelap hanya di Beranda, layar lain tetap terang. Perlu transisi yang halus."
          dewi={<OptionB who="dewi" />}
          hendra={<OptionB who="hendra" />}
        />
        <Option
          letter="C"
          name="Cincin shift"
          idea="Cincin besar menunjukkan perjalanan shift, dari jam masuk sampai jam pulang, dengan jam di tengahnya. Di bawahnya satu daftar berisi tiga hal untuk Anda."
          good="Paling tenang dan paling mudah dibaca operator pabrik. Cincin langsung menjawab pertanyaan berapa lama lagi pulang."
          risk="Paling sedikit warna brand. Bisa terasa terlalu polos kalau isinya kosong."
          dewi={<OptionC who="dewi" />}
          hendra={<OptionC who="hendra" />}
        />
      </div>
    </div>
  );
}

function Removed() {
  const items = [
    "Kode shift “FD” dan detik di jam",
    "Teks petunjuk “Scan QR di pos absen”",
    "Grid 8 shortcut (sudah ada tombol + Ajukan)",
    "Nominal slip gaji yang disamarkan",
    "Nama penyetuju di setiap pengajuan",
    "7 chip kategori persetujuan",
    "Ulang tahun rekan dan libur berikutnya",
    "Karusel pengumuman dan subjudul penjelasan",
  ];
  return (
    <div className="w-[400px] shrink-0 rounded-[24px] bg-white/70 p-6">
      <p className="text-[15px] font-semibold">Dibuang dari Beranda sekarang</p>
      <ul className="mt-3 space-y-1.5 text-[14px] leading-[20px] text-app-ink-2">
        {items.map((t) => (
          <li key={t} className="flex gap-2">
            <span className="mt-[8px] h-1 w-1 shrink-0 rounded-full bg-app-ink-3" />
            {t}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Option(props: {
  letter: string;
  name: string;
  idea: string;
  good: string;
  risk: string;
  dewi: ReactNode;
  hendra: ReactNode;
}) {
  return (
    <section className="mt-20 flex gap-12">
      <div className="w-[340px] shrink-0 pt-4">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-app-plum-deep text-[18px] font-bold text-white">
            {props.letter}
          </span>
          <h2 className="text-[28px] font-bold tracking-[-0.02em]">{props.name}</h2>
        </div>
        <p className="mt-5 text-[16px] leading-[25px]">{props.idea}</p>
        <p className="mt-6 text-[14px] font-semibold text-app-success">Kuat di</p>
        <p className="mt-1 text-[15px] leading-[23px] text-app-ink-2">{props.good}</p>
        <p className="mt-4 text-[14px] font-semibold text-app-warning">Perlu diwaspadai</p>
        <p className="mt-1 text-[15px] leading-[23px] text-app-ink-2">{props.risk}</p>
      </div>
      <div className="flex gap-10">
        <Labeled label="Karyawan, belum clock in">{props.dewi}</Labeled>
        <Labeled label="Manager, sudah clock in">{props.hendra}</Labeled>
      </div>
    </section>
  );
}

function Labeled({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      {children}
      <p className="mt-4 text-center text-[14px] font-medium text-app-ink-2">{label}</p>
    </div>
  );
}

// ── Phone chrome ────────────────────────────────────────────────────────────

function Phone({ dark, children }: { dark?: boolean; children: ReactNode }) {
  const ink = dark ? "text-white" : "text-app-ink";
  return (
    <div className="rounded-[58px] bg-[linear-gradient(145deg,#5a4a57,#1a1318_55%,#4b3d48)] p-[3px] shadow-[0_50px_80px_-40px_rgba(42,13,39,0.55)]">
      <div className="rounded-[55px] bg-black p-[11px]">
        <div className="relative isolate h-[844px] w-[390px] overflow-hidden rounded-[46px]">
          {children}
          <div
            className={cn(
              "pointer-events-none absolute inset-x-0 top-0 z-50 flex h-[50px] items-center justify-between px-[34px] pt-[6px] text-[16px] font-semibold",
              ink,
            )}
          >
            <span>10:30</span>
            <span className="flex items-center gap-1.5">
              <Signal size={16} strokeWidth={2.6} />
              <Wifi size={16} strokeWidth={2.6} />
              <BatteryFull size={22} strokeWidth={2} />
            </span>
          </div>
          <div className="pointer-events-none absolute top-[11px] left-1/2 z-50 h-[35px] w-[122px] -translate-x-1/2 rounded-full bg-black" />
          <div
            className={cn(
              "pointer-events-none absolute bottom-[8px] left-1/2 z-50 h-[5px] w-[134px] -translate-x-1/2 rounded-full",
              dark ? "bg-white/80" : "bg-app-ink",
            )}
          />
        </div>
      </div>
    </div>
  );
}

function TabBar({ dark, inbox }: { dark?: boolean; inbox: number }) {
  const tabs = [
    { icon: Home, label: "Beranda", on: true },
    { icon: Clock3, label: "Kehadiran" },
    null,
    { icon: Inbox, label: "Inbox", badge: inbox },
    { icon: User, label: "Akun" },
  ];
  return (
    <div
      className={cn(
        "absolute inset-x-0 bottom-0 z-40 flex h-[88px] items-start px-3 pt-2.5",
        dark
          ? "border-t border-white/8 bg-[#1a0818]/80 backdrop-blur-xl"
          : "border-t border-app-line/70 bg-white/85 backdrop-blur-xl",
      )}
    >
      {tabs.map((t, i) =>
        t ? (
          <div key={t.label} className="flex flex-1 flex-col items-center gap-1">
            <span className="relative">
              <t.icon
                size={24}
                strokeWidth={t.on ? 2.3 : 1.9}
                className={
                  t.on
                    ? dark
                      ? "text-white"
                      : "text-app-plum"
                    : dark
                      ? "text-white/45"
                      : "text-app-ink-3"
                }
              />
              {t.badge ? (
                <span className="absolute -top-1.5 -right-2.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-app-magenta px-1 text-[11px] font-bold text-white">
                  {t.badge}
                </span>
              ) : null}
            </span>
            <span
              className={cn(
                "text-[11px] font-semibold",
                t.on
                  ? dark
                    ? "text-white"
                    : "text-app-plum"
                  : dark
                    ? "text-white/45"
                    : "text-app-ink-3",
              )}
            >
              {t.label}
            </span>
          </div>
        ) : (
          <div key={i} className="flex flex-1 justify-center">
            <span className="-mt-1 flex h-[52px] w-[52px] items-center justify-center rounded-full bg-app-magenta text-white shadow-app-fab">
              <Plus size={26} strokeWidth={2.4} />
            </span>
          </div>
        ),
      )}
    </div>
  );
}

function Face({ id, size, className }: { id: string; size: number; className?: string }) {
  return (
    <img
      src={face(id)}
      alt=""
      style={{ width: size, height: size }}
      className={cn("shrink-0 rounded-full object-cover", className)}
    />
  );
}

function Stack({ ring }: { ring: string }) {
  return (
    <span className="flex -space-x-2">
      {team().map((e) => (
        <Face key={e.id} id={e.id} size={28} className={cn("ring-2", ring)} />
      ))}
    </span>
  );
}

// ── Option A: Fokus ─────────────────────────────────────────────────────────

function OptionA({ who }: { who: Who }) {
  const dewi = who === "dewi";
  const id = dewi ? DEWI : HENDRA;
  return (
    <Phone dark>
      <div className="absolute inset-0 bg-app-canvas">
        {/* Hero */}
        <div className="absolute inset-x-0 top-0 h-[500px] overflow-hidden bg-[#2a0d27]">
          <div className="absolute -top-40 -right-32 h-[440px] w-[440px] rounded-full bg-[radial-gradient(circle,rgba(196,0,122,0.75)_0%,transparent_68%)]" />
          <div className="absolute top-40 -left-40 h-[380px] w-[380px] rounded-full bg-[radial-gradient(circle,rgba(243,183,25,0.22)_0%,transparent_65%)]" />
          <div className="absolute inset-0 bg-[linear-gradient(180deg,transparent_55%,rgba(42,13,39,0.6))]" />

          <div className="relative px-6 pt-[64px]">
            <div className="flex items-center gap-3">
              <Face id={id} size={40} className="ring-2 ring-white/25" />
              <p className="flex-1 text-[17px] font-semibold text-white">
                Selamat pagi, {dewi ? "Dewi" : "Hendra"}
              </p>
              <span className="relative flex h-10 w-10 items-center justify-center rounded-full bg-white/12 text-white">
                <Bell size={19} />
                <span className="absolute top-2 right-2.5 h-2 w-2 rounded-full bg-app-amber" />
              </span>
            </div>

            <p className="mt-12 text-[15px] font-medium text-white/60">{DATE}</p>
            <p className="mt-1 text-[96px] leading-[92px] font-bold tracking-[-0.05em] text-white tabular-nums">
              10:30
            </p>
            <div className="mt-4 flex items-center gap-2 text-[15px]">
              <span
                className={cn("h-2 w-2 rounded-full", dewi ? "bg-app-amber" : "bg-[#3ddc97]")}
              />
              <span className="font-semibold text-white">
                {dewi ? "Belum clock in" : "Masuk 07:24"}
              </span>
              <span className="ml-auto text-white/55">Pulang 15:30</span>
            </div>
            <div className="mt-3 h-[3px] rounded-full bg-white/12">
              <div
                className="h-full rounded-full bg-gradient-to-r from-app-magenta to-app-amber"
                style={{ width: `${PROGRESS * 100}%` }}
              />
            </div>

            {dewi ? (
              <div className="mt-7 flex h-[58px] items-center justify-center gap-2.5 rounded-full bg-white text-[17px] font-bold text-app-magenta shadow-[0_18px_40px_-16px_rgba(196,0,122,0.9)]">
                <ScanLine size={21} strokeWidth={2.3} />
                Clock in
              </div>
            ) : (
              <div className="mt-7 flex h-[58px] items-center justify-center gap-2.5 rounded-full border border-white/20 bg-white/8 text-[17px] font-semibold text-white">
                <ScanLine size={21} strokeWidth={2.1} />
                Clock out
              </div>
            )}
          </div>
        </div>

        {/* Sheet */}
        <div className="absolute inset-x-0 top-[470px] bottom-0 rounded-t-[32px] bg-app-canvas px-5 pt-6">
          {dewi ? (
            <>
              <div className="grid grid-cols-2 gap-3">
                <StatA icon={<TreePalm size={18} />} label="Sisa cuti" value="6" unit="hari" />
                <StatA icon={<Wallet size={18} />} label="Gajian" value="24" unit="Des" />
              </div>
              <div className="mt-3 overflow-hidden rounded-[22px] bg-white shadow-app-card">
                <RowA icon={<Clock3 size={18} />} title="2 pengajuan menunggu" />
                <RowA icon={<Megaphone size={18} />} title="Libur Natal 25–26 Des" divider />
              </div>
            </>
          ) : (
            <>
              <div className="rounded-[22px] bg-white p-4 shadow-app-card">
                <div className="flex items-center gap-3">
                  <div className="flex-1">
                    <p className="text-[28px] leading-[32px] font-bold tracking-[-0.02em]">10</p>
                    <p className="text-[15px] text-app-ink-2">pengajuan tim</p>
                  </div>
                  <Stack ring="ring-white" />
                </div>
                <div className="mt-4 flex h-11 items-center justify-center rounded-full bg-app-magenta text-[15px] font-semibold text-white">
                  Tinjau
                </div>
              </div>
              <div className="mt-3 grid grid-cols-3 rounded-[22px] bg-white py-3.5 shadow-app-card">
                <Mini value="15" label="Hadir" />
                <Mini value="2" label="Terlambat" tone="text-app-warning" border />
                <Mini value="1" label="Cuti" border />
              </div>
            </>
          )}
        </div>
        <TabBar inbox={dewi ? 4 : 13} />
      </div>
    </Phone>
  );
}

function StatA({
  icon,
  label,
  value,
  unit,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  unit: string;
}) {
  return (
    <div className="rounded-[22px] bg-white p-4 shadow-app-card">
      <div className="flex items-center justify-between text-app-ink-2">
        <span className="text-[14px] font-medium">{label}</span>
        <span className="text-app-plum">{icon}</span>
      </div>
      <p className="mt-3 flex items-baseline gap-1.5">
        <span className="text-[32px] leading-none font-bold tracking-[-0.03em]">{value}</span>
        <span className="text-[15px] font-semibold text-app-ink-2">{unit}</span>
      </p>
    </div>
  );
}

function RowA({ icon, title, divider }: { icon: ReactNode; title: string; divider?: boolean }) {
  return (
    <div className="flex h-[58px] items-center gap-3 px-4">
      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-app-plum-tint text-app-plum">
        {icon}
      </span>
      <span
        className={cn(
          "flex h-full flex-1 items-center justify-between text-[15px] font-semibold",
          divider && "border-t border-app-line",
        )}
      >
        {title}
        <ChevronRight size={18} className="text-app-ink-3" />
      </span>
    </div>
  );
}

function Mini({
  value,
  label,
  tone,
  border,
}: {
  value: string;
  label: string;
  tone?: string;
  border?: boolean;
}) {
  return (
    <div className={cn("text-center", border && "border-l border-app-line")}>
      <p className={cn("text-[22px] leading-[26px] font-bold", tone)}>{value}</p>
      <p className="text-[13px] text-app-ink-2">{label}</p>
    </div>
  );
}

// ── Option B: Widget malam ──────────────────────────────────────────────────

const glass =
  "rounded-[26px] border border-white/10 bg-white/[0.07] backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]";

function OptionB({ who }: { who: Who }) {
  const dewi = who === "dewi";
  const id = dewi ? DEWI : HENDRA;
  return (
    <Phone dark>
      <div className="absolute inset-0 overflow-hidden bg-[#1c0a1a]">
        <div className="absolute -top-24 left-1/2 h-[420px] w-[520px] -translate-x-1/2 rounded-full bg-[radial-gradient(ellipse,rgba(196,0,122,0.55)_0%,transparent_65%)]" />
        <div className="absolute top-[420px] -right-40 h-[360px] w-[360px] rounded-full bg-[radial-gradient(circle,rgba(101,39,97,0.7)_0%,transparent_65%)]" />
        <div className="absolute bottom-24 -left-32 h-[280px] w-[280px] rounded-full bg-[radial-gradient(circle,rgba(243,183,25,0.16)_0%,transparent_65%)]" />

        <div className="relative px-4 pt-[62px]">
          <div className="flex items-center gap-3 px-1">
            <Face id={id} size={42} className="ring-2 ring-white/20" />
            <div className="flex-1 leading-tight">
              <p className="text-[14px] text-white/55">{DATE}</p>
              <p className="text-[19px] font-bold text-white">Pagi, {dewi ? "Dewi" : "Hendra"}</p>
            </div>
            <span className="relative flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white">
              <Bell size={19} />
              <span className="absolute top-2 right-2.5 h-2 w-2 rounded-full bg-app-magenta" />
            </span>
          </div>

          {/* Clock widget */}
          <div className={cn(glass, "mt-6 p-5")}>
            <div className="flex items-center gap-4">
              <div className="flex-1">
                <p className="text-[64px] leading-[64px] font-bold tracking-[-0.05em] text-white tabular-nums">
                  10:30
                </p>
                <p className="mt-2 flex items-center gap-2 text-[15px] font-semibold text-white">
                  <span
                    className={cn("h-2 w-2 rounded-full", dewi ? "bg-app-amber" : "bg-[#3ddc97]")}
                  />
                  {dewi ? "Belum clock in" : "Masuk 07:24"}
                </p>
              </div>
              <Ring size={96} stroke={9} track="rgba(255,255,255,0.1)" muted={dewi}>
                <p className="text-[18px] leading-none font-bold text-white">5j</p>
                <p className="mt-1 text-[12px] text-white/55">lagi</p>
              </Ring>
            </div>
            {dewi ? (
              <div className="mt-5 flex h-[54px] items-center justify-center gap-2.5 rounded-full bg-app-magenta text-[17px] font-bold text-white shadow-[0_14px_30px_-12px_rgba(196,0,122,0.95)]">
                <ScanLine size={21} strokeWidth={2.3} />
                Clock in
              </div>
            ) : (
              <div className="mt-5 flex h-[54px] items-center justify-center gap-2.5 rounded-full bg-white/10 text-[17px] font-semibold text-white">
                <ScanLine size={21} strokeWidth={2.1} />
                Clock out
              </div>
            )}
          </div>

          {/* Squares */}
          <div className="mt-3 grid grid-cols-2 gap-3">
            {dewi ? (
              <>
                <Square label="Sisa cuti" value="6" unit="hari" foot="2 hari diajukan" />
                <Square
                  label="Gajian"
                  value="24"
                  unit="Des"
                  foot="16 hari lagi"
                  footTone="text-app-amber"
                />
              </>
            ) : (
              <>
                <div className={cn(glass, "flex h-[172px] flex-col bg-app-magenta/25 p-4")}>
                  <p className="text-[14px] font-medium text-white/70">Persetujuan</p>
                  <p className="mt-1 text-[40px] leading-[44px] font-bold tracking-[-0.03em] text-white">
                    10
                  </p>
                  <div className="mt-auto">
                    <Stack ring="ring-[#4a1240]" />
                  </div>
                </div>
                <div className={cn(glass, "flex h-[172px] flex-col p-4")}>
                  <p className="text-[14px] font-medium text-white/70">Tim hari ini</p>
                  <p className="mt-1 flex items-baseline gap-1">
                    <span className="text-[40px] leading-[44px] font-bold tracking-[-0.03em] text-white">
                      15
                    </span>
                    <span className="text-[15px] font-semibold text-white/50">/18</span>
                  </p>
                  <p className="mt-auto text-[13px] font-semibold text-app-amber">2 terlambat</p>
                </div>
              </>
            )}
          </div>

          {/* Wide rows */}
          <div className={cn(glass, "mt-3 overflow-hidden")}>
            {dewi ? (
              <WideB icon={<Clock3 size={18} />} title="2 pengajuan menunggu" />
            ) : (
              <WideB
                icon={<TreePalm size={18} />}
                title="Sisa cuti 4,5 hari"
                note="Hangus 31 Des"
              />
            )}
            <div className="mx-4 border-t border-white/8" />
            <WideB icon={<Megaphone size={18} />} title="Libur Natal 25–26 Des" />
          </div>
        </div>
        <TabBar dark inbox={dewi ? 4 : 13} />
      </div>
    </Phone>
  );
}

function Square({
  label,
  value,
  unit,
  foot,
  footTone,
}: {
  label: string;
  value: string;
  unit: string;
  foot: string;
  footTone?: string;
}) {
  return (
    <div className={cn(glass, "flex h-[172px] flex-col p-4")}>
      <p className="text-[14px] font-medium text-white/70">{label}</p>
      <p className="mt-1 flex items-baseline gap-1.5">
        <span className="text-[40px] leading-[44px] font-bold tracking-[-0.03em] text-white">
          {value}
        </span>
        <span className="text-[15px] font-semibold text-white/55">{unit}</span>
      </p>
      <p className={cn("mt-auto text-[13px] font-semibold text-white/55", footTone)}>{foot}</p>
    </div>
  );
}

function WideB({ icon, title, note }: { icon: ReactNode; title: string; note?: string }) {
  return (
    <div className="flex h-[58px] items-center gap-3 px-4 text-white">
      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10">
        {icon}
      </span>
      <span className="flex-1 text-[15px] font-semibold">{title}</span>
      {note && <span className="text-[13px] font-semibold text-app-amber">{note}</span>}
      <ChevronRight size={18} className="text-white/40" />
    </div>
  );
}

function Ring({
  size,
  stroke,
  track,
  muted,
  children,
}: {
  size: number;
  stroke: number;
  track: string;
  muted?: boolean;
  children: ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const gid = `rg-${size}`;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#c4007a" />
            <stop offset="100%" stopColor="#f3b719" />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={muted ? "rgba(255,255,255,0.32)" : `url(#${gid})`}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${c * PROGRESS} ${c}`}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
    </div>
  );
}

// ── Option C: Cincin shift ──────────────────────────────────────────────────

function OptionC({ who }: { who: Who }) {
  const dewi = who === "dewi";
  const id = dewi ? DEWI : HENDRA;
  return (
    <Phone>
      <div className="absolute inset-0 overflow-hidden bg-[#faf7f9]">
        <div className="absolute -top-32 left-1/2 h-[520px] w-[520px] -translate-x-1/2 rounded-full bg-[radial-gradient(circle,rgba(196,0,122,0.10)_0%,rgba(243,183,25,0.06)_45%,transparent_70%)]" />

        <div className="relative px-6 pt-[62px]">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[15px] font-medium text-app-ink-2">{DATE_SHORT}</p>
              <p className="mt-0.5 text-[30px] leading-[36px] font-bold tracking-[-0.03em]">
                Pagi, {dewi ? "Dewi" : "Hendra"}
              </p>
            </div>
            <div className="relative">
              <Face id={id} size={46} className="ring-[3px] ring-white shadow-app-card" />
              <span className="absolute -top-0.5 -right-0.5 h-3 w-3 rounded-full bg-app-magenta ring-2 ring-[#faf7f9]" />
            </div>
          </div>

          <ShiftDial clockedIn={!dewi} />

          <div className="mt-6 overflow-hidden rounded-[24px] bg-white shadow-app-card">
            {dewi ? (
              <>
                <RowC
                  icon={<Clock3 size={18} />}
                  tone="bg-app-amber-tint text-app-warning"
                  title="2 pengajuan menunggu"
                />
                <RowC
                  icon={<Wallet size={18} />}
                  tone="bg-app-plum-tint text-app-plum"
                  title="Gajian Kamis, 24 Des"
                  value="16 hari"
                  divider
                />
                <RowC
                  icon={<TreePalm size={18} />}
                  tone="bg-app-info-tint text-app-info"
                  title="Sisa cuti"
                  value="6 hari"
                  divider
                />
              </>
            ) : (
              <>
                <div className="flex h-[64px] items-center gap-3 px-4">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-app-magenta text-[15px] font-bold text-white">
                    10
                  </span>
                  <span className="flex-1 text-[15px] font-semibold">Pengajuan tim</span>
                  <Stack ring="ring-white" />
                  <ChevronRight size={18} className="text-app-ink-3" />
                </div>
                <RowC
                  icon={<User size={18} />}
                  tone="bg-app-success-tint text-app-success"
                  title="15 dari 18 hadir"
                  value="2 terlambat"
                  valueTone="text-app-warning"
                  divider
                />
                <RowC
                  icon={<TreePalm size={18} />}
                  tone="bg-app-info-tint text-app-info"
                  title="Sisa cuti 4,5 hari"
                  value="Hangus 31 Des"
                  valueTone="text-app-warning"
                  divider
                />
              </>
            )}
          </div>
        </div>
        <TabBar inbox={dewi ? 4 : 13} />
      </div>
    </Phone>
  );
}

/** A 270° dial from 07:30 to 15:30; the arc is the shift so far. */
function ShiftDial({ clockedIn }: { clockedIn: boolean }) {
  const size = 300;
  const stroke = 18;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const sweep = 0.75; // 270°
  const ticks = Array.from({ length: 9 }, (_, i) => i / 8);
  return (
    <div className="relative mx-auto mt-8" style={{ width: size, height: size }}>
      <svg width={size} height={size} style={{ transform: "rotate(135deg)" }}>
        <defs>
          <linearGradient id="dial" x1="0" y1="1" x2="1" y2="0">
            <stop offset="0%" stopColor="#c4007a" />
            <stop offset="100%" stopColor="#f3b719" />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="#eee6ec"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${c * sweep} ${c}`}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={clockedIn ? "url(#dial)" : "#d9cdd6"}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${c * sweep * PROGRESS} ${c}`}
        />
        {ticks.map((t) => {
          const a = t * sweep * 2 * Math.PI;
          const ri = r - stroke / 2 - 10;
          const ro = r - stroke / 2 - 5;
          return (
            <line
              key={t}
              x1={size / 2 + ri * Math.cos(a)}
              y1={size / 2 + ri * Math.sin(a)}
              x2={size / 2 + ro * Math.cos(a)}
              y2={size / 2 + ro * Math.sin(a)}
              stroke="#cdbfca"
              strokeWidth={2}
              strokeLinecap="round"
            />
          );
        })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <p className="text-[68px] leading-[68px] font-bold tracking-[-0.05em] tabular-nums">
          10:30
        </p>
        <p
          className={cn(
            "mt-2 flex items-center gap-1.5 text-[14px] font-semibold",
            clockedIn ? "text-app-success" : "text-app-warning",
          )}
        >
          <span
            className={cn("h-2 w-2 rounded-full", clockedIn ? "bg-app-success" : "bg-app-amber")}
          />
          {clockedIn ? "Masuk 07:24" : "Belum clock in"}
        </p>
        {clockedIn ? (
          <div className="mt-4 flex h-11 items-center gap-2 rounded-full border border-app-line bg-white px-5 text-[15px] font-semibold text-app-ink">
            <ScanLine size={18} />
            Clock out
          </div>
        ) : (
          <div className="mt-4 flex h-11 items-center gap-2 rounded-full bg-app-magenta px-6 text-[15px] font-bold text-white shadow-app-fab">
            <ScanLine size={18} strokeWidth={2.3} />
            Clock in
          </div>
        )}
      </div>
      <span className="absolute bottom-4 left-9 text-[13px] font-semibold text-app-ink-3">
        07:30
      </span>
      <span className="absolute right-9 bottom-4 text-[13px] font-semibold text-app-ink-3">
        15:30
      </span>
    </div>
  );
}

function RowC({
  icon,
  tone,
  title,
  value,
  valueTone,
  divider,
}: {
  icon: ReactNode;
  tone: string;
  title: string;
  value?: string;
  valueTone?: string;
  divider?: boolean;
}) {
  return (
    <div className="flex h-[60px] items-center gap-3 px-4">
      <span className={cn("flex h-9 w-9 items-center justify-center rounded-full", tone)}>
        {icon}
      </span>
      <span
        className={cn(
          "flex h-full flex-1 items-center gap-2 text-[15px] font-semibold",
          divider && "border-t border-app-line",
        )}
      >
        <span className="flex-1">{title}</span>
        {value && (
          <span className={cn("text-[14px] font-semibold text-app-ink-2", valueTone)}>{value}</span>
        )}
        <ChevronRight size={18} className="text-app-ink-3" />
      </span>
    </div>
  );
}
