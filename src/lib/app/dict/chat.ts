import { defineDict } from "@/lib/app/i18n";

/** The Chat tab: Sabi's greeting, the starter questions and its answers. */
export default defineDict({
  id: {
    "chat.title": "Mau tanya apa ke Sabi?",
    "chat.sub": "Sabi menjawab dari data kerja Anda dan peraturan perusahaan.",
    "chat.placeholder": "Tanya Sabi…",
    "chat.send": "Kirim",
    "chat.gen.leave": "Mengecek sisa cuti Anda…",
    "chat.gen.payday": "Mengecek jadwal gajian…",
    "chat.gen.schedule": "Mengecek jadwal Anda…",
    "chat.gen.rule": "Membaca Peraturan Perusahaan…",
    "chat.gen.default": "Mencari jawaban…",

    "chat.q.leave": "Sisa cuti saya berapa?",
    "chat.q.payday": "Kapan gajian bulan ini?",
    "chat.q.overtime": "Cara mengajukan lembur",
    "chat.q.schedule": "Jadwal kerja minggu depan",

    "chat.a.leave": "Cuti tahunan Anda tinggal **{n} hari**.",
    "chat.a.leavePlan": "Bisa. Sisa cuti Anda masih **{n} hari**.",
    "chat.a.leaveNone": "Cuti tahunan Anda tahun ini sudah habis.",
    "chat.a.payday": "Gajian berikutnya **{date}**, {when}.",
    "chat.a.paydayToday": "Hari ini gajian.",
    "chat.a.overtime": "Buka menu Lembur, pilih tanggal dan jamnya, lalu tulis alasannya.",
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
      "Maaf, Sabi belum bisa jawab itu. Coba tanya dengan kata lain, atau hubungi HR.",

    "chat.run.work": "{days} {start}–{end}",
    "chat.run.off": "{days} libur",

    "chat.go.leave": "Ajukan cuti",
    "chat.go.payslip": "Lihat slip gaji",
    "chat.go.overtime": "Ajukan lembur",
    "chat.go.calendar": "Lihat kalender",
    "chat.go.attendance": "Lihat kehadiran",
    "chat.go.reimburse": "Ajukan reimburse",
  },
  en: {
    "chat.title": "What would you like to ask Sabi?",
    "chat.sub": "Sabi answers from your work records and the company regulations.",
    "chat.placeholder": "Ask Sabi…",
    "chat.send": "Send",
    "chat.gen.leave": "Checking your leave…",
    "chat.gen.payday": "Checking the pay calendar…",
    "chat.gen.schedule": "Checking your schedule…",
    "chat.gen.rule": "Reading the Company Regulations…",
    "chat.gen.default": "Looking for the answer…",

    "chat.q.leave": "How much leave do I have left?",
    "chat.q.payday": "When is payday this month?",
    "chat.q.overtime": "How do I request overtime?",
    "chat.q.schedule": "My schedule next week",

    "chat.a.leave": "You have **{n} days** of annual leave left.",
    "chat.a.leavePlan": "Sure. You still have **{n} days** of leave.",
    "chat.a.leaveNone": "You've used all your annual leave this year.",
    "chat.a.payday": "Next payday is **{date}**, {when}.",
    "chat.a.paydayToday": "Today is payday.",
    "chat.a.overtime": "Open Overtime, pick the date and hours, then add a reason.",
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
    "chat.a.unknown": "Sorry, Sabi can't answer that yet. Try asking another way, or contact HR.",

    "chat.run.work": "{days} {start}–{end}",
    "chat.run.off": "{days} off",

    "chat.go.leave": "Request leave",
    "chat.go.payslip": "View payslips",
    "chat.go.overtime": "Request overtime",
    "chat.go.calendar": "View calendar",
    "chat.go.attendance": "View attendance",
    "chat.go.reimburse": "Claim reimbursement",
  },
});
