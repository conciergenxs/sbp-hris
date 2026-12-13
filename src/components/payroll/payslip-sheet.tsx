import { FileText, Plus, X } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { EmployeeCell } from "@/components/app/person";
import { idr, fmtDate, fmtMonth, num } from "@/lib/format";
import { cn } from "@/lib/utils";
import { departmentById, entityById, levelById } from "@/mocks/data/company";
import type { PayLine, PayslipRow } from "@/lib/api/payroll";
import { titleNode } from "@/lib/title-case";

function Lines({
  title,
  lines,
  total,
  totalLabel,
  negative,
}: {
  title: string;
  lines: PayLine[];
  total: number;
  totalLabel: string;
  negative?: boolean;
}) {
  return (
    <section>
      <h3 className="mb-2 text-sm font-semibold text-foreground">{titleNode(title)}</h3>
      <div className="rounded-lg border">
        {lines.map((l, i) => (
          <div
            key={i}
            className="flex items-start justify-between gap-4 border-b px-3 py-2 last:border-b-0"
          >
            <div className="min-w-0">
              <p className="text-sm text-foreground">{l.label}</p>
              {l.note ? <p className="text-xs text-muted-foreground">{l.note}</p> : null}
            </div>
            <span
              className={cn(
                "shrink-0 text-sm tabular",
                l.amount < 0 ? "text-success" : "text-foreground",
              )}
            >
              {idr(Math.abs(l.amount))}
              {l.amount < 0 ? " refund" : ""}
            </span>
          </div>
        ))}
        <div className="flex items-center justify-between gap-4 bg-muted/60 px-3 py-2 text-sm font-semibold">
          <span>{totalLabel}</span>
          <span className="tabular">{idr(total)}</span>
        </div>
      </div>
    </section>
  );
}

