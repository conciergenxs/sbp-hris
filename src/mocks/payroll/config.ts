/**
 * Payroll component master and company payroll settings. The built-in
 * components are what the engine calculates; HR can change their amounts
 * and switch the optional ones off, and add simple custom components.
 */
import { entities, levelById } from "@/mocks/data/company";
import type { Employee } from "@/mocks/data/employees";

export type ComponentType = "Allowance" | "Deduction" | "Benefit";
export type ComponentBasis = "Fixed" | "Daily" | "Variable" | "Formula" | "One-time";

/** How a custom component is paid. Built-ins describe themselves through `rule`. */
export type ComponentMethod = "fixed" | "daily" | "level" | "percent" | "one-time";

export interface PayrollComponent {
  id: string;
  code: string;
  name: string;
  type: ComponentType;
  basis: ComponentBasis;
  /** Plain-language rule shown in the component list. */
  rule: string;
  /** Amount for flat or daily components; null when it's a formula or table. */
  amount: number | null;
  taxable: boolean;
  /** Part of the BPJS wage base. */
  bpjsBase: boolean;
  /** Prorated for joiners and leavers. */
  prorate: boolean;
  /** Built-ins can be edited, not deleted. Statutory ones can't be switched off. */
  builtIn: boolean;
  statutory: boolean;
  active: boolean;
  /** Custom components only: job level ids it applies to (empty = everyone). */
  levelIds?: string[];
  /** Custom components only: how it's paid (fixed when missing). */
  method?: ComponentMethod;
  /** method "level": amount per job level id. */
  levelAmounts?: Record<string, number>;
  /** method "percent": share of basic salary, e.g. 5 for 5%. */
  percent?: number;
  glAccount: string;
  createdAt?: string;
}

/** Position allowance by job level (monthly, fixed, prorated). */
export const POSITION_ALLOWANCE: Record<string, number> = {
  "lv-1": 10_000_000,
  "lv-2": 7_500_000,
  "lv-3": 5_000_000,
  "lv-4": 3_000_000,
  "lv-5": 1_500_000,
  "lv-6": 750_000,
  "lv-7": 0,
  "lv-8": 0,
  "lv-9": 0,
};

/** Communication allowance by job level (monthly, fixed). */
export const COMMUNICATION_ALLOWANCE: Record<string, number> = {
  "lv-1": 1_500_000,
  "lv-2": 1_000_000,
  "lv-3": 750_000,
  "lv-4": 500_000,
  "lv-5": 300_000,
};

/** Field-facing roles that also get a communication allowance. */
export const COMMUNICATION_ROLES = new Set([
  "pos-sales-exec",
  "pos-ecom-spec",
  "pos-live",
  "pos-dispatch",
]);

