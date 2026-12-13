/**
 * Generated payroll documents: payslips, THR slips, 1721-A1 and the
 * KlikBCA Bisnis bulk transfer file.
 */
import { addMockFileDescriber, docPath, type MockFile } from "@/mocks/files";
import { monthLabel } from "@/mocks/dates";
import {
  branchById,
  departmentById,
  entityById,
  levelById,
  positionById,
  type Entity,
} from "@/mocks/data/company";
import { employeeById } from "@/mocks/data/employees";
import type { PdfSection } from "@/mocks/pdf";
import { ensureSnapshot, runById, type PayrollRun } from "@/mocks/payroll/store";
import { thrRunById, type ThrRun } from "@/mocks/payroll/thr";
import { computeA1 } from "@/mocks/payroll/compliance";
import { BANK_CODES, COMPANY_BANK } from "@/mocks/payroll/config";

const rp = (n: number) =>
  `${n < 0 ? "-" : ""}Rp ${new Intl.NumberFormat("id-ID").format(Math.abs(Math.round(n)))}`;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const d = (ymd: string) =>
  `${Number(ymd.slice(8, 10))} ${MONTHS[Number(ymd.slice(5, 7)) - 1]} ${ymd.slice(0, 4)}`;

function letterhead(ent: Entity): PdfSection {
  return { lines: [ent.address, `NPWP ${ent.npwp}, BPJS Ketenagakerjaan NPP ${ent.npp}`] };
}

export function payslipPath(run: Pick<PayrollRun, "id" | "calcVersion">, employeeId: string) {
  return docPath("payslip", `${run.id}~${employeeId}~v${run.calcVersion}`);
}

export function thrSlipPath(run: Pick<ThrRun, "id">, employeeId: string) {
  return docPath("thr-slip", `${run.id}~${employeeId}`);
}

export function a1Path(year: number, entityId: string, employeeId: string) {
  return docPath("1721-a1", `${year}~${entityId}~${employeeId}`);
}

function payslipDoc(runId: string, employeeId: string): MockFile | null {
  const run = runById(runId);
  if (!run) return null;
  const p = ensureSnapshot(run).find((x) => x.employeeId === employeeId);
  const e = employeeById(employeeId);
  if (!p || !e) return null;
  const ent = entityById(run.entityId)!;
  const lvl = levelById(e.levelId);
  const fmtLine = (l: { label: string; amount: number; note?: string }) =>
    `${l.label}: ${rp(l.amount)}${l.note ? `   (${l.note})` : ""}`;
  const b = (code: string) => p.benefits.find((x) => x.code === code)?.amount ?? 0;
  const a = p.attendance;
  return {
    kind: "pdf",
    title: `Payslip ${monthLabel(run.month)}`,
    subtitle: ent.legalName,
    sections: [
      letterhead(ent),
      {
        heading: "Employee",
        lines: [
          `${e.fullName} (${e.employeeId}), ${positionById(e.positionId)?.name}, ${departmentById(e.departmentId)?.name}`,
          `Job level ${lvl?.name} (${lvl?.grade}), ${branchById(e.branchId)?.name}, PTKP ${p.ptkp}, NPWP ${e.npwp}`,
          `Period ${d(run.cutoff.payrollFrom)} to ${d(run.cutoff.payrollTo)}, paid on ${d(run.paymentDate)}${p.proration ? `, prorated ${p.proration.daysEmployed}/${p.proration.daysInMonth} days` : ""}`,
        ],
      },
      {
        heading: "Earnings",
        lines: [...p.earnings.map(fmtLine), `Total earnings: ${rp(p.totals.earnings)}`],
      },
      {
        heading: "Deductions",
        lines: [...p.deductions.map(fmtLine), `Total deductions: ${rp(p.totals.deductions)}`],
      },
      {
        heading: `Take home pay: ${rp(p.totals.net)}`,
        lines: [`Transferred to ${e.bank.name} ${e.bank.accountNumber} (${e.bank.accountHolder})`],
      },
      {
        heading: "Company contributions (not deducted from your pay)",
        lines: [
          `JHT 3.7% ${rp(b("JHT_CO"))}, JP 2% ${rp(b("JP_CO"))}, JKK ${rp(b("JKK"))}, JKM ${rp(b("JKM"))}`,
          `BPJS Kesehatan 4% ${rp(b("KES_CO"))}. Total ${rp(p.totals.benefits)}`,
        ],
      },
      {
        heading: "Attendance and tax",
        lines: [
          `Scheduled ${a.scheduledDays} days, present ${a.presentDays}, leave ${a.leaveDays}, absent ${a.absentDays}, late ${a.lateCount}, overtime ${a.overtimeHours} h`,
          p.tax.method === "TER"
            ? `PPh 21 TER category ${p.tax.category}, ${p.tax.terRate}% of monthly gross ${rp(p.tax.monthlyGross)}`
            : `PPh 21 annual reconciliation: tax for the year ${rp(p.tax.annual!.annualTax)}, withheld Jan to ${MONTHS[Number(run.month.slice(5)) - 2] ?? "previous month"} ${rp(p.tax.annual!.withheldBefore)}`,
        ],
      },
    ],
  };
}

