/**
 * Tugas (tasks), as in Talenta's Task: given to me by my manager, made for
 * myself, or given by me to a colleague. A task goes Belum mulai → Dikerjakan
 * → (Direview, when the giver wants to check it) → Selesai.
 *
 * Seeded lazily per employee the first time the app asks, so every account
 * opens on a full, varied list; the featured accounts get tasks that fit
 * their job.
 */
import { day } from "@/mocks/dates";
import { employeeById, employees, type Employee } from "@/mocks/data/employees";

export type TaskStatus = "todo" | "progress" | "review" | "done";

export interface TaskEvent {
  at: string;
  by: string;
  /** created, started, submitted, approved, returned, done */
  kind: "created" | "started" | "submitted" | "approved" | "returned" | "done";
  note?: string;
}

export interface Task {
  id: string;
  code: string;
  title: string;
  project: string | null;
  assigneeId: string;
  creatorId: string;
  dueDate: string | null;
  description: string;
  attachments: string[];
  /** The giver checks the work before it counts as done. */
  needsReview: boolean;
  status: TaskStatus;
  createdAt: string;
  history: TaskEvent[];
}

export const tasks: Task[] = [];
const seeded = new Set<string>();
let seq = 0;

export function nextTaskCode() {
  seq += 1;
  return `TSK/${String(seq).padStart(4, "0")}`;
}

/** Projects people at this employee's place work on. */
export function projectsFor(e: Employee): string[] {
  switch (e.departmentId) {
    case "dep-fin":
      return ["Closing akhir tahun 2026", "Penagihan Q4", "Audit internal"];
    case "dep-prod":
    case "dep-ppic":
    case "dep-qc":
    case "dep-mnt":
      return ["Pesanan Natal 2026", "Program 5S", "Perawatan mesin"];
    case "dep-wh":
    case "dep-log":
      return ["Stock opname Desember", "Pengiriman akhir tahun"];
    default:
      return ["Operasional harian", "Rencana kerja 2027"];
  }
}

/** Colleagues in the same department and place: who a task can go to. */
export function teammatesOf(e: Employee): Employee[] {
  return employees
    .filter(
      (x) =>
        x.active && x.id !== e.id && x.departmentId === e.departmentId && x.branchId === e.branchId,
    )
    .sort((a, b) => a.fullName.localeCompare(b.fullName));
}

const iso = (offset: number, hh: number) =>
  `${day(offset)}T${String(hh).padStart(2, "0")}:10:00.000Z`;

type Seed = {
  title: string;
  project?: number | null;
  from?: "manager" | "self" | "me-to-mate";
  due: number | null;
  status: TaskStatus;
  review?: boolean;
  description?: string;
  attachments?: string[];
  returned?: string;
};

const TITLES: Record<string, Seed[]> = {
  // Wulan Santoso, AR & Billing
  "emp-007": [
    {
      title: "Follow up pembayaran Toko Mas Sinar Jaya",
      project: 1,
      due: -1,
      status: "todo",
      review: true,
      description:
        "Invoice INV/2611/044 sudah lewat 30 hari. Telepon bagian keuangan mereka dan minta tanggal transfer.",
    },
    {
      title: "Rekonsiliasi piutang November",
      project: 0,
      due: 0,
      status: "progress",
      review: true,
      description: "Cocokkan saldo piutang di sistem dengan rekening koran BCA dan Mandiri.",
      attachments: ["Rekening koran Nov.pdf"],
    },
    {
      title: "Siapkan laporan aging piutang",
      project: 0,
      due: 3,
      status: "todo",
      review: true,
      description: "Format sama dengan bulan lalu, pisahkan pelanggan grosir dan ritel.",
    },
    {
      title: "Kirim invoice pesanan Natal ke 12 toko",
      project: 1,
      due: 2,
      status: "review",
      review: true,
      attachments: ["Daftar toko.xlsx"],
    },
    {
      title: "Update data NPWP pelanggan baru",
      due: 6,
      status: "todo",
      from: "self",
    },
    {
      title: "Input pembayaran masuk minggu ini",
      project: 1,
      due: 1,
      status: "progress",
      from: "me-to-mate",
      review: true,
      description: "Semua transfer yang masuk 7–11 Des, cek bukti transfernya di email penagihan.",
    },
    {
      title: "Arsipkan faktur pajak Oktober",
      due: -6,
      status: "done",
      from: "self",
    },
    {
      title: "Rekap retur penjualan Oktober",
      project: 0,
      due: -9,
      status: "done",
      review: true,
      returned: "Tolong pisahkan retur karena cacat dan karena salah kirim.",
    },
    {
      title: "Konfirmasi saldo ke 5 pelanggan terbesar",
      project: 2,
      due: -14,
      status: "done",
      review: true,
    },
  ],
  // Dewi Nugroho, production operator
  "emp-161": [
    {
      title: "Isi checklist 5S area casting",
      project: 1,
      due: 0,
      status: "progress",
      review: true,
      description: "Foto kondisi sebelum dan sesudah, unggah di sini.",
    },
    {
      title: "Produksi cincin pesanan Natal batch 3",
      project: 0,
      due: 2,
      status: "todo",
      review: true,
      description: "Target 240 pcs, kadar 18K. Cetakan sudah disiapkan di rak B.",
    },
    {
      title: "Laporan reject harian line 2",
      project: 0,
      due: -1,
      status: "todo",
      review: true,
    },
    {
      title: "Cek kebocoran gas mesin casting 2",
      project: 2,
      due: 1,
      status: "review",
      review: true,
      attachments: ["Foto selang.jpg"],
    },
    { title: "Ikut training K3 refresher", due: 7, status: "todo", from: "self" },
    {
      title: "Bersihkan cetakan karet lama",
      project: 1,
      due: -5,
      status: "done",
      review: true,
    },
    {
      title: "Hitung sisa bahan emas minggu lalu",
      project: 0,
      due: -8,
      status: "done",
      review: true,
    },
  ],
};

