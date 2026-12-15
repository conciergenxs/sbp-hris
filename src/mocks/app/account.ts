/**
 * Employee app, money and profile area: state the dashboard has no store
 * for yet. Company files (regulations and SOPs), the new joiner's own
 * onboarding tasks, extra emergency contacts and reprimand acknowledgments.
 *
 * Everything else (payslips, data changes, documents, reprimands, the HR
 * onboarding plan) lives in the owning module's store and is read and
 * written through `src/lib/api/app-account.ts`.
 */
import { addDays, at, parseYmd, today, ymd } from "@/mocks/dates";
import { registerMockFile } from "@/mocks/files";
import type { Employee } from "@/mocks/data/employees";
import { rngFor } from "@/mocks/time/util";

// ── Company files ─────────────────────────────────────────────────────────

export type CompanyFileKind = "regulation" | "sop" | "handbook" | "form";

export interface CompanyFile {
  id: string;
  kind: CompanyFileKind;
  title: { id: string; en: string };
  summary: { id: string; en: string };
  version: string;
  updatedAt: string;
  pages: number;
  size: string;
  path: string;
  /** Site kinds it applies to; empty = everyone. */
  siteKinds: ("office" | "warehouse" | "factory" | "workshop")[];
  body: string[];
}

export const companyFiles: CompanyFile[] = [
  {
    id: "pp-2025",
    kind: "regulation",
    version: "2025–2027",
    updatedAt: "2025-03-01",
    pages: 48,
    size: "1,2 MB",
    path: "/docs/company/pp-2025",
    siteKinds: [],
    title: { id: "Peraturan Perusahaan 2025–2027", en: "Company Regulations 2025–2027" },
    summary: {
      id: "Hak dan kewajiban, jam kerja, cuti, upah dan sanksi.",
      en: "Rights and duties, working hours, leave, pay and sanctions.",
    },
    body: [
      "BAB I Ketentuan umum. Peraturan Perusahaan ini berlaku untuk seluruh karyawan SBP Group.",
      "BAB III Hubungan kerja. PKWT, PKWTT dan masa percobaan paling lama 3 bulan.",
      "BAB IV Waktu kerja. 40 jam per minggu; lembur atas perintah atasan dan dibayar sesuai Kepmenaker 102/2004.",
      "BAB V Cuti. Cuti tahunan 12 hari setelah 12 bulan bekerja, cuti bersama memotong cuti tahunan.",
      "BAB VII Pengupahan. Gaji dibayar setiap tanggal 25; slip gaji diterbitkan melalui aplikasi SBP People.",
      "BAB IX Tata tertib dan sanksi. Teguran lisan, SP1, SP2 dan SP3 masing-masing berlaku 6 bulan.",
    ],
  },
  {
    id: "code-of-conduct",
    kind: "regulation",
    version: "v3",
    updatedAt: "2026-01-15",
    pages: 12,
    size: "420 KB",
    path: "/docs/company/code-of-conduct",
    siteKinds: [],
    title: { id: "Kode etik karyawan", en: "Employee code of conduct" },
    summary: {
      id: "Integritas, benturan kepentingan, hadiah dan kerahasiaan.",
      en: "Integrity, conflicts of interest, gifts and confidentiality.",
    },
    body: [
      "Karyawan menjaga kerahasiaan data pelanggan, pemasok dan rekan kerja.",
      "Hadiah dari pemasok di atas Rp 500.000 wajib dilaporkan ke atasan dan HR.",
      "Laporan pelanggaran dapat dikirim tanpa nama ke whistleblowing@sbpgroup.id.",
    ],
  },
  {
    id: "sop-attendance",
    kind: "sop",
    version: "v2",
    updatedAt: "2026-11-02",
    pages: 6,
    size: "310 KB",
    path: "/docs/company/sop-attendance",
    siteKinds: [],
    title: { id: "SOP absensi lokasi dan selfie", en: "Location and selfie attendance SOP" },
    summary: {
      id: "Cara clock in, koreksi absen dan apa yang terjadi saat offline.",
      en: "How to clock in, correct attendance and what happens offline.",
    },
    body: [
      "1. Clock in dari dalam area kantor (terlihat di peta), lalu ambil selfie langsung.",
      "2. Di luar area? Tetap bisa absen dengan catatan alasannya; HR akan memeriksa.",
      "3. Clock in dibuka 60 menit sebelum shift dimulai.",
      "4. Lupa absen? Ajukan koreksi absen paling lambat 3 hari setelahnya.",
      "5. Saat offline, absen disimpan di ponsel dan dikirim otomatis saat sinyal kembali.",
    ],
  },
  {
    id: "sop-leave",
    kind: "sop",
    version: "v4",
    updatedAt: "2026-06-10",
    pages: 5,
    size: "260 KB",
    path: "/docs/company/sop-leave",
    siteKinds: [],
    title: { id: "SOP cuti dan izin", en: "Leave and permission SOP" },
    summary: {
      id: "Jenis cuti, batas pengajuan dan dokumen pendukung.",
      en: "Leave types, request deadlines and supporting documents.",
    },
    body: [
      "Cuti tahunan diajukan paling lambat 3 hari kerja sebelumnya melalui aplikasi.",
      "Cuti sakit lebih dari 1 hari wajib melampirkan surat dokter.",
      "Cuti menikah 3 hari, cuti melahirkan 3 bulan, cuti duka 2 hari.",
    ],
  },
  {
    id: "k3-ppe",
    kind: "sop",
    version: "v5",
    updatedAt: "2026-11-20",
    pages: 9,
    size: "880 KB",
    path: "/docs/company/k3-ppe",
    siteKinds: ["factory", "warehouse", "workshop"],
    title: { id: "Kebijakan K3 dan APD", en: "Health, safety and PPE policy" },
    summary: {
      id: "APD wajib per area, tanggap darurat dan pelaporan insiden.",
      en: "Required PPE by area, emergency response and incident reporting.",
    },
    body: [
      "Area plating: sarung tangan nitril, kacamata pelindung, masker respirator dan sepatu safety.",
      "Area gudang: sepatu safety dan rompi reflektif. Forklift hanya untuk operator bersertifikat.",
      "Laporkan setiap insiden atau hampir celaka ke petugas K3 dalam 1 x 24 jam.",
    ],
  },
  {
    id: "handbook",
    kind: "handbook",
    version: "2026",
    updatedAt: "2026-02-01",
    pages: 20,
    size: "2,4 MB",
    path: "/docs/company/handbook",
    siteKinds: [],
    title: { id: "Buku saku karyawan baru", en: "New joiner handbook" },
    summary: {
      id: "Selamat datang di SBP Group: sejarah, nilai dan hari pertama Anda.",
      en: "Welcome to SBP Group: our story, values and your first days.",
    },
    body: [
      "Selamat bergabung di SBP Group, produsen aksesori dan garmen sejak 1987.",
      "Nilai kami: jujur, rapi, tepat waktu dan saling membantu.",
      "Minggu pertama: orientasi, induksi K3, perkenalan tim dan pendaftaran wajah untuk absen.",
    ],
  },
];