function thrSlipDoc(runId: string, employeeId: string): MockFile | null {
  const run = thrRunById(runId);
  const l = run?.lines?.find((x) => x.employeeId === employeeId);
  const e = employeeById(employeeId);
  if (!run || !l || !e) return null;
  const ent = entityById(run.entityId)!;
  return {
    kind: "pdf",
    title: `THR slip, ${run.name.replace(/^THR /, "")}`,
    subtitle: ent.legalName,
    sections: [
      letterhead(ent),
      {
        heading: "Employee",
        lines: [
          `${e.fullName} (${e.employeeId}), ${positionById(e.positionId)?.name}`,
          `Joined ${d(l.joinDate)}, ${l.serviceMonths} months of service on ${d(run.holiday)}`,
        ],
      },
      {
        heading: "Calculation",
        lines: [
          `Basic salary: ${rp(l.basic)}`,
          `Position allowance: ${rp(l.positionAllowance)}`,
          `Monthly wage: ${rp(l.wage)}`,
          `Entitlement: ${l.note}`,
          `THR: ${rp(l.amount)}`,
        ],
      },
      {
        heading: "Payment",
        lines: [
          `Paid on ${d(run.paymentDate)} to ${e.bank.name} ${e.bank.accountNumber} (${e.bank.accountHolder})`,
          "PPh 21 on THR is withheld together with this month's salary under the TER method.",
          "Per Permenaker 6/2016: 12 months or more of service = 1 month's wage; 1 to 12 months = prorated.",
        ],
      },
    ],
  };
}

function a1Doc(year: number, entityId: string, employeeId: string): MockFile | null {
  const a = computeA1(entityId, employeeId, year);
  const e = employeeById(employeeId);
  if (!a || !e) return null;
  const ent = entityById(entityId)!;
  return {
    kind: "pdf",
    title: `Form 1721-A1, tax year ${year}`,
    subtitle: `Bukti pemotongan PPh 21 bagi pegawai tetap. ${ent.legalName}`,
    sections: [
      {
        lines: [
          `Withholder NPWP ${ent.npwp}, ${ent.address}`,
          `Masa perolehan ${a.periodFrom.slice(5)} to ${a.periodTo.slice(5)} ${year} (${a.months} months)`,
        ],
      },
      {
        heading: "Employee",
        lines: [
          `${e.fullName}, NIK ${e.nik}, NPWP ${e.npwp}`,
          `${positionById(e.positionId)?.name}, PTKP status ${a.ptkp}`,
        ],
      },
      {
        heading: "Gross income",
        lines: [
          `1. Salary: ${rp(a.salary)}`,
          `2. Tax allowance: ${rp(0)}`,
          `3. Other allowances and overtime: ${rp(a.allowances + a.overtime)}`,
          `4. Honorarium: ${rp(0)}`,
          `5. Insurance paid by the employer (JKK, JKM, BPJS Kesehatan): ${rp(a.insurance)}`,
          `6. Benefits in kind: ${rp(0)}`,
          `7. Bonus, gratuity and THR: ${rp(a.bonusThr)}`,
          `8. Gross income (1 to 7): ${rp(a.gross)}`,
        ],
      },
      {
        heading: "Deductions",
        lines: [
          `9. Occupational expense (biaya jabatan): ${rp(a.biayaJabatan)}`,
          `10. Pension and JHT contributions: ${rp(a.pension)}`,
          `11. Total deductions: ${rp(a.biayaJabatan + a.pension)}`,
        ],
      },
      {
        heading: "Tax calculation",
        lines: [
          `12. Net income (8 - 11): ${rp(a.neto)}`,
          `13. Net income from a previous employer: ${rp(0)}`,
          `14. Annual net income: ${rp(a.neto)}`,
          `15. PTKP (${a.ptkp}): ${rp(a.ptkpAmount)}`,
          `16. Taxable income (PKP), rounded down: ${rp(a.pkp)}`,
          `17. PPh 21 on PKP (Pasal 17): ${rp(a.annualTax)}`,
          `18. PPh 21 withheld in this period: ${rp(a.withheld)}`,
          `19. PPh 21 due: ${rp(a.annualTax)}`,
        ],
      },
    ],
  };
}