const GENERIC: Seed[] = [
  { title: "Lengkapi laporan mingguan", project: 0, due: 0, status: "progress", review: true },
  { title: "Rapikan dokumen di folder tim", due: -1, status: "todo", review: true },
  { title: "Siapkan bahan rapat awal bulan", project: 1, due: 3, status: "todo", review: true },
  {
    title: "Cek ulang data yang dikirim kemarin",
    project: 0,
    due: 1,
    status: "review",
    review: true,
  },
  { title: "Ikut training sistem baru", due: 8, status: "todo", from: "self" },
  { title: "Kirim rekap ke atasan", project: 0, due: -6, status: "done", review: true },
];

/** Builds this employee's tasks once, from their job's seed list. */
export function seedTasksFor(employeeId: string) {
  if (seeded.has(employeeId)) return;
  seeded.add(employeeId);
  const e = employeeById(employeeId);
  if (!e) return;
  const manager = e.managerId ? employeeById(e.managerId) : undefined;
  const mate = teammatesOf(e)[0];
  const projects = projectsFor(e);
  const list = TITLES[employeeId] ?? GENERIC;
  list.forEach((s, i) => {
    const from = s.from ?? (manager ? "manager" : "self");
    const creator = from === "manager" ? manager! : e;
    const assignee = from === "me-to-mate" ? (mate ?? e) : e;
    const created = (s.due ?? 0) - 6 - (i % 3);
    const history: TaskEvent[] = [{ at: iso(created, 2), by: creator.id, kind: "created" }];
    const worked = s.status !== "todo";
    if (worked) history.push({ at: iso(created + 1, 3), by: assignee.id, kind: "started" });
    if (s.returned) {
      history.push({ at: iso(created + 2, 6), by: assignee.id, kind: "submitted" });
      history.push({ at: iso(created + 3, 2), by: creator.id, kind: "returned", note: s.returned });
    }
    if (s.status === "review" || (s.status === "done" && s.review && creator.id !== assignee.id)) {
      history.push({ at: iso(created + 4, 7), by: assignee.id, kind: "submitted" });
    }
    if (s.status === "done") {
      history.push(
        s.review && creator.id !== assignee.id
          ? { at: iso(created + 5, 3), by: creator.id, kind: "approved" }
          : { at: iso(created + 5, 9), by: assignee.id, kind: "done" },
      );
    }
    tasks.push({
      id: `tsk-${employeeId}-${i + 1}`,
      code: nextTaskCode(),
      title: s.title,
      project: s.project == null ? null : (projects[s.project] ?? null),
      assigneeId: assignee.id,
      creatorId: creator.id,
      dueDate: s.due == null ? null : day(s.due),
      description: s.description ?? "",
      attachments: s.attachments ?? [],
      needsReview: !!s.review && creator.id !== assignee.id,
      status: s.status,
      createdAt: history[0]!.at,
      history,
    });
  });
}