export const components: PayrollComponent[] = [
  {
    id: "cmp-basic",
    code: "BASIC",
    name: "Basic salary",
    type: "Allowance",
    basis: "Fixed",
    rule: "From the employee's salary record",
    amount: null,
    taxable: true,
    bpjsBase: true,
    prorate: true,
    builtIn: true,
    statutory: true,
    active: true,
    glAccount: "6101",
  },
  {
    id: "cmp-position",
    code: "POS",
    name: "Position allowance",
    type: "Allowance",
    basis: "Fixed",
    rule: "By job level, Assistant Manager and above plus Senior Staff",
    amount: null,
    taxable: true,
    bpjsBase: true,
    prorate: true,
    builtIn: true,
    statutory: false,
    active: true,
    glAccount: "6102",
  },
  {
    id: "cmp-comm",
    code: "COMM",
    name: "Communication allowance",
    type: "Allowance",
    basis: "Fixed",
    rule: "By job level for Supervisor and above, plus field sales roles at Rp 300.000",
    amount: null,
    taxable: true,
    bpjsBase: false,
    prorate: true,
    builtIn: true,
    statutory: false,
    active: true,
    glAccount: "6102",
  },
  {
    id: "cmp-meal",
    code: "MEAL",
    name: "Meal allowance",
    type: "Allowance",
    basis: "Daily",
    rule: "Per day present, Senior Staff and below",
    amount: 25_000,
    taxable: true,
    bpjsBase: false,
    prorate: false,
    builtIn: true,
    statutory: false,
    active: true,
    glAccount: "6102",
  },
  {
    id: "cmp-transport",
    code: "TRANS",
    name: "Transport allowance",
    type: "Allowance",
    basis: "Daily",
    rule: "Per day present, Senior Staff and below",
    amount: 20_000,
    taxable: true,
    bpjsBase: false,
    prorate: false,
    builtIn: true,
    statutory: false,
    active: true,
    glAccount: "6102",
  },
  {
    id: "cmp-incentive",
    code: "ATT",
    name: "Attendance incentive",
    type: "Allowance",
    basis: "Formula",
    rule: "Paid in full months with no absence and no late arrival, Junior Staff and Operators",
    amount: 300_000,
    taxable: true,
    bpjsBase: false,
    prorate: false,
    builtIn: true,
    statutory: false,
    active: true,
    glAccount: "6102",
  },
  {
    id: "cmp-ot",
    code: "OT",
    name: "Overtime",
    type: "Allowance",
    basis: "Variable",
    rule: "Approved overtime × 1/173 of monthly wage × statutory multiplier",
    amount: null,
    taxable: true,
    bpjsBase: false,
    prorate: false,
    builtIn: true,
    statutory: true,
    active: true,
    glAccount: "6103",
  },
  {
    id: "cmp-bonus",
    code: "BONUS",
    name: "Bonus and incentives",
    type: "Allowance",
    basis: "One-time",
    rule: "Entered per run as an adjustment",
    amount: null,
    taxable: true,
    bpjsBase: false,
    prorate: false,
    builtIn: true,
    statutory: false,
    active: true,
    glAccount: "6105",
  },
  {
    id: "cmp-reimb",
    code: "REIMB",
    name: "Reimbursement",
    type: "Allowance",
    basis: "Variable",
    rule: "Approved claims from Finance, paid with the next run",
    amount: null,
    taxable: false,
    bpjsBase: false,
    prorate: false,
    builtIn: true,
    statutory: false,
    active: true,
    glAccount: "6106",
  },
  {
    id: "cmp-absence",
    code: "ABS",
    name: "Unpaid absence",
    type: "Deduction",
    basis: "Formula",
    rule: "Basic salary ÷ scheduled working days × days absent without leave",
    amount: null,
    taxable: true,
    bpjsBase: false,
    prorate: false,
    builtIn: true,
    statutory: false,
    active: true,
    glAccount: "6101",
  },
  {
    id: "cmp-loan",
    code: "LOAN",
    name: "Loan installment",
    type: "Deduction",
    basis: "Variable",
    rule: "Monthly installment from Finance > Loans",
    amount: null,
    taxable: false,
    bpjsBase: false,
    prorate: false,
    builtIn: true,
    statutory: false,
    active: true,
    glAccount: "1105",
  },
  {
    id: "cmp-jht-ee",
    code: "JHT_EE",
    name: "BPJS JHT (employee 2%)",
    type: "Deduction",
    basis: "Formula",
    rule: "2% of basic + position allowance",
    amount: null,
    taxable: false,
    bpjsBase: false,
    prorate: false,
    builtIn: true,
    statutory: true,
    active: true,
    glAccount: "2104",
  },
  {
    id: "cmp-jp-ee",
    code: "JP_EE",
    name: "BPJS JP (employee 1%)",
    type: "Deduction",
    basis: "Formula",
    rule: "1% of wage up to the JP wage cap",
    amount: null,
    taxable: false,
    bpjsBase: false,
    prorate: false,
    builtIn: true,
    statutory: true,
    active: true,
    glAccount: "2104",
  },
  {
    id: "cmp-kes-ee",
    code: "KES_EE",
    name: "BPJS Kesehatan (employee 1%)",
    type: "Deduction",
    basis: "Formula",
    rule: "1% of wage up to Rp 12.000.000",
    amount: null,
    taxable: false,
    bpjsBase: false,
    prorate: false,
    builtIn: true,
    statutory: true,
    active: true,
    glAccount: "2104",
  },
  {
    id: "cmp-pph21",
    code: "PPH21",
    name: "PPh 21",
    type: "Deduction",
    basis: "Formula",
    rule: "TER monthly; annual Pasal 17 reconciliation in December and in a leaver's last month",
    amount: null,
    taxable: false,
    bpjsBase: false,
    prorate: false,
    builtIn: true,
    statutory: true,
    active: true,
    glAccount: "2103",
  },
  {
    id: "cmp-jht-co",
    code: "JHT_CO",
    name: "BPJS JHT (company 3.7%)",
    type: "Benefit",
    basis: "Formula",
    rule: "3.7% of basic + position allowance",
    amount: null,
    taxable: false,
    bpjsBase: false,
    prorate: false,
    builtIn: true,
    statutory: true,
    active: true,
    glAccount: "6104",
  },
  {
    id: "cmp-jp-co",
    code: "JP_CO",
    name: "BPJS JP (company 2%)",
    type: "Benefit",
    basis: "Formula",
    rule: "2% of wage up to the JP wage cap",
    amount: null,
    taxable: false,
    bpjsBase: false,
    prorate: false,
    builtIn: true,
    statutory: true,
    active: true,
    glAccount: "6104",
  },
  {
    id: "cmp-jkk",
    code: "JKK",
    name: "BPJS JKK",
    type: "Benefit",
    basis: "Formula",
    rule: "Company risk rate (0.54% head office, 0.89% factories)",
    amount: null,
    taxable: true,
    bpjsBase: false,
    prorate: false,
    builtIn: true,
    statutory: true,
    active: true,
    glAccount: "6104",
  },
  {
    id: "cmp-jkm",
    code: "JKM",
    name: "BPJS JKM (0.3%)",
    type: "Benefit",
    basis: "Formula",
    rule: "0.3% of basic + position allowance",
    amount: null,
    taxable: true,
    bpjsBase: false,
    prorate: false,
    builtIn: true,
    statutory: true,
    active: true,
    glAccount: "6104",
  },
  {
    id: "cmp-kes-co",
    code: "KES_CO",
    name: "BPJS Kesehatan (company 4%)",
    type: "Benefit",
    basis: "Formula",
    rule: "4% of wage up to Rp 12.000.000",
    amount: null,
    taxable: true,
    bpjsBase: false,
    prorate: false,
    builtIn: true,
    statutory: true,
    active: true,
    glAccount: "6104",
  },
];

