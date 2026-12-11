/**
 * Design board: three text-only treatments for Beranda's "Pengumuman" list,
 * with the same three announcements as the app (newest first).
 */
import { createFileRoute } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { announcements } from "@/mocks/app/announcements";

export const Route = createFileRoute("/board/pengumuman")({
  component: Board,
});

const WHEN = ["kemarin", "2 hari lalu", "4 hari lalu"];
const DATE = [
  { d: "9", m: "Des" },
  { d: "8", m: "Des" },
  { d: "6", m: "Des" },
];
const CAT: Record<string, string> = {
  holiday: "Libur",
  payroll: "Gaji",
  safety: "K3",
  hr: "HR",
  general: "Umum",
};

const ITEMS = announcements.slice(0, 3).map((a, i) => ({
  id: a.id,
  title: a.title.id,
  summary: a.summary.id,
  author: a.author,
  category: CAT[a.category] ?? "",
  when: WHEN[i]!,
  date: DATE[i]!,
  unread: i > 0,
}));

/** "Human Capital" → HC, "Payroll" → PA, "K3 Gudang Dadap" → K3. */
function initials(author: string) {
  const w = author.split(" ");
  if (/\d/.test(w[0]!)) return w[0]!.slice(0, 2).toUpperCase();
  if (w.length === 1) return w[0]!.slice(0, 2).toUpperCase();
  return (w[0]![0]! + w[1]![0]!).toUpperCase();
}

function Board() {
  return (
    <div className="min-h-dvh bg-[#ece6ea] pb-24 text-app-ink">
      <div className="mx-auto max-w-[1360px] px-10 pt-14">
        <img src="/brand/sbp-logo.png" alt="SBP" className="h-8" />
        <h1 className="mt-6 text-[40px] leading-[44px] font-bold tracking-[-0.03em]">
          Pengumuman di Beranda, tiga gaya
        </h1>
        <p className="mt-3 max-w-[760px] text-[17px] leading-[26px] text-app-ink-2">
          Semua teks saja: judul, isi singkat, pengirim dan waktu. Isi singkat tampil sampai dua
          baris supaya tidak terpotong di tengah kata.
        </p>
        <div className="mt-10 grid grid-cols-3 gap-8">
          <Col
            title="A. Kotak masuk"
            note="Seperti daftar pesan: inisial pengirim di kiri, nama dan waktu di atas, lalu judul dan isi. Paling jelas siapa yang mengirim."
          >
            <Frame>
              <ListA />
            </Frame>
          </Col>
          <Col
            title="B. Kartu berita"
            note="Setiap pengumuman kartu sendiri dengan jarak. Kategori kecil di atas, judul lebih besar, pengirim di bawah."
          >
            <Frame>
              <ListB />
            </Frame>
          </Col>
          <Col
            title="C. Tanggal"
            note="Tanggal terbit sebagai penanda di kiri, seperti kalender. Cocok kalau pengumuman sering soal jadwal."
          >
            <Frame>
              <ListC />
            </Frame>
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

/** A 390px-wide slice of the Beranda sheet. */
function Frame({ children }: { children: ReactNode }) {
  return (
    <div className="w-[390px] rounded-[32px] bg-white px-4 pt-6 pb-6 shadow-[0_30px_60px_-30px_rgba(42,13,39,0.35)]">
      <div className="mb-3 flex items-baseline justify-between px-1">
        <p className="text-[18px] font-bold tracking-[-0.015em]">Pengumuman</p>
        <p className="text-[15px] font-semibold text-app-magenta">Lihat semua</p>
      </div>
      {children}
    </div>
  );
}

function Dot({ className }: { className?: string }) {
  return <span className={cn("h-2 w-2 shrink-0 rounded-full bg-app-magenta", className)} />;
}

// ── A. Inbox ────────────────────────────────────────────────────────────────

function ListA() {
  return (
    <div className="overflow-hidden rounded-[22px] bg-white shadow-app-card ring-1 ring-app-line/60">
      {ITEMS.map((it, i) => (
        <div key={it.id} className="relative flex gap-3 px-4 py-4">
          {i > 0 && <span className="absolute top-0 right-0 left-[68px] h-px bg-app-line" />}
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-app-plum-tint text-[13px] font-bold text-app-plum">
            {initials(it.author)}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <p className="min-w-0 flex-1 truncate text-[13px] font-semibold text-app-ink-2">
                {it.author}
              </p>
              <span className="shrink-0 text-[13px] text-app-ink-3">{it.when}</span>
              {it.unread && <Dot />}
            </div>
            <p
              className={cn(
                "mt-0.5 text-[15px] leading-[21px] text-app-ink",
                it.unread ? "font-bold" : "font-semibold",
              )}
            >
              {it.title}
            </p>
            <p className="mt-0.5 line-clamp-2 text-[14px] leading-[20px] text-app-ink-2">
              {it.summary}
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}

// ── B. News cards ───────────────────────────────────────────────────────────

function ListB() {
  return (
    <div className="flex flex-col gap-3">
      {ITEMS.map((it) => (
        <div key={it.id} className="rounded-[22px] bg-[#f7f3f6] p-4">
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-white px-2.5 py-0.5 text-[12px] font-bold text-app-plum">
              {it.category}
            </span>
            <span className="text-[13px] text-app-ink-3">{it.when}</span>
            <span className="flex-1" />
            {it.unread && <Dot />}
          </div>
          <p className="mt-2.5 text-[17px] leading-[23px] font-bold tracking-[-0.01em]">
            {it.title}
          </p>
          <p className="mt-1 line-clamp-2 text-[14px] leading-[20px] text-app-ink-2">
            {it.summary}
          </p>
          <div className="mt-3 flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white">
              <img src="/brand/sbp-mark.png" alt="" className="h-3.5 w-3.5" />
            </span>
            <span className="text-[13px] font-semibold text-app-ink-2">{it.author}</span>
            <span className="flex-1" />
            <ChevronRight size={16} className="text-app-ink-3" />
          </div>
        </div>
      ))}
    </div>
  );
}

// ── C. Date ─────────────────────────────────────────────────────────────────

function ListC() {
  return (
    <div className="overflow-hidden rounded-[22px] bg-white shadow-app-card ring-1 ring-app-line/60">
      {ITEMS.map((it, i) => (
        <div key={it.id} className="relative flex gap-3.5 px-4 py-4">
          {i > 0 && <span className="absolute top-0 right-0 left-[76px] h-px bg-app-line" />}
          <span className="flex h-[52px] w-11 shrink-0 flex-col items-center justify-center rounded-[14px] bg-app-plum-tint text-app-plum">
            <span className="text-[19px] leading-6 font-bold tabular-nums">{it.date.d}</span>
            <span className="text-[12px] leading-4 font-semibold">{it.date.m}</span>
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-start gap-2">
              <p
                className={cn(
                  "min-w-0 flex-1 text-[15px] leading-[21px] text-app-ink",
                  it.unread ? "font-bold" : "font-semibold",
                )}
              >
                {it.title}
              </p>
              {it.unread && <Dot className="mt-1.5" />}
            </div>
            <p className="mt-0.5 line-clamp-2 text-[14px] leading-[20px] text-app-ink-2">
              {it.summary}
            </p>
            <p className="mt-1.5 text-[13px] text-app-ink-3">{it.author}</p>
          </div>
        </div>
      ))}
    </div>
  );
}