addMockFileDescriber((path) => {
  const m = path.match(/^\/docs\/(payslip|thr-slip|1721-a1)\/(.+)$/);
  if (!m) return null;
  const parts = decodeURIComponent(m[2]!).split("~");
  if (m[1] === "payslip") return payslipDoc(parts[0]!, parts[1]!);
  if (m[1] === "thr-slip") return thrSlipDoc(parts[0]!, parts[1]!);
  return a1Doc(Number(parts[0]), parts[1]!, parts[2]!);
});

// ── KlikBCA Bisnis bulk transfer file ───────────────────────────────────

export interface TransferRow {
  employeeId: string;
  name: string;
  bank: string;
  account: string;
  amount: number;
}

export function bankFile(
  entityId: string,
  label: string,
  paymentDate: string,
  rows: TransferRow[],
  kind: "PAYROLL" | "THR",
): { filename: string; content: string; total: number; count: number } {
  const ent = entityById(entityId)!;
  const acct = COMPANY_BANK[entityId]!;
  const valid = rows.filter((r) => r.amount > 0);
  const total = valid.reduce((s, r) => s + r.amount, 0);
  const amt = (n: number) => `${Math.round(n)}.00`;
  const date = paymentDate.replace(/-/g, "");
  const remark = `${kind} ${label}`.toUpperCase().slice(0, 18);
  const lines = [
    [
      "H",
      acct.corporateId,
      acct.companyCode,
      acct.account,
      date,
      String(valid.length),
      amt(total),
      remark,
    ].join(","),
    ...valid.map((r, i) =>
      [
        "D",
        String(i + 1).padStart(5, "0"),
        r.account,
        BANK_CODES[r.bank] ?? "000",
        r.name
          .toUpperCase()
          .replace(/[^A-Z .]/g, "")
          .slice(0, 35),
        amt(r.amount),
        r.employeeId,
        remark,
        r.bank === "BCA" ? "BCA" : "BIFAST",
      ].join(","),
    ),
    ["T", String(valid.length), amt(total)].join(","),
  ];
  return {
    filename: `KlikBCA-${kind === "THR" ? "THR" : "Payroll"}-${ent.code}-${date}.csv`,
    content: lines.join("\r\n"),
    total,
    count: valid.length,
  };
}

export function runTransferRows(run: PayrollRun): TransferRow[] {
  return ensureSnapshot(run).map((p) => ({
    employeeId: p.employeeCode,
    name: p.bank.accountHolder,
    bank: p.bank.name,
    account: p.bank.accountNumber,
    amount: p.totals.net,
  }));
}

export function thrTransferRows(run: ThrRun): TransferRow[] {
  return (run.lines ?? []).map((l) => {
    const e = employeeById(l.employeeId)!;
    return {
      employeeId: e.employeeId,
      name: e.bank.accountHolder,
      bank: e.bank.name,
      account: e.bank.accountNumber,
      amount: l.amount,
    };
  });
}