export const componentById = (id: string) => components.find((c) => c.id === id);

export function componentActive(id: string): boolean {
  return componentById(id)?.active ?? false;
}

export function componentAmount(id: string, fallback: number): number {
  return componentById(id)?.amount ?? fallback;
}

/** Whether a custom component applies to this employee. */
export function customApplies(c: PayrollComponent, e: Employee): boolean {
  if (c.method === "level") return (c.levelAmounts?.[e.levelId] ?? 0) > 0;
  return !c.levelIds?.length || c.levelIds.includes(e.levelId);
}

export function rankOf(e: Employee): number {
  return levelById(e.levelId)?.rank ?? 9;
}

/** Company payroll accounts at BCA, used for the KlikBCA Bisnis bulk transfer file. */
export const COMPANY_BANK: Record<
  string,
  { bank: string; account: string; corporateId: string; companyCode: string }
> = {
  "ent-sbp": {
    bank: "BCA",
    account: "5270318899",
    corporateId: "SBPGROUP01",
    companyCode: "SBP01",
  },
  "ent-bka": {
    bank: "BCA",
    account: "5270442107",
    corporateId: "SBPGROUP01",
    companyCode: "BHJ01",
  },
  "ent-bdn": {
    bank: "BCA",
    account: "5270556231",
    corporateId: "SBPGROUP01",
    companyCode: "MAI01",
  },
  "ent-btg": {
    bank: "BCA",
    account: "5270671893",
    corporateId: "SBPGROUP01",
    companyCode: "BTP01",
  },
};

/** Bank codes for interbank transfer lines in the bulk file. */
export const BANK_CODES: Record<string, string> = {
  BCA: "014",
  Mandiri: "008",
  BRI: "002",
  BNI: "009",
};

/**
 * Group-wide payroll rules. Payday is per company (`Entity.payrollDate`,
 * edited in Settings › Company); everything else applies to every run.
 * Attendance, overtime and salary all use the calendar month, so one period
 * covers every input.
 */
export const PAYROLL_SETTINGS = {
  period: "1st to the last day of the month",
  prorate: "Calendar days",
  taxMethod: "Gross (employee bears PPh 21)",
};

export const ENTITY_IDS = entities.map((e) => e.id);
