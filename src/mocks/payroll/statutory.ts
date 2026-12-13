/**
 * Indonesian statutory payroll parameters: PTKP, PPh 21 TER tables, the
 * Pasal 17 progressive brackets, BPJS rates and caps, THR rules and Idul
 * Fitri dates.
 *
 * Everything the payroll engine needs from regulation lives in this one
 * file so it can be checked and updated in one place. Each block names its
 * legal source. Values tagged [GK] come from general knowledge of the
 * 2024–2026 rules rather than a Talenta help article: verify them against
 * the current regulation before go-live.
 */

import type { Ptkp } from "@/mocks/data/employees";

// ── PTKP (Penghasilan Tidak Kena Pajak), per year ──────────────────────────
// PMK 101/PMK.010/2016, unchanged since. [GK]
// TK = not married, K = married; the digit is dependants (max 3).
// Base 54,000,000 + 4,500,000 if married + 4,500,000 per dependant.
export const PTKP_ANNUAL: Record<Ptkp, number> = {
  "TK/0": 54_000_000,
  "TK/1": 58_500_000,
  "TK/2": 63_000_000,
  "TK/3": 67_500_000,
  "K/0": 58_500_000,
  "K/1": 63_000_000,
  "K/2": 67_500_000,
  "K/3": 72_000_000,
};

// ── PPh 21 TER (Tarif Efektif Rata-rata), monthly ──────────────────────────
// PP 58/2023 and PMK 168/2023, in force since 1 January 2024. [GK]
// Category by PTKP status:
//   A = TK/0, TK/1, K/0
//   B = TK/2, TK/3, K/1, K/2
//   C = K/3
// Monthly PPh 21 (January–November) = TER rate × monthly gross income,
// rounded down to the rupiah (DJP method since 23 Feb 2024).
export type TerCategory = "A" | "B" | "C";

export const TER_CATEGORY: Record<Ptkp, TerCategory> = {
  "TK/0": "A",
  "TK/1": "A",
  "K/0": "A",
  "TK/2": "B",
  "TK/3": "B",
  "K/1": "B",
  "K/2": "B",
  "K/3": "C",
};

/** [upper bound of monthly gross (inclusive), rate %]. The last row has no upper bound. */
type TerRow = [number, number];

export const TER_TABLE: Record<TerCategory, TerRow[]> = {
  A: [
    [5_400_000, 0],
    [5_650_000, 0.25],
    [5_950_000, 0.5],
    [6_300_000, 0.75],
    [6_750_000, 1],
    [7_500_000, 1.25],
    [8_550_000, 1.5],
    [9_650_000, 1.75],
    [10_050_000, 2],
    [10_350_000, 2.25],
    [10_700_000, 2.5],
    [11_050_000, 3],
    [11_600_000, 3.5],
    [12_500_000, 4],
    [13_750_000, 5],
    [15_100_000, 6],
    [16_950_000, 7],
    [19_750_000, 8],
    [24_150_000, 9],
    [26_450_000, 10],
    [28_000_000, 11],
    [30_050_000, 12],
    [32_400_000, 13],
    [35_400_000, 14],
    [39_100_000, 15],
    [43_850_000, 16],
    [47_800_000, 17],
    [51_400_000, 18],
    [56_300_000, 19],
    [62_200_000, 20],
    [68_600_000, 21],
    [77_500_000, 22],
    [89_000_000, 23],
    [103_000_000, 24],
    [125_000_000, 25],
    [157_000_000, 26],
    [206_000_000, 27],
    [337_000_000, 28],
    [454_000_000, 29],
    [550_000_000, 30],
    [695_000_000, 31],
    [910_000_000, 32],
    [1_400_000_000, 33],
    [Infinity, 34],
  ],
  B: [
    [6_200_000, 0],
    [6_500_000, 0.25],
    [6_850_000, 0.5],
    [7_300_000, 0.75],
    [9_200_000, 1],
    [10_750_000, 1.5],
    [11_250_000, 2],
    [11_600_000, 2.5],
    [12_600_000, 3],
    [13_600_000, 4],
    [14_950_000, 5],
    [16_400_000, 6],
    [18_450_000, 7],
    [21_850_000, 8],
    [26_000_000, 9],
    [27_700_000, 10],
    [29_350_000, 11],
    [31_450_000, 12],
    [33_950_000, 13],
    [37_100_000, 14],
    [41_100_000, 15],
    [45_800_000, 16],
    [49_500_000, 17],
    [53_800_000, 18],
    [58_500_000, 19],
    [64_000_000, 20],
    [71_000_000, 21],
    [80_000_000, 22],
    [93_000_000, 23],
    [109_000_000, 24],
    [129_000_000, 25],
    [163_000_000, 26],
    [211_000_000, 27],
    [374_000_000, 28],
    [459_000_000, 29],
    [555_000_000, 30],
    [704_000_000, 31],
    [957_000_000, 32],
    [1_405_000_000, 33],
    [Infinity, 34],
  ],
  C: [
    [6_600_000, 0],
    [6_950_000, 0.25],
    [7_350_000, 0.5],
    [7_800_000, 0.75],
    [8_850_000, 1],
    [9_800_000, 1.25],
    [10_950_000, 1.5],
    [11_200_000, 1.75],
    [12_050_000, 2],
    [12_950_000, 3],
    [14_150_000, 4],
    [15_550_000, 5],
    [17_050_000, 6],
    [19_500_000, 7],
    [22_700_000, 8],
    [26_600_000, 9],
    [28_100_000, 10],
    [30_100_000, 11],
    [32_600_000, 12],
    [35_400_000, 13],
    [38_900_000, 14],
    [43_000_000, 15],
    [47_400_000, 16],
    [51_200_000, 17],
    [55_800_000, 18],
    [60_400_000, 19],
    [66_700_000, 20],
    [74_500_000, 21],
    [83_200_000, 22],
    [95_600_000, 23],
    [110_000_000, 24],
    [134_000_000, 25],
    [169_000_000, 26],
    [221_000_000, 27],
    [390_000_000, 28],
    [463_000_000, 29],
    [561_000_000, 30],
    [709_000_000, 31],
    [965_000_000, 32],
    [1_419_000_000, 33],
    [Infinity, 34],
  ],
};