export function PayslipSheet({
  payslip,
  open,
  onOpenChange,
  paymentDate,
  onAdjust,
  onRemoveAdjustment,
}: {
  payslip: PayslipRow | null;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  paymentDate?: string;
  onAdjust?: (employeeId: string) => void;
  /** Shown while the run is still editable. */
  onRemoveAdjustment?: (adjustmentId: string) => void;
}) {
  const p = payslip;
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        {p ? (
          <div className="space-y-5">
            <SheetHeader>
              <SheetTitle>Payslip {fmtMonth(p.month)}</SheetTitle>
              <SheetDescription>
                {departmentById(p.departmentId)?.name}, {entityById(p.entityId)?.legalName}
              </SheetDescription>
            </SheetHeader>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <EmployeeCell
                employeeId={p.employeeId}
                sub={`${p.employeeCode}, ${levelById(p.levelId)?.name}, PTKP ${p.ptkp}`}
                size={40}
              />
              <div className="flex gap-2">
                {onAdjust ? (
                  <Button variant="outline" size="sm" onClick={() => onAdjust(p.employeeId)}>
                    <Plus /> Adjustment
                  </Button>
                ) : null}
                <Button variant="outline" size="sm" asChild>
                  <a href={p.pdfPath}>
                    <FileText /> Payslip PDF
                  </a>
                </Button>
              </div>
            </div>

            {p.adjustments.length ? (
              <section>
                <h3 className="mb-2 text-sm font-semibold text-foreground">Adjustments</h3>
                <ul className="rounded-lg border">
                  {p.adjustments.map((a) => (
                    <li
                      key={a.id}
                      className="flex items-center justify-between gap-3 border-b px-3 py-2 text-sm last:border-b-0"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-foreground">{titleNode(a.label)}</p>
                        {a.note ? (
                          <p className="truncate text-xs text-muted-foreground">{a.note}</p>
                        ) : null}
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <span className="tabular">
                          {a.kind === "Deduction" ? "- " : ""}
                          {idr(a.amount)}
                        </span>
                        {onRemoveAdjustment ? (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-muted-foreground hover:text-danger"
                            aria-label={`Remove ${a.label}`}
                            onClick={() => onRemoveAdjustment(a.id)}
                          >
                            <X />
                          </Button>
                        ) : null}
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            <div className="grid grid-cols-3 gap-2 rounded-lg bg-secondary/60 p-3 text-center">
              <div>
                <p className="text-xs text-muted-foreground">Earnings</p>
                <p className="text-sm font-semibold tabular">{idr(p.totals.earnings)}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Deductions</p>
                <p className="text-sm font-semibold tabular">{idr(p.totals.deductions)}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Take home pay</p>
                <p className="text-sm font-bold text-primary tabular">{idr(p.totals.net)}</p>
              </div>
            </div>

            {p.proration ? (
              <p className="rounded-lg border border-info/20 bg-info-soft px-3 py-2 text-xs text-info">
                Prorated for {p.proration.daysEmployed} of {p.proration.daysInMonth} calendar days (
                {fmtDate(p.proration.from)} to {fmtDate(p.proration.to)})
                {p.joiner ? ", joined this month" : ""}
                {p.leaver ? ", last working day this month" : ""}.
              </p>
            ) : null}

            <Lines
              title="Earnings"
              lines={p.earnings}
              total={p.totals.earnings}
              totalLabel="Total earnings"
            />
            <Lines
              title="Deductions"
              lines={p.deductions}
              total={p.totals.deductions}
              totalLabel="Total deductions"
              negative
            />

            <div className="flex items-center justify-between rounded-lg border border-primary/20 bg-magenta-soft/60 px-3 py-2.5">
              <div>
                <p className="text-sm font-semibold text-foreground">Take Home Pay</p>
                <p className="text-xs text-muted-foreground">
                  {p.bank.name} {p.bank.accountNumber}
                  {paymentDate ? `, paid on ${fmtDate(paymentDate)}` : ""}
                </p>
              </div>
              <span className="text-lg font-bold text-primary tabular">{idr(p.totals.net)}</span>
            </div>

            <Lines
              title="Company contributions"
              lines={p.benefits}
              total={p.totals.benefits}
              totalLabel={`Employer cost ${idr(p.totals.employerCost)}, contributions`}
            />

            <section>
              <h3 className="mb-2 text-sm font-semibold text-foreground">PPh 21 Calculation</h3>
              <div className="space-y-1.5 rounded-lg border p-3 text-sm">
                <Row label="PTKP status" value={`${p.tax.ptkp}, TER category ${p.tax.category}`} />
                <Row
                  label="Monthly gross (incl. JKK, JKM, BPJS Kesehatan company)"
                  value={idr(p.tax.monthlyGross)}
                />
                {p.tax.thrTaxed ? (
                  <Row label="Includes THR paid this month" value={idr(p.tax.thrTaxed)} />
                ) : null}
                {p.tax.method === "TER" ? (
                  <>
                    <Row label={`TER ${p.tax.category} rate`} value={`${p.tax.terRate}%`} />
                    <Row label="PPh 21 this month" value={idr(p.tax.pph21)} strong />
                  </>
                ) : (
                  <>
                    <p className="pt-1 text-xs text-muted-foreground">
                      Annual reconciliation (Pasal 17) over {p.tax.annual!.months} months
                    </p>
                    <Row label="Annual gross" value={idr(p.tax.annual!.annualGross)} />
                    <Row
                      label="Biaya jabatan (5%, max Rp 500.000 a month)"
                      value={`- ${idr(p.tax.annual!.biayaJabatan)}`}
                    />
                    <Row
                      label="Employee JHT and JP"
                      value={`- ${idr(p.tax.annual!.employeeContrib)}`}
                    />
                    <Row label="Net income" value={idr(p.tax.annual!.neto)} />
                    <Row
                      label={`PTKP ${p.tax.ptkp}`}
                      value={`- ${idr(p.tax.annual!.ptkpAmount)}`}
                    />
                    <Row label="Taxable income (PKP)" value={idr(p.tax.annual!.pkp)} />
                    <Row label="Annual PPh 21" value={idr(p.tax.annual!.annualTax)} />
                    <Row
                      label="Withheld earlier this year"
                      value={`- ${idr(p.tax.annual!.withheldBefore)}`}
                    />
                    <Row
                      label={p.tax.pph21 < 0 ? "Refunded this month" : "PPh 21 this month"}
                      value={idr(Math.abs(p.tax.pph21))}
                      strong
                    />
                    {p.tax.pph21 < 0 ? (
                      <p className="text-xs text-success">
                        December recalculation returned overpaid tax.
                      </p>
                    ) : null}
                  </>
                )}
              </div>
            </section>

            <section>
              <h3 className="mb-2 text-sm font-semibold text-foreground">
                Attendance from the Time Module
              </h3>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                {[
                  ["Scheduled", p.attendance.scheduledDays],
                  ["Present", p.attendance.presentDays],
                  ["Leave", p.attendance.leaveDays],
                  ["Absent", p.attendance.absentDays],
                  ["Late", p.attendance.lateCount],
                  ["Overtime h", p.attendance.overtimeHours],
                ].map(([l, v]) => (
                  <div key={l as string} className="rounded-lg border px-2 py-2 text-center">
                    <p className="text-[12px] text-muted-foreground">{l}</p>
                    <p className="text-sm font-semibold tabular">{num(v as number, 1)}</p>
                  </div>
                ))}
              </div>
              {p.attendance.overtime.length ? (
                <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
                  {p.attendance.overtime.map((o, i) => (
                    <li key={i}>
                      {fmtDate(o.date)}: {num(o.hours, 1)} h{" "}
                      {o.restDay
                        ? "on a rest day (2×, 3×, 4×)"
                        : "on a workday (1.5× first hour, then 2×)"}
                    </li>
                  ))}
                </ul>
              ) : null}
            </section>
          </div>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div
      className={cn(
        "flex items-start justify-between gap-4",
        strong && "border-t pt-1.5 font-semibold",
      )}
    >
      <span className={cn("text-muted-foreground", strong && "text-foreground")}>
        {titleNode(label)}
      </span>
      <span className="shrink-0 tabular">{value}</span>
    </div>
  );
}
