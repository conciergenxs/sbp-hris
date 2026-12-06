import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Loader2 } from "lucide-react";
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
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Field, SelectField, EmployeePicker, errorMessage } from "@/components/employees/fields";
import { SeveranceBreakdown } from "@/components/employees/severance-breakdown";
import { employeeById } from "@/mocks/data/employees";
import { TERMINATION_REASONS, reasonByKey } from "@/lib/api/employees-severance";
import { estimatedLeaveBalance, previewSeverance, submitResignation } from "@/lib/api/employees";
import { useMutation } from "@/lib/use-api";
import { useSession } from "@/lib/session";
import { day } from "@/mocks/dates";
import { Segmented } from "@/components/app/page";

export function ResignDialog({
  open,
  onOpenChange,
  employeeId: presetId,
  defaultReason = "voluntary",
  defaultLastDay,
  onDone,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  employeeId?: string;
  defaultReason?: string;
  defaultLastDay?: string;
  onDone?: (resignationId: string) => void;
}) {
  const session = useSession();
  const [employeeId, setEmployeeId] = useState<string | null>(presetId ?? null);
  const [lastDay, setLastDay] = useState(defaultLastDay ?? day(30));
  const [reasonKey, setReasonKey] = useState(defaultReason);
  const [note, setNote] = useState("");
  const [leave, setLeave] = useState<number | "">(0);
  const [payPeriod, setPayPeriod] = useState<"This period" | "Next period">("This period");
  const [offboard, setOffboard] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { run, pending } = useMutation(submitResignation);

  useEffect(() => {
    if (!open) return;
    setEmployeeId(presetId ?? null);
    setLastDay(defaultLastDay ?? day(30));
    setReasonKey(defaultReason);
    setNote("");
    setPayPeriod("This period");
    setOffboard(true);
    setErrors({});
  }, [open, presetId, defaultReason, defaultLastDay]);

  useEffect(() => {
    if (employeeId) setLeave(estimatedLeaveBalance(employeeId));
  }, [employeeId]);

  const employee = employeeById(employeeId);
  const preview = useMemo(
    () =>
      employeeId && lastDay
        ? previewSeverance(employeeId, reasonKey, lastDay, leave === "" ? 0 : leave)
        : null,
    [employeeId, reasonKey, lastDay, leave],
  );

  const submit = async () => {
    const errs: Record<string, string> = {};
    if (!employeeId) errs.employee = "Choose an employee.";
    if (!lastDay) errs.lastDay = "Choose the last working day.";
    if (employee && lastDay && lastDay < employee.joinDate)
      errs.lastDay = "Last working day can't be before the join date.";
    setErrors(errs);
    if (Object.keys(errs).length || !employeeId) return;
    try {
      const r = await run({
        employeeId,
        lastDay,
        reasonKey,
        note,
        leaveBalance: leave === "" ? 0 : leave,
        payPeriod,
        setOffboarding: offboard,
        byId: session.employee.id,
      });
      toast.success("Resignation recorded");
      onOpenChange(false);
      onDone?.(r.id);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Resign employee</DialogTitle>
          <DialogDescription>
            Record the end of employment and estimate severance and compensation under PP 35/2021.
          </DialogDescription>
        </DialogHeader>
        <div className="flex gap-2.5 rounded-lg border border-warning/20 bg-warning-soft px-3 py-2.5 text-sm text-warning">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Resigning affects approval lines, payroll and ESS access. Subordinates need a new
            manager after the last working day.
          </span>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Employee" required error={errors.employee} className="sm:col-span-2">
            <EmployeePicker
              value={employeeId}
              onChange={setEmployeeId}
              disabled={!!presetId}
              invalid={!!errors.employee}
              filter={(e) => !e.resignDate}
            />
          </Field>
          <Field label="Last working day" required error={errors.lastDay} htmlFor="rs-last">
            <Input
              id="rs-last"
              type="date"
              value={lastDay}
              onChange={(e) => setLastDay(e.target.value)}
            />
          </Field>
          <Field label="Reason" required hint={reasonByKey(reasonKey).legal}>
            <SelectField
              value={reasonKey}
              onChange={setReasonKey}
              options={TERMINATION_REASONS.map((r) => ({ value: r.key, label: r.label }))}
            />
          </Field>
          <Field
            label="Unused annual leave (days)"
            htmlFor="rs-leave"
            hint="Paid out as compensation of rights (UPH)."
          >
            <Input
              id="rs-leave"
              type="number"
              min={0}
              max={24}
              value={leave}
              onChange={(e) =>
                setLeave(e.target.value === "" ? "" : Math.max(0, Number(e.target.value)))
              }
            />
          </Field>
          <Field label="Pay in">
            <Segmented
              value={payPeriod}
              onChange={setPayPeriod}
              options={[
                { value: "This period", label: "This period" },
                { value: "Next period", label: "Next period" },
              ]}
            />
          </Field>
          <Field label="Notes" className="sm:col-span-2">
            <Textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Context for HR and payroll"
            />
          </Field>
        </div>
        {preview ? <SeveranceBreakdown result={preview} /> : null}
        <div className="flex items-center gap-2">
          <Checkbox id="rs-off" checked={offboard} onCheckedChange={(v) => setOffboard(!!v)} />
          <Label htmlFor="rs-off" className="text-sm font-normal">
            Set up offboarding checklist for this employee
          </Label>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={submit} disabled={pending}>
            {pending ? <Loader2 className="animate-spin" /> : null}
            Resign employee
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