export function terRate(category: TerCategory, monthlyGross: number): number {
  for (const [upTo, rate] of TER_TABLE[category]) if (monthlyGross <= upTo) return rate;
  return 34;
}

// ── Annual reconciliation (December, or a leaver's last month) ─────────────
// UU PPh Pasal 17 as amended by UU HPP 7/2021. [GK]
// Annual gross − biaya jabatan − employee JHT/JP = neto; neto − PTKP = PKP
// (rounded down to the thousand); PPh = progressive brackets below.
// December PPh 21 = annual PPh − PPh withheld January–November (can be
// negative: the excess is refunded through December pay).
export const PASAL17_BRACKETS: { upTo: number; rate: number }[] = [
  { upTo: 60_000_000, rate: 5 },
  { upTo: 250_000_000, rate: 15 },
  { upTo: 500_000_000, rate: 25 },
  { upTo: 5_000_000_000, rate: 30 },
  { upTo: Infinity, rate: 35 },
];

/** Biaya jabatan (occupational expense): 5% of gross, max Rp500,000 a month / Rp6,000,000 a year. PMK 250/2008. [GK] */
export const BIAYA_JABATAN = { rate: 5, monthlyCap: 500_000, annualCap: 6_000_000 };

export function pasal17Tax(pkp: number): number {
  let remaining = Math.max(0, pkp);
  let lower = 0;
  let tax = 0;
  for (const b of PASAL17_BRACKETS) {
    if (remaining <= 0) break;
    const slice = Math.min(remaining, b.upTo - lower);
    tax += (slice * b.rate) / 100;
    remaining -= slice;
    lower = b.upTo;
  }
  return Math.floor(tax);
}

// ── BPJS Ketenagakerjaan ───────────────────────────────────────────────────
// PP 46/2015 (JHT), PP 45/2015 (JP), PP 44/2015 as amended by PP 82/2019 (JKK, JKM).
// JKK rate depends on the workplace risk group and is set per company NPP:
// see `jkkRate` on each entity in src/mocks/data/company.ts.
export const BPJS_TK = {
  /** Jaminan Hari Tua, % of wage. No wage cap. */
  jht: { company: 3.7, employee: 2 },
  /** Jaminan Pensiun, % of wage up to the JP wage cap below. */
  jp: { company: 2, employee: 1 },
  /** Jaminan Kematian, % of wage, company only. */
  jkm: { company: 0.3 },
};

/**
 * JP wage cap, adjusted every March by BPJS Ketenagakerjaan in line with GDP
 * growth. Add a row when the new cap is published. [GK]
 * Effective month (`YYYY-MM`) → cap.
 */
export const JP_WAGE_CAP: [string, number][] = [
  ["2023-03", 9_559_600],
  ["2024-03", 10_042_300],
  ["2025-03", 10_547_400],
];

export function jpWageCap(month: string): number {
  let cap = JP_WAGE_CAP[0]![1];
  for (const [from, value] of JP_WAGE_CAP) if (month >= from) cap = value;
  return cap;
}

// ── BPJS Kesehatan ─────────────────────────────────────────────────────────
// Perpres 82/2018 as amended by Perpres 64/2020. [GK]
// 5% of wage: 4% company, 1% employee. Wage floor is the UMK of the work
// location, cap Rp12,000,000. Covers the employee, spouse and up to 3
// children; extra family members cost +1% each (not used by SBP).
export const BPJS_KES = { company: 4, employee: 1, wageCap: 12_000_000 };

