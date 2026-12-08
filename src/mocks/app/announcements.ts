/**
 * Company announcements shown in the employee app (Beranda carousel and
 * Pengumuman). The dashboard has no Company module, so these are seeded
 * here, dated relative to today. Text is bilingual because HR writes
 * announcements in Bahasa Indonesia with an English version for office staff.
 */
import { at } from "@/mocks/dates";

export type AnnouncementCategory = "general" | "hr" | "safety" | "holiday" | "payroll";

export interface Announcement {
  id: string;
  category: AnnouncementCategory;
  title: { id: string; en: string };
  summary: { id: string; en: string };
  body: { id: string[]; en: string[] };
  publishedAt: string;
  author: string;
  pinned: boolean;
  /** Site ids it is for; empty = everyone. */
  branchIds: string[];
  attachment: { name: string; path: string } | null;
}

export const announcements: Announcement[] = [
  {
    id: "ann-holiday-dec",
    category: "holiday",
    pinned: true,
    publishedAt: at(-1, 9, 0),
    author: "Human Capital",
    branchIds: [],
    attachment: {
      name: "Kalender libur Desember 2026.pdf",
      path: "/docs/announcement/ann-holiday-dec",
    },
    title: {
      id: "Libur Natal dan cuti bersama",
      en: "Christmas holiday and collective leave",
    },
    summary: {
      id: "Kantor, pabrik dan gudang libur 25–26 Des. Masuk lagi Senin, 28 Des.",
      en: "Offices, factories and warehouses close 25–26 Dec. Back on Monday 28 Dec.",
    },
    body: {
      id: [
        "Sesuai SKB 3 Menteri, 25 Desember adalah libur nasional dan 26 Desember cuti bersama. Seluruh kantor, pabrik dan gudang SBP Group libur pada dua hari tersebut.",
        "Cuti bersama memotong saldo cuti tahunan 1 hari. Karyawan yang tetap bekerja karena kebutuhan produksi akan diatur atasan masing-masing dan dihitung lembur hari libur.",
        "Selamat merayakan Natal bagi yang merayakan.",
      ],
      en: [
        "Under the joint ministerial decree, 25 December is a public holiday and 26 December is collective leave. All SBP Group offices, factories and warehouses close on both days.",
        "Collective leave uses 1 day of annual leave. Anyone asked to work for production needs is scheduled by their manager and paid holiday overtime.",
        "Merry Christmas to everyone celebrating.",
      ],
    },
  },
  {
    id: "ann-payday-dec",
    category: "payroll",
    pinned: false,
    publishedAt: at(-2, 14, 30),
    author: "Payroll",
    branchIds: [],
    attachment: null,
    title: {
      id: "Gajian Desember dimajukan ke 24 Des",
      en: "December payday moves to 24 Dec",
    },
    summary: {
      id: "Gaji masuk lebih awal sebelum libur Natal.",
      en: "Salaries arrive early, before the Christmas break.",
    },
    body: {
      id: [
        "Karena libur Natal, gaji Desember ditransfer pada 24 Desember. Slip gaji terbit di aplikasi di hari yang sama.",
        "Lembur dan reimburse yang disetujui sampai 20 Desember ikut dibayar bulan ini. Yang disetujui setelahnya dibayar bersama gaji Januari.",
      ],
      en: [
        "Because of the Christmas holiday, December salaries are transferred on 24 December. Payslips appear in the app the same day.",
        "Overtime and reimbursements approved by 20 December are paid this month. Anything approved later is paid with January's salary.",
      ],
    },
  },
  {
    id: "ann-ppe-plating",
    category: "safety",
    pinned: false,
    publishedAt: at(-4, 8, 0),
    author: "K3 Factory Cikupa",
    branchIds: ["br-cikupa", "br-cikarang"],
    attachment: { name: "SOP APD area plating.pdf", path: "/docs/announcement/ann-ppe-plating" },
    title: {
      id: "APD lengkap wajib di area plating",
      en: "Full PPE required in the plating area",
    },
    summary: {
      id: "Sarung tangan nitril, kacamata dan masker respirator mulai 15 Des.",
      en: "Nitrile gloves, goggles and respirators from 15 Dec.",
    },
    body: {
      id: [
        "Mulai 15 Desember, setiap orang yang masuk area plating wajib memakai sarung tangan nitril, kacamata pelindung dan masker respirator. APD bisa diambil di pos K3 dekat pintu produksi.",
        "Line leader akan mengecek APD sebelum shift. Karyawan tanpa APD lengkap belum boleh mulai bekerja.",
      ],
      en: [
        "From 15 December, everyone entering the plating area must wear nitrile gloves, safety goggles and a respirator. Collect PPE at the safety post by the production door.",
        "Line leaders check PPE before each shift. Nobody starts work without the full set.",
      ],
    },
  },
  {
    id: "ann-qr-clock",
    category: "hr",
    pinned: false,
    publishedAt: at(-6, 10, 0),
    author: "Human Capital",
    branchIds: [],
    attachment: null,
    title: {
      id: "Absen pakai lokasi dan selfie",
      en: "Clock in with your location and a selfie",
    },
    summary: {
      id: "Clock in dari area kantor, lalu selfie. Selesai dalam 10 detik.",
      en: "Clock in from the work area, then take a selfie.",
    },
    body: {
      id: [
        "Absen sekarang lewat aplikasi SBP People. Buka tab Kehadiran, ketuk Clock in, tunggu lokasi Anda muncul di peta, lalu ambil selfie. Tambahkan catatan bila perlu.",
        "Clock in di luar area kantor tetap bisa, misalnya saat kunjungan ke supplier. Tulis alasannya di catatan, HR akan memeriksanya.",
        "Pastikan wajah terlihat jelas dan tidak memakai masker saat selfie. Bila clock-in Anda ditandai untuk diperiksa, HR akan mengecek dan Anda mendapat notifikasi.",
      ],
      en: [
        "Clock in with the SBP People app. Open Attendance, tap Clock in, wait for your location to show on the map, then take a selfie. Add a note if needed.",
        "You can still clock in outside the work area, for example on a supplier visit. Say why in the note and HR reviews it.",
        "Keep your face clearly visible and take off your mask for the selfie. If your clock-in is flagged, HR reviews it and you get a notification.",
      ],
    },
  },
  {
    id: "ann-mcu",
    category: "hr",
    pinned: false,
    publishedAt: at(-9, 13, 0),
    author: "Human Capital",
    branchIds: ["br-cikupa", "br-cikarang", "br-kalideres", "br-kapuk"],
    attachment: null,
    title: {
      id: "Medical check-up tahunan Januari 2027",
      en: "Annual medical check-up, January 2027",
    },
    summary: {
      id: "Jadwal per line diumumkan line leader. Datang puasa 8 jam.",
      en: "Your line leader shares the schedule. Fast for 8 hours.",
    },
    body: {
      id: [
        "Medical check-up tahunan untuk karyawan pabrik dan gudang diadakan 11–22 Januari 2027 di klinik mitra. Jadwal per line dibagikan oleh line leader.",
        "Datang dalam keadaan puasa 8 jam dan bawa kartu BPJS Kesehatan. Waktu pemeriksaan dihitung jam kerja.",
      ],
      en: [
        "The annual check-up for factory and warehouse staff runs 11–22 January 2027 at our partner clinic. Line leaders share the schedule per line.",
        "Fast for 8 hours beforehand and bring your BPJS Kesehatan card. Time at the clinic counts as working time.",
      ],
    },
  },
  {
    id: "ann-family-day",
    category: "general",
    pinned: false,
    publishedAt: at(-12, 9, 0),
    author: "General Affairs",
    branchIds: [],
    attachment: null,
    title: {
      id: "Family day SBP Group 2027",
      en: "SBP Group family day 2027",
    },
    summary: {
      id: "Ajak keluarga ke Taman Mini, 6 Februari 2027. Daftar sebelum 20 Des.",
      en: "Bring your family to Taman Mini on 6 February 2027.",
    },
    body: {
      id: [
        "Family day SBP Group diadakan Sabtu, 6 Februari 2027 di Taman Mini Indonesia Indah. Bus berangkat dari setiap site pukul 06:30.",
        "Setiap karyawan boleh membawa pasangan dan anak. Daftarkan jumlah peserta ke admin site sebelum 20 Desember.",
      ],
      en: [
        "SBP Group family day is on Saturday 6 February 2027 at Taman Mini Indonesia Indah. Buses leave every site at 06:30.",
        "Bring your spouse and children. Register the number of guests with your site admin by 20 December.",
      ],
    },
  },
];
