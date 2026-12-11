/**
 * Severance and compensation under PP 35/2021 (implementing regulation of
 * the Job Creation Law): uang pesangon (UP), uang penghargaan masa kerja
 * (UPMK), uang penggantian hak (UPH), plus PKWT compensation for fixed-term
 * contracts and separation pay (uang pisah) per company regulation.
 *
 * Pure functions: safe to use from any module (payroll final pay, reports).
 */

export interface TerminationReason {
  key: string;
  label: string;
  /** Indonesian legal wording, shown as a hint. */
  legal: string;
  up: number;
  upmk: number;
  uph: boolean;
  /** Separation pay per company regulation (uang pisah). */
  separation: boolean;
  /** Fixed-term contract compensation (Art. 15 PP 35/2021). */
  pkwtCompensation?: boolean;
}

export const TERMINATION_REASONS: TerminationReason[] = [
  {
    key: "voluntary",
    label: "Voluntary resignation",
    legal: "Mengundurkan diri atas kemauan sendiri",
    up: 0,
    upmk: 0,
    uph: true,
    separation: true,
  },
  {
    key: "pkwt-end",
    label: "End of fixed-term contract (PKWT)",
    legal: "Berakhirnya PKWT",
    up: 0,
    upmk: 0,
    uph: true,
    separation: false,
    pkwtCompensation: true,
  },
  {
    key: "probation-fail",
    label: "Did not pass probation",
    legal: "Tidak lulus masa percobaan",
    up: 0,
    upmk: 0,
    uph: false,
    separation: false,
  },
  {
    key: "violation",
    label: "Violation of company regulation after SP3",
    legal: "Pelanggaran PK/PP/PKB",
    up: 0.5,
    upmk: 1,
    uph: true,
    separation: false,
  },
  {
    key: "urgent-violation",
    label: "Gross misconduct",
    legal: "Pelanggaran bersifat mendesak",
    up: 0,
    upmk: 0,
    uph: true,
    separation: true,
  },
  {
    key: "absent",
    label: "Absent 5+ days without notice (deemed resigned)",
    legal: "Mangkir 5 hari berturut-turut",
    up: 0,
    upmk: 0,
    uph: true,
    separation: true,
  },
  {
    key: "efficiency-loss",
    label: "Efficiency due to losses",
    legal: "Efisiensi karena perusahaan mengalami kerugian",
    up: 0.5,
    upmk: 1,
    uph: true,
    separation: false,
  },
  {
    key: "efficiency-prevent",
    label: "Efficiency to prevent losses",
    legal: "Efisiensi untuk mencegah kerugian",
    up: 1,
    upmk: 1,
    uph: true,
    separation: false,
  },
  {
    key: "merger",
    label: "Merger or consolidation",
    legal: "Penggabungan / peleburan perusahaan",
    up: 1,
    upmk: 1,
    uph: true,
    separation: false,
  },
  {
    key: "retirement",
    label: "Retirement age",
    legal: "Memasuki usia pensiun",
    up: 1.75,
    upmk: 1,
    uph: true,
    separation: false,
  },
  {
    key: "long-illness",
    label: "Prolonged illness or work accident over 12 months",
    legal: "Sakit berkepanjangan > 12 bulan",
    up: 2,
    upmk: 1,
    uph: true,
    separation: false,
  },
  {
    key: "death",
    label: "Death of the employee",
    legal: "Pekerja meninggal dunia",
    up: 2,
    upmk: 1,
    uph: true,
    separation: false,
  },
];

export const reasonByKey = (key: string) =>
  TERMINATION_REASONS.find((r) => r.key === key) ?? TERMINATION_REASONS[0]!;

/** UP months by completed years of service. */
export function upMonths(years: number): number {
  if (years < 1) return 1;
  return Math.min(9, Math.floor(years) + 1);
}

/** UPMK months by completed years of service. */
export function upmkMonths(years: number): number {
  if (years < 3) return 0;
  if (years >= 24) return 10;
  return Math.min(8, 2 + Math.floor((years - 3) / 3));
}