for (const f of companyFiles) {
  registerMockFile(f.path, {
    kind: "pdf",
    title: f.title.id,
    subtitle: `SBP Group, versi ${f.version}`,
    sections: [{ lines: f.body }],
  });
}

// ── New joiner tasks (the employee's side of onboarding) ─────────────────

export type JoinerTaskKind = "ktp" | "npwp" | "kk" | "bank" | "regulations" | "profile" | "form";

export interface JoinerFile {
  name: string;
  size: number;
  path: string;
}

export interface JoinerTask {
  id: string;
  kind: JoinerTaskKind;
  dueDate: string;
  done: boolean;
  doneAt: string | null;
  files: JoinerFile[];
}

export interface OnboardingForm {
  shirtSize: string;
  shoeSize: number;
  bpjsKesehatan: string;
  faskes: string;
  submittedAt: string;
}

const KINDS: { kind: JoinerTaskKind; due: number }[] = [
  { kind: "ktp", due: 1 },
  { kind: "kk", due: 3 },
  { kind: "npwp", due: 3 },
  { kind: "bank", due: 3 },
  { kind: "regulations", due: 5 },
  { kind: "profile", due: 5 },
  { kind: "form", due: 7 },
];

const joinerTasks = new Map<string, JoinerTask[]>();
export const onboardingForms = new Map<string, OnboardingForm>();

/**
 * The new joiner's own checklist. The KTP and family card were handed over
 * in the first days; the rest is still open, due over the coming days.
 */
export function joinerTasksOf(e: Employee): JoinerTask[] {
  const hit = joinerTasks.get(e.id);
  if (hit) return hit;
  const join = parseYmd(e.joinDate);
  const done = new Set<JoinerTaskKind>(["ktp", "kk"]);
  const list = KINDS.map(({ kind, due }, i) => {
    const isDone = done.has(kind);
    const planned = addDays(join, due);
    const soon = addDays(today(), i - 1);
    return {
      id: `jt-${e.id}-${kind}`,
      kind,
      dueDate: ymd(isDone || planned > soon ? planned : soon),
      done: isDone,
      doneAt: isDone ? ymd(addDays(join, due)) + "T03:30:00.000Z" : null,
      files: isDone
        ? [
            {
              name: kind === "ktp" ? `KTP_${e.nik}.jpg` : `KK_${e.employeeId}.jpg`,
              size: 412_000,
              path: `/docs/${kind}/${e.id}`,
            },
          ]
        : [],
    };
  });
  joinerTasks.set(e.id, list);
  return list;
}

// ── Emergency contacts beyond the primary one ──────────────────────────────

export interface ExtraContact {
  id: string;
  name: string;
  relation: string;
  phone: string;
}

export const extraContacts = new Map<string, ExtraContact[]>();

const SECOND_NAMES = [
  "Sri",
  "Budi",
  "Siti",
  "Agus",
  "Dewi",
  "Hendra",
  "Ratna",
  "Joko",
  "Yanti",
  "Eko",
];
const SECOND_LAST = ["Wijaya", "Susanto", "Hartono", "Lestari", "Pratama", "Kurniawan", "Halim"];

/**
 * Everyone starts with a second contact (a parent or sibling) next to the main
 * one, so the list reads as "more than one" from the start.
 */
export function extraContactsOf(e: Employee): ExtraContact[] {
  let list = extraContacts.get(e.id);
  if (!list) {
    const r = rngFor(e.id, "ec2");
    const relation = e.emergencyContact.relation === "Parent" ? "Sibling" : "Parent";
    list = [
      {
        id: `ec-${e.id}-2`,
        name: `${r.pick(SECOND_NAMES)} ${e.lastName || r.pick(SECOND_LAST)}`,
        relation,
        phone: `08${r.pick(["11", "13", "21", "52", "78"])}${String(r.int(10_000_000, 99_999_999))}`,
      },
    ];
    extraContacts.set(e.id, list);
  }
  return list;
}

// ── Reprimand acknowledgments ─────────────────────────────────────────────

/** Reprimand id → when the employee confirmed reading it. */
export const reprimandAcks = new Map<string, string>();

/** Older letters were acknowledged on paper the day they were issued. */
export function seededAck(issuedAt: string): string | null {
  const age = (Date.now() - new Date(issuedAt).getTime()) / 86_400_000;
  return age > 14 ? at(1 - Math.floor(age), 14, 5) : null;
}
