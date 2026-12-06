/**
 * Finance policies: reimbursement benefits with yearly limits by job level,
 * cash advance categories, and loan policies.
 */

export type ReimbursementCategory =
  "Medical" | "Optical" | "Dental" | "Transport" | "Phone" | "Business trip";

export interface ReimbursementPolicy {
  id: string;
  name: string;
  category: ReimbursementCategory;
  description: string;
  /** Yearly limit per job level id; null = not eligible. Ignored when `unlimited`. */
  limits: Record<string, number | null>;
  unlimited: boolean;
  /** Cap on a single claim, if any. */
  maxPerRequest: number | null;
  taxable: boolean;
  requiresReceipt: boolean;
  paidVia: "Payroll";
  merchants: string[];
}

const L = (v: (number | null)[]): Record<string, number | null> =>
  Object.fromEntries(v.map((x, i) => [`lv-${i + 1}`, x]));

export const reimbursementPolicies: ReimbursementPolicy[] = [
  {
    id: "rp-medical",
    name: "Medical outpatient",
    category: "Medical",
    description:
      "Doctor visits, lab tests and prescribed medicine for the employee and registered family members.",
    limits: L([
      15_000_000, 12_000_000, 10_000_000, 8_000_000, 6_000_000, 5_000_000, 4_000_000, 3_000_000,
      3_000_000,
    ]),
    unlimited: false,
    maxPerRequest: null,
    taxable: false,
    requiresReceipt: true,
    paidVia: "Payroll",
    merchants: [
      "Klinik Pratama Sehat Bersama",
      "RS Hermina Daan Mogot",
      "Apotek K-24 Cengkareng",
      "RS Siloam Lippo Village",
      "Klinik Kimia Farma Cikupa",
      "RS Mitra Keluarga Cikarang",
      "Laboratorium Prodia Kelapa Gading",
    ],
  },
  {
    id: "rp-optical",
    name: "Optical",
    category: "Optical",
    description: "Eyeglass frames and lenses or contact lenses with an optometrist prescription.",
    limits: L([
      3_000_000, 3_000_000, 3_000_000, 2_500_000, 2_500_000, 2_000_000, 2_000_000, 1_500_000,
      1_500_000,
    ]),
    unlimited: false,
    maxPerRequest: null,
    taxable: false,
    requiresReceipt: true,
    paidVia: "Payroll",
    merchants: [
      "Optik Melawai Central Park",
      "Optik Tunggal Puri Indah",
      "Optik Seis Supermal Karawaci",
      "Optik International Cikarang",
    ],
  },
  {
    id: "rp-dental",
    name: "Dental",
    category: "Dental",
    description:
      "Dental check-ups, fillings, scaling and extractions. Cosmetic treatment is excluded.",
    limits: L([
      5_000_000, 5_000_000, 5_000_000, 3_500_000, 3_500_000, 2_500_000, 2_500_000, 2_500_000,
      2_500_000,
    ]),
    unlimited: false,
    maxPerRequest: null,
    taxable: false,
    requiresReceipt: true,
    paidVia: "Payroll",
    merchants: [
      "Klinik Gigi Audy Dental",
      "Dental One Puri",
      "Klinik Gigi Smile Citra Raya",
      "Rumah Sakit Gigi dan Mulut Trisakti",
    ],
  },
  {
    id: "rp-transport",
    name: "Transport and fuel",
    category: "Transport",
    description: "Fuel, tolls and parking for work travel within Jabodetabek.",
    limits: L([
      18_000_000,
      18_000_000,
      12_000_000,
      9_000_000,
      7_200_000,
      4_800_000,
      3_600_000,
      null,
      null,
    ]),
    unlimited: false,
    maxPerRequest: 2_500_000,
    taxable: false,
    requiresReceipt: true,
    paidVia: "Payroll",
    merchants: [
      "SPBU Pertamina 34-11702",
      "Shell Daan Mogot",
      "Jasa Marga e-Toll",
      "SPBU Pertamina 34-15710",
      "Parkir Mal Taman Anggrek",
    ],
  },
  {
    id: "rp-phone",
    name: "Phone and internet",
    category: "Phone",
    description: "Mobile data and phone bills for staff without a communication allowance.",
    limits: L([null, null, null, null, null, 2_400_000, 1_800_000, 1_200_000, null]),
    unlimited: false,
    maxPerRequest: 300_000,
    taxable: false,
    requiresReceipt: true,
    paidVia: "Payroll",
    merchants: ["Telkomsel", "XL Axiata", "Indosat Ooredoo", "IndiHome"],
  },
  {
    id: "rp-trip",
    name: "Business trip",
    category: "Business trip",
    description:
      "Tickets, hotels and meals on approved out-of-town business trips not covered by a cash advance.",
    limits: L([null, null, null, null, null, null, null, null, null]),
    unlimited: true,
    maxPerRequest: 10_000_000,
    taxable: false,
    requiresReceipt: true,
    paidVia: "Payroll",
    merchants: [
      "Garuda Indonesia",
      "Traveloka",
      "Hotel Santika Surabaya",
      "KAI Access",
      "Hotel Aston Semarang",
      "Citilink",
    ],
  },
];

