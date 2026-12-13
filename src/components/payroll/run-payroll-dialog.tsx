import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Info, Loader2, Play } from "lucide-react";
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
import { fmtDayMonth, fmtMonth, num, plural } from "@/lib/format";
import { createPayrollRun, previewRun, type RunSummary } from "@/lib/api/payroll";
import { monthKey } from "@/mocks/dates";
import { CompanySelect, Field } from "@/components/payroll/common";
import { cn } from "@/lib/utils";

export function RunPayrollDialog({
  open,
  onOpenChange,
  runs,
  initialEntityId,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  runs: RunSummary[] | undefined;
  /** Preselects this company, e.g. when starting from its row. */
  initialEntityId?: string;
}) {
  const s = useSession();
  const navigate = useNavigate();
  const months = [monthKey(-1), monthKey(0), monthKey(1)];
  const firstFree =
    initialEntityId ??
    s.entityIdsInView.find(
      (id) => !runs?.some((r) => r.entityId === id && r.month === monthKey(0)),
    ) ??
    s.entityIdsInView[0]!;
  /** 0: choose company, period and payday. 1: calculating. Inputs are checked on the run page. */
  const [step, setStep] = useState(0);
  const [entityId, setEntityId] = useState(firstFree);
  const [month, setMonth] = useState<string | null>(null);
  const [paymentDate, setPaymentDate] = useState("");
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (open) {
      setStep(0);
      setEntityId(firstFree);
      setProgress(0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Every period on offer with its own status, so an unavailable one says why before
  // anyone picks it instead of failing after.
  const periods = useApi(
    () => (open ? Promise.all(months.map((m) => previewRun(entityId, m))) : Promise.resolve([])),
    [entityId, open],
  );
  const options = periods.data?.length ? periods.data : null;
  useEffect(() => {
    if (!options) return;
    const pick =
      options.find((o) => o.month === monthKey(0) && !o.blocker) ?? options.find((o) => !o.blocker);
    setMonth(pick?.month ?? null);
  }, [options]);
  const p = options?.find((o) => o.month === month) ?? null;
  useEffect(() => {
    if (p) setPaymentDate(p.paymentDate);
  }, [p]);
  const ready = !!p && !p.blocker;

  const create = useMutation(createPayrollRun);

  const run = async () => {
    setStep(1);
    setProgress(8);
    const timer = setInterval(() => setProgress((x) => Math.min(92, x + 9)), 140);
    try {
      if (!month) return;
      const r = await create.run({ entityId, month, paymentDate }, s.employee.id);
      setProgress(100);
      toast.success(`Payroll calculated for ${num(p?.employees ?? 0)} employees`);
      setTimeout(() => {
        onOpenChange(false);
        void navigate({ to: "/payroll/run/$runId", params: { runId: r.id } });
      }, 350);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "The run couldn't be created.");
      setStep(0);
    } finally {
      clearInterval(timer);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => step !== 1 && onOpenChange(v)}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Run Payroll</DialogTitle>
          <DialogDescription>
            Calculates salary, overtime, BPJS and PPh 21. You check it on the run page before
            sending it for approval.
          </DialogDescription>
        </DialogHeader>

        {step === 0 ? (
          <div className="space-y-5">
            <Field label="Company">
              <CompanySelect
                value={entityId}
                onChange={setEntityId}
                entityIds={s.entityIdsInView}
                className="h-10 w-full"
              />
            </Field>

            <div className="space-y-1.5">
              <div className="text-sm font-medium">Payroll period</div>
              {!options ? (
                <div className="flex h-[9.5rem] items-center justify-center rounded-lg border text-sm text-muted-foreground">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Checking periods
                </div>
              ) : (
                <div role="radiogroup" className="divide-y rounded-lg border">
                  {options.map((o) => {
                    const on = o.month === month;
                    const off = !!o.blocker;
                    return (
                      <button
                        key={o.month}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        disabled={off}
                        onClick={() => setMonth(o.month)}
                        className={cn(
                          "flex w-full items-center gap-3 px-4 py-3 text-left text-sm transition-colors first:rounded-t-lg last:rounded-b-lg",
                          off ? "cursor-not-allowed" : "cursor-pointer hover:bg-muted/40",
                          on && "bg-magenta-soft/40 hover:bg-magenta-soft/40",
                        )}
                      >
                        <span
                          className={cn(
                            "flex h-4 w-4 shrink-0 items-center justify-center rounded-full border",
                            on && "border-primary",
                            off && "bg-muted",
                          )}
                        >
                          {on ? <span className="h-2 w-2 rounded-full bg-primary" /> : null}
                        </span>
                        <span
                          className={cn(
                            "w-36 font-medium",
                            off ? "text-muted-foreground" : "text-foreground",
                          )}
                        >
                          {fmtMonth(o.month)}
                        </span>
                        <span className="min-w-0 flex-1 truncate text-muted-foreground">
                          {o.blocker ??
                            `${plural(o.employees, "employee")}, attendance ${fmtDayMonth(o.cutoff.payrollFrom)} to ${fmtDayMonth(o.cutoff.payrollTo)}`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
              {options && !options.some((o) => !o.blocker) ? (
                <p className="text-xs text-muted-foreground">
                  Nothing to run for this company right now.
                </p>
              ) : null}
            </div>

            {ready ? (
              <Field
                label="Payday"
                htmlFor="pay-date"
                hint="The company payday, moved earlier on weekends and holidays."
              >
                <Input
                  id="pay-date"
                  type="date"
                  value={paymentDate}
                  onChange={(e) => setPaymentDate(e.target.value)}
                  className="h-10 sm:w-56"
                />
              </Field>
            ) : null}

            {ready && month?.endsWith("-12") ? (
              <p className="flex items-start gap-2 rounded-lg bg-info-soft px-3 py-2.5 text-sm text-info">
                <Info className="mt-0.5 h-4 w-4 shrink-0" />
                December reconciles PPh 21 for the whole year, so some employees get a refund.
              </p>
            ) : null}
          </div>
        ) : null}

        {step === 1 ? (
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

        {step === 0 ? (
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button disabled={!ready || !paymentDate || create.pending} onClick={run}>
              <Play />{" "}
              {ready ? `Run Payroll for ${plural(p!.employees, "Employee")}` : "Run Payroll"}
            </Button>
          </DialogFooter>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