/** Final income tax on severance (PP 68/2009), progressive. */
export function severanceTax(gross: number): number {
  const brackets: [number, number][] = [
    [50_000_000, 0],
    [100_000_000, 0.05],
    [500_000_000, 0.15],
    [Infinity, 0.25],
  ];
  let prev = 0;
  let tax = 0;
  for (const [cap, rate] of brackets) {
    if (gross <= prev) break;
    tax += (Math.min(gross, cap) - prev) * rate;
    prev = cap;
  }
  return Math.round(tax);
}

export interface SeveranceInput {
  monthlyWage: number;
  joinDate: string;
  lastDay: string;
  reasonKey: string;
  /** Unused annual leave days. */
  leaveBalance: number;
  /** For PKWT compensation: start of the current contract. */
  contractStart?: string | null;
  /** Apprentices (peserta magang) aren't workers: no severance or PKWT compensation. */
  apprentice?: boolean;
}

export interface SeveranceLine {
  key: "up" | "upmk" | "uph" | "separation" | "pkwt" | "tax";
  label: string;
  basis: string;
  amount: number;
}

export interface SeveranceResult {
  reason: TerminationReason;
  serviceYears: number;
  serviceLabel: string;
  lines: SeveranceLine[];
  gross: number;
  tax: number;
  net: number;
}

function monthsBetween(a: string, b: string) {
  const [ay, am, ad] = a.split("-").map(Number);
  const [by, bm, bd] = b.split("-").map(Number);
  let m = (by! - ay!) * 12 + (bm! - am!);
  if (bd! < ad!) m -= 1;
  return Math.max(0, m);
}

const fmt = (n: number) => new Intl.NumberFormat("id-ID").format(Math.round(n));

export function calculateSeverance(input: SeveranceInput): SeveranceResult {
  const reason = reasonByKey(input.reasonKey);
  const months = monthsBetween(input.joinDate, input.lastDay);
  const years = months / 12;
  const y = Math.floor(years);
  const serviceLabel = `${y} yr ${months % 12} mo`;
  const w = input.monthlyWage;
  const lines: SeveranceLine[] = [];
  if (input.apprentice)
    return { reason, serviceYears: years, serviceLabel, lines, gross: 0, tax: 0, net: 0 };

  if (reason.up > 0) {
    const m = upMonths(years);
    lines.push({
      key: "up",
      label: "Severance pay (UP)",
      basis: `${m} months × ${reason.up} × Rp ${fmt(w)}`,
      amount: m * reason.up * w,
    });
  }
  if (reason.upmk > 0) {
    const m = upmkMonths(years);
    if (m > 0)
      lines.push({
        key: "upmk",
        label: "Long-service pay (UPMK)",
        basis: `${m} months × ${reason.upmk} × Rp ${fmt(w)}`,
        amount: m * reason.upmk * w,
      });
  }
  if (reason.uph && input.leaveBalance > 0) {
    const daily = w / 25;
    lines.push({
      key: "uph",
      label: "Compensation of rights (UPH), unused leave",
      basis: `${input.leaveBalance} days × Rp ${fmt(daily)}`,
      amount: Math.round(input.leaveBalance * daily),
    });
  }
  if (reason.separation && years >= 3) {
    const m = years >= 10 ? 2 : 1;
    lines.push({
      key: "separation",
      label: "Separation pay (uang pisah)",
      basis: `${m} month${m > 1 ? "s" : ""} per company regulation`,
      amount: m * w,
    });
  }
  if (reason.pkwtCompensation) {
    const start = input.contractStart ?? input.joinDate;
    const cm = Math.min(12, Math.max(1, monthsBetween(start, input.lastDay)));
    lines.push({
      key: "pkwt",
      label: "PKWT compensation",
      basis: `${cm}/12 × Rp ${fmt(w)}`,
      amount: Math.round((cm / 12) * w),
    });
  }
  const gross = lines.reduce((s, l) => s + l.amount, 0);
  const taxable = lines
    .filter((l) => l.key === "up" || l.key === "upmk" || l.key === "separation" || l.key === "pkwt")
    .reduce((s, l) => s + l.amount, 0);
  const tax = severanceTax(taxable);
  return { reason, serviceYears: years, serviceLabel, lines, gross, tax, net: gross - tax };
}
