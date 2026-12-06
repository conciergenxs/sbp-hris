import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  Clock,
  HandCoins,
  Landmark,
  Loader2,
  Receipt,
  UserMinus,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { useApi, useMutation } from "@/lib/use-api";
import { useSession } from "@/lib/session";
import { fmtDate, fmtMonth, idr, num } from "@/lib/format";
import { createPayrollRun, previewRun, type RunSummary } from "@/lib/api/payroll";
import { monthKey } from "@/mocks/dates";
import { CompanySelect, Field, MonthSelect, entityName } from "@/components/payroll/common";
import { cn } from "@/lib/utils";

const STEPS = ["Select", "Review", "Run"];

export function RunPayrollDialog({
  open,
  onOpenChange,
  runs,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  runs: RunSummary[] | undefined;
}) {
  const s = useSession();
  const navigate = useNavigate();
  const months = [monthKey(1), monthKey(0), monthKey(-1)];
  const firstFree =
    s.entityIdsInView.find(
      (id) => !runs?.some((r) => r.entityId === id && r.month === monthKey(0)),
    ) ?? s.entityIdsInView[0]!;
  const [step, setStep] = useState(0);
  const [entityId, setEntityId] = useState(firstFree);
  const [month, setMonth] = useState(monthKey(0));
  const [paymentDate, setPaymentDate] = useState("");
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (open) {
      setStep(0);
      setEntityId(firstFree);
      setMonth(monthKey(0));
      setProgress(0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const preview = useApi(() => previewRun(entityId, month), [entityId, month]);
  useEffect(() => {
    if (preview.data) setPaymentDate(preview.data.paymentDate);
  }, [preview.data]);

  const create = useMutation(createPayrollRun);
  const p = preview.data;
  const ready = p && p.entityId === entityId && p.month === month;

  const run = async () => {
    setStep(2);
    setProgress(8);
    const timer = setInterval(() => setProgress((x) => Math.min(92, x + 9)), 140);
    try {
      const r = await create.run({ entityId, month, paymentDate }, s.employee.id);
      setProgress(100);
      toast.success(`Payroll calculated for ${num(p?.employees ?? 0)} employees`);
      setTimeout(() => {
        onOpenChange(false);
        void navigate({ to: "/payroll/run/$runId", params: { runId: r.id } });
      }, 350);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "The run couldn't be created.");
      setStep(1);
    } finally {
      clearInterval(timer);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => step !== 2 && onOpenChange(v)}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Run payroll</DialogTitle>
          <DialogDescription>
            Calculate salaries, overtime, BPJS and PPh 21 for one company and period.
          </DialogDescription>
        </DialogHeader>

        <ol className="flex items-center gap-2 text-xs">
          {STEPS.map((label, i) => (
            <li key={label} className="flex items-center gap-2">
              <span
                className={cn(
                  "flex h-6 w-6 items-center justify-center rounded-full border text-[11px] font-semibold",
                  i <= step
                    ? "border-primary bg-primary text-primary-foreground"
                    : "text-muted-foreground",
                )}
              >
                {i + 1}
              </span>
              <span
                className={cn(
                  "font-medium",
                  i === step ? "text-foreground" : "text-muted-foreground",
                )}
              >
                {label}
              </span>
              {i < STEPS.length - 1 ? <span className="h-px w-6 bg-border" /> : null}
            </li>
          ))}
        </ol>

        {step === 0 ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Company">
              <CompanySelect
                value={entityId}
                onChange={setEntityId}
                entityIds={s.entityIdsInView}
                className="h-10 w-full"
              />
            </Field>
            <Field label="Payroll period">
              <MonthSelect
                value={month}
                onChange={setMonth}
                months={months}
                className="h-10 w-full"
              />
            </Field>
            <Field
              label="Payment date"
              htmlFor="pay-date"
              hint="Default payday is the 25th, moved earlier on weekends and holidays."
            >
              <Input
                id="pay-date"
                type="date"
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
                className="h-10"
              />
            </Field>
            <div className="rounded-lg border bg-muted/40 p-3 text-xs text-muted-foreground">
              {ready ? (
                <div className="space-y-1.5">
                  <p className="flex items-center gap-1.5 font-medium text-foreground">
                    <CalendarClock className="h-3.5 w-3.5" /> Cut-off
                  </p>
                  <p>
                    Attendance and overtime: {fmtDate(p.cutoff.attendanceFrom)} to{" "}
                    {fmtDate(p.cutoff.attendanceTo)}
                  </p>
                  <p>
                    Salary and proration: {fmtDate(p.cutoff.payrollFrom)} to{" "}
                    {fmtDate(p.cutoff.payrollTo)}
                  </p>
                </div>
              ) : (
                <span className="flex items-center gap-2">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> Checking period
                </span>
              )}
            </div>
            {ready && p.blocker ? (
              <p className="flex items-start gap-2 rounded-lg border border-warning/25 bg-warning-soft px-3 py-2 text-sm text-warning sm:col-span-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {p.blocker}
              </p>
            ) : null}
          </div>
        ) : null}

        {step === 1 && p ? (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              {entityName(entityId)}, {fmtMonth(month)}, paid on {fmtDate(paymentDate)}. These
              inputs will be included:
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              <Stat icon={Users} label="Employees" value={num(p.employees)} />
              <Stat icon={UserPlus} label="New joiners (prorated)" value={num(p.joiners)} />
              <Stat icon={UserMinus} label="Leavers (prorated, final tax)" value={num(p.leavers)} />
              <Stat
                icon={Clock}
                label="Approved overtime"
                value={`${num(p.overtimeHours, 1)} h, ${num(p.overtimeEmployees)} people`}
              />
              <Stat
                icon={Receipt}
                label="Approved reimbursements"
                value={`${num(p.reimbursements.count)}, ${idr(p.reimbursements.amount)}`}
              />
              <Stat
                icon={Landmark}
                label="Loan installments"
                value={`${num(p.loans.count)}, ${idr(p.loans.amount)}`}
              />
              <Stat
                icon={HandCoins}
                label="Cash advance settlements"
                value={`${num(p.cashAdvances.count)}, ${idr(p.cashAdvances.amount)}`}
              />
              <Stat icon={Wallet} label="Salary changes this period" value={num(p.salaryChanges)} />
            </div>
            {month.endsWith("-12") ? (
              <p className="rounded-lg border border-info/20 bg-info-soft px-3 py-2 text-xs text-info">
                December run: PPh 21 is reconciled for the full year (Pasal 17), so some employees
                will get a refund.
              </p>
            ) : null}
            <p className="text-xs text-muted-foreground">
              Unpaid absence: {num(p.absentDays)} days in total, deducted at basic salary ÷
              scheduled days.
            </p>
          </div>
        ) : null}

        {step === 2 ? (
          <div className="space-y-3 py-6 text-center">
            <Loader2 className="mx-auto h-6 w-6 animate-spin text-primary" />
            <p className="text-sm font-medium">
              Calculating payroll for {num(p?.employees ?? 0)} employees
            </p>
            <Progress value={progress} className="mx-auto max-w-sm" />
            <p className="text-xs text-muted-foreground">
              Attendance imports are paused for this company until the run finishes.
            </p>
          </div>
        ) : null}

        {step < 2 ? (
          <DialogFooter className="gap-2">
            {step === 1 ? (
              <Button variant="outline" onClick={() => setStep(0)}>
                <ArrowLeft /> Back
              </Button>
            ) : (
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
            )}
            {step === 0 ? (
              <Button
                disabled={!ready || !!p?.blocker || !paymentDate || preview.loading}
                onClick={() => setStep(1)}
              >
                Next <ArrowRight />
              </Button>
            ) : (
              <Button onClick={run} disabled={create.pending}>
                Run payroll
              </Button>
            )}
          </DialogFooter>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function Stat({ icon: Icon, label, value }: { icon: typeof Users; label: string; value: string }) {
  return (
    <div className="flex items-center gap-3 rounded-lg border px-3 py-2.5">
      <Icon className="h-4 w-4 shrink-0 text-plum" />
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="truncate text-sm font-semibold tabular">{value}</p>
      </div>
    </div>
  );
}