export const reimbursementPolicyById = (id: string) =>
  reimbursementPolicies.find((p) => p.id === id);

export function policyLimit(p: ReimbursementPolicy, levelId: string): number | null {
  if (p.unlimited) return Infinity;
  return p.limits[levelId] ?? null;
}

export const CASH_ADVANCE_CATEGORIES = [
  "Business trip",
  "Trade show",
  "Material sourcing",
  "Customer visit",
  "Operational",
] as const;
export type CashAdvanceCategory = (typeof CASH_ADVANCE_CATEGORIES)[number];

/** Days after the date of use by which the settlement is due. */
export const SETTLEMENT_DUE_DAYS: Record<CashAdvanceCategory, number> = {
  "Business trip": 7,
  "Trade show": 14,
  "Material sourcing": 5,
  "Customer visit": 7,
  Operational: 5,
};

export const EXPENSE_LINE_TYPES = [
  "Transport",
  "Accommodation",
  "Meals",
  "Materials and supplies",
  "Booth and exhibition",
  "Entertainment",
  "Other",
] as const;

export interface LoanPolicy {
  id: string;
  name: string;
  description: string;
  maxAmount: number;
  minTenor: number;
  maxTenor: number;
  interestType: "None" | "Flat";
  /** Annual flat rate (%). */
  annualRate: number;
  minTenureMonths: number;
}

export const loanPolicies: LoanPolicy[] = [
  {
    id: "lp-employee",
    name: "Employee loan",
    description: "Interest-free loan for personal needs, repaid through payroll.",
    maxAmount: 10_000_000,
    minTenor: 3,
    maxTenor: 24,
    interestType: "None",
    annualRate: 0,
    minTenureMonths: 6,
  },
  {
    id: "lp-emergency",
    name: "Emergency loan",
    description: "Fast interest-free loan for medical or family emergencies.",
    maxAmount: 3_000_000,
    minTenor: 1,
    maxTenor: 6,
    interestType: "None",
    annualRate: 0,
    minTenureMonths: 0,
  },
  {
    id: "lp-vehicle",
    name: "Vehicle loan",
    description: "Motorcycle or car down payment for staff with at least 2 years of service.",
    maxAmount: 30_000_000,
    minTenor: 12,
    maxTenor: 36,
    interestType: "Flat",
    annualRate: 3,
    minTenureMonths: 24,
  },
];

export const loanPolicyById = (id: string) => loanPolicies.find((p) => p.id === id);

/** Installments may not exceed this share of basic salary. */
export const MAX_INSTALLMENT_SHARE = 0.3;