// ── PPh 21 monthly taxable gross under TER ─────────────────────────────────
// Monthly gross = taxable cash earnings + JKK + JKM + BPJS Kesehatan paid by
// the company. Company JHT/JP are not added; employee JHT/JP are not
// deducted monthly (they reduce neto in the annual reconciliation). [GK]
export const TAXABLE_EMPLOYER_BENEFITS = ["JKK", "JKM", "BPJS_KES_CO"] as const;

// ── Overtime ───────────────────────────────────────────────────────────────
// PP 35/2021 art. 31–32. Hourly rate = 1/173 × monthly wage (basic + fixed
// allowances). Workday: first hour 1.5×, next hours 2×. Rest day (5-day
// week): hours 1–8 2×, hour 9 3×, hours 10–11 4×. [GK]
export const OVERTIME = {
  hourlyDivisor: 173,
  workdayFirstHour: 1.5,
  workdayNextHours: 2,
  restDayFirst8: 2,
  restDayNinth: 3,
  restDayAfter: 4,
};

// ── THR (Tunjangan Hari Raya) ──────────────────────────────────────────────
// Permenaker 6/2016. [GK]
// ≥ 12 months of service: 1 × monthly wage (basic + fixed allowances).
// 1 to < 12 months: months of service ÷ 12 × monthly wage.
// < 1 month: not entitled. Paid no later than 7 days before the holiday.
export const THR = { fullAfterMonths: 12, minMonths: 1, payDaysBefore: 7 };

/**
 * Idul Fitri (1 Syawal) dates as set by the government's joint decree
 * (SKB 3 Menteri). Future years are the published estimates; confirm each
 * year when the decree is issued.
 */
export const IDUL_FITRI: { hijriYear: number; date: string }[] = [
  { hijriYear: 1445, date: "2024-04-10" },
  { hijriYear: 1446, date: "2025-03-31" },
  { hijriYear: 1447, date: "2026-03-20" },
  { hijriYear: 1448, date: "2027-03-10" },
  { hijriYear: 1449, date: "2028-02-27" },
  { hijriYear: 1450, date: "2029-02-15" },
  { hijriYear: 1451, date: "2030-02-05" },
];

/**
 * THR follows each employee's own religious holiday (Permenaker 6/2016
 * Pasal 5): Idul Fitri for Islam, Natal for Christian and Catholic, Nyepi for
 * Hindu, Waisak for Buddhist, Imlek for Konghucu. Dates from the national
 * holiday decree; future years are estimates to confirm when it's issued. [GK]
 */
export type ThrKind = "idul-fitri" | "natal" | "nyepi" | "waisak" | "imlek";

export const THR_HOLIDAYS: {
  kind: ThrKind;
  label: string;
  religions: string[];
  dates: { year: string; date: string }[];
}[] = [
  {
    kind: "idul-fitri",
    label: "Idul Fitri",
    religions: ["Islam"],
    dates: IDUL_FITRI.map((h) => ({ year: `${h.hijriYear} H`, date: h.date })),
  },
  {
    kind: "natal",
    label: "Natal",
    religions: ["Christian", "Catholic"],
    dates: [2024, 2025, 2026, 2027, 2028].map((y) => ({ year: String(y), date: `${y}-12-25` })),
  },
  {
    kind: "nyepi",
    label: "Nyepi",
    religions: ["Hindu"],
    dates: [
      { year: "1946", date: "2024-03-11" },
      { year: "1947", date: "2025-03-29" },
      { year: "1948", date: "2026-03-19" },
      { year: "1949", date: "2027-03-08" },
    ],
  },
  {
    kind: "waisak",
    label: "Waisak",
    religions: ["Buddhist"],
    dates: [
      { year: "2568", date: "2024-05-23" },
      { year: "2569", date: "2025-05-12" },
      { year: "2570", date: "2026-05-31" },
      { year: "2571", date: "2027-05-20" },
    ],
  },
  {
    kind: "imlek",
    label: "Imlek",
    religions: ["Konghucu"],
    dates: [
      { year: "2575", date: "2024-02-10" },
      { year: "2576", date: "2025-01-29" },
      { year: "2577", date: "2026-02-17" },
      { year: "2578", date: "2027-02-06" },
    ],
  },
];

export const thrHoliday = (kind: ThrKind) => THR_HOLIDAYS.find((h) => h.kind === kind)!;

// ── Deadlines ──────────────────────────────────────────────────────────────
// PMK 81/2024: PPh 21 is paid by the 15th and reported by the 20th of the
// next month. BPJS contributions are due by the 10th of the next month. [GK]
export const DEADLINES = { pph21PayDay: 15, pph21ReportDay: 20, bpjsPayDay: 10 };

/** Kode objek pajak for regular monthly employee income (Pegawai Tetap), e-Bupot 21. [GK] */
export const TAX_OBJECT_CODE = "21-100-01";
