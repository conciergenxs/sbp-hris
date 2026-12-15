import { defineDict } from "@/lib/app/i18n";

/** The Chat tab: Sabrina's greeting, the starter questions and its answers. */
export default defineDict({
  id: {
    "chat.title": "Mau tanya apa ke Sabrina?",
    "chat.sub": "Sabrina menjawab dari data kerja Anda dan peraturan perusahaan.",
    "chat.placeholder": "Tanya Sabrina…",
    "chat.send": "Kirim",
    "chat.gen.leave": "Mengecek sisa cuti Anda…",
    "chat.gen.payday": "Mengecek jadwal gajian…",
    "chat.gen.cutoff": "Mengecek periode gaji…",
    "chat.gen.thr": "Mengecek aturan THR…",
    "chat.gen.schedule": "Mengecek jadwal Anda…",
    "chat.gen.rule": "Membaca Peraturan Perusahaan…",
    "chat.gen.default": "Mencari jawaban…",

    "chat.q.leave": "Sisa cuti saya berapa?",
    "chat.q.cutoff": "Cut-off gaji tanggal berapa?",
    "chat.q.overtime": "Cara klaim lembur",
    "chat.q.thr": "Minimal kerja berapa lama untuk dapat THR?",

    "chat.a.leave": "Cuti tahunan Anda tinggal **{n} hari**.",
    "chat.a.leavePlan": "Bisa. Sisa cuti Anda masih **{n} hari**.",
    "chat.a.leaveNone": "Cuti tahunan Anda tahun ini sudah habis.",
    "chat.a.payday": "Gajian berikutnya **{date}**, {when}.",
    "chat.a.paydayToday": "Hari ini gajian.",
    "chat.a.cutoff":
      "Cut-off gaji bulan ini tanggal **{date}**. Kehadiran dan lembur {range} masuk ke gaji {month}.",
    "chat.a.thr":
      "Sesuai Permenaker 6/2016, THR berlaku setelah bekerja minimal **1 bulan**. Kalau belum 12 bulan, jumlahnya dihitung proporsional.",
    "chat.a.thrFull":
      "Anda sudah bekerja lebih dari setahun, jadi dapat THR penuh sebesar 1 bulan upah.",
    "chat.a.thrPart": "Masa kerja Anda {n} bulan, jadi THR Anda {n}/12 dari upah sebulan.",
    "chat.a.thrNone": "Masa kerja Anda belum 1 bulan, jadi THR belum berlaku.",
    "chat.a.overtime":
      "Lembur tidak perlu diajukan dulu. Saat Anda clock out lewat dari jam shift, aplikasi akan menawarkan klaim lembur. Setelah disetujui, upahnya dibayar bersama gaji.",
    "chat.a.schedule": "Jadwal Anda minggu depan: {list}.",
    "chat.a.today": "Hari ini Anda masuk **{start}–{end}**.",
    "chat.a.todayOff": "Hari ini Anda libur.",
    "chat.a.late":
      "Menurut Peraturan Perusahaan, ada toleransi {grace} menit. Lebih dari itu dihitung terlambat.",
    "chat.a.lateCut":
      "Menurut Peraturan Perusahaan, ada toleransi {grace} menit. Lebih dari itu dihitung terlambat, dan insentif kehadiran bulan itu dipotong {cut}%.",
    "chat.a.attendance": "Absen dari kartu di Beranda. Riwayatnya ada di menu Kehadiran.",
    "chat.a.payslip": "Slip gaji Anda ada di menu Slip Gaji.",
    "chat.a.reimburse": "Ajukan lewat menu Reimburse, lalu lampirkan bukti bayarnya.",
    "chat.a.hello": "Halo! Mau tanya apa?",
    "chat.a.thanks": "Sama-sama!",
    "chat.a.unknown":
      "Maaf, Sabrina belum bisa jawab itu. Coba tanya dengan kata lain, atau hubungi HR.",

    "chat.run.work": "{days} {start}–{end}",
    "chat.run.off": "{days} libur",

    "chat.go.leave": "Ajukan cuti",
    "chat.go.payslip": "Lihat slip gaji",
    "chat.go.overtime": "Lihat lembur",
    "chat.go.calendar": "Lihat kalender",
    "chat.go.attendance": "Lihat kehadiran",
    "chat.go.reimburse": "Ajukan reimburse",
  },
  en: {
    "chat.title": "What would you like to ask Sabrina?",
    "chat.sub": "Sabrina answers from your work records and the company regulations.",
    "chat.placeholder": "Ask Sabrina…",
    "chat.send": "Send",
    "chat.gen.leave": "Checking your leave…",
    "chat.gen.payday": "Checking the pay calendar…",
    "chat.gen.cutoff": "Checking the pay period…",
    "chat.gen.thr": "Checking the THR rules…",
    "chat.gen.schedule": "Checking your schedule…",
    "chat.gen.rule": "Reading the Company Regulations…",
    "chat.gen.default": "Looking for the answer…",

    "chat.q.leave": "How much leave do I have left?",
    "chat.q.cutoff": "When is the payroll cut-off?",
    "chat.q.overtime": "How do I claim overtime?",
    "chat.q.thr": "How long do I need to work to get THR?",

    "chat.a.leave": "You have **{n} days** of annual leave left.",
    "chat.a.leavePlan": "Sure. You still have **{n} days** of leave.",
    "chat.a.leaveNone": "You've used all your annual leave this year.",
    "chat.a.payday": "Next payday is **{date}**, {when}.",
    "chat.a.paydayToday": "Today is payday.",
    "chat.a.cutoff":
      "This month's payroll cut-off is **{date}**. Attendance and overtime from {range} go on your {month} pay.",
    "chat.a.thr":
      "Under Permenaker 6/2016, THR applies once you've worked at least **1 month**. Under 12 months, it's prorated.",
    "chat.a.thrFull":
      "You've worked here over a year, so you get the full THR of one month's wage.",
    "chat.a.thrPart": "You've worked here {n} months, so your THR is {n}/12 of a month's wage.",
    "chat.a.thrNone": "You haven't worked a full month yet, so THR doesn't apply yet.",
    "chat.a.overtime":
      "You don't request overtime in advance. When you clock out after your shift ends, the app offers to claim the extra time as overtime. Once approved, it's paid with your salary.",
    "chat.a.schedule": "Your schedule next week: {list}.",
    "chat.a.today": "Today you work **{start}–{end}**.",
    "chat.a.todayOff": "You're off today.",
    "chat.a.late":
      "Under the Company Regulations, there's a {grace}-minute grace period. After that you're late.",
    "chat.a.lateCut":
      "Under the Company Regulations, there's a {grace}-minute grace period. After that you're late, and that month's attendance incentive is cut by {cut}%.",
    "chat.a.attendance": "Clock in from the card on Home. Your history is under Time.",
    "chat.a.payslip": "Your payslips are under Payslips.",
    "chat.a.reimburse": "Submit it under Reimbursement and attach the receipt.",
    "chat.a.hello": "Hi! What would you like to ask?",
    "chat.a.thanks": "You're welcome!",
    "chat.a.unknown":
      "Sorry, Sabrina can't answer that yet. Try asking another way, or contact HR.",

    "chat.run.work": "{days} {start}–{end}",
    "chat.run.off": "{days} off",

    "chat.go.leave": "Request leave",
    "chat.go.payslip": "View payslips",
    "chat.go.overtime": "View overtime",
    "chat.go.calendar": "View calendar",
    "chat.go.attendance": "View attendance",
    "chat.go.reimburse": "Claim reimbursement",
  },
});
