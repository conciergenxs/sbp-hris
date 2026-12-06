import { useEffect, useMemo, useRef, useState } from "react";
import { CircleAlert, CircleCheck, Loader2, Paperclip } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { DateField, EmployeePicker, useVisibleEmployees } from "@/components/time/shared";
import { cn } from "@/lib/utils";
import { num } from "@/lib/format";
import { useMutation } from "@/lib/use-api";
import { useSession } from "@/lib/session";
import { adjustBalance, createLeaveRequest, previewLeave } from "@/lib/api/time";
import { leavePolicies } from "@/mocks/time/leave";
import { employeeById, employees } from "@/mocks/data/employees";
import { day } from "@/mocks/dates";

export function RequestTimeOffDialog({
  open,
  onOpenChange,
  defaultEmployeeId,
  defaultDate,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  defaultEmployeeId?: string;
  defaultDate?: string;
}) {
  const session = useSession();
  const options = useVisibleEmployees();
  const [employeeId, setEmployeeId] = useState("");
  const [policyId, setPolicyId] = useState("lp-annual");
  const [start, setStart] = useState(day(1));
  const [end, setEnd] = useState(day(1));
  const [half, setHalf] = useState<"full" | "morning" | "afternoon">("full");
  const [reason, setReason] = useState("");
  const [delegate, setDelegate] = useState("none");
  const [attachment, setAttachment] = useState<string | null>(null);
  const [approveNow, setApproveNow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const m = useMutation(createLeaveRequest);
  useEffect(() => {
    if (open) {
      setEmployeeId(defaultEmployeeId ?? "");
      setPolicyId("lp-annual");
      setStart(defaultDate ?? day(1));
      setEnd(defaultDate ?? day(1));
      setHalf("full");
      setReason("");
      setDelegate("none");
      setAttachment(null);
      setApproveNow(false);
      setError(null);
    }
  }, [open, defaultEmployeeId, defaultDate]);
  const e = employeeById(employeeId);
  const policies = leavePolicies.filter((p) => !e || !p.gender || p.gender === e.gender);
  const policy = leavePolicies.find((p) => p.id === policyId)!;
  const single = start === end;
  const preview = employeeId
    ? previewLeave(
        employeeId,
        policyId,
        start,
        end < start ? start : end,
        single && half !== "full",
      )
    : null;
  const delegates = useMemo(
    () =>
      e
        ? employees
            .filter(
              (x) =>
                x.active &&
                x.id !== e.id &&
                x.departmentId === e.departmentId &&
                x.branchId === e.branchId,
            )
            .slice(0, 30)
        : [],
    [e],
  );

  const submit = async () => {
    if (!employeeId) return setError("Pick an employee.");
    try {
      await m.run(
        {
          employeeId,
          policyId,
          startDate: start,
          endDate: end < start ? start : end,
          halfDay: single && half !== "full" ? half : null,
          reason,
          delegateId: delegate === "none" ? null : delegate,
          attachmentName: attachment,
          approveNow,
        },
        session.employee.id,
      );
      toast.success(approveNow ? "Time off recorded and approved" : "Time off request submitted");
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Request time off</DialogTitle>
          <DialogDescription>
            On the employee's behalf. It goes to their manager, then HR, unless you approve it now.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>Employee</Label>
            <EmployeePicker value={employeeId} onChange={setEmployeeId} options={options} />
          </div>
          <div className="space-y-1.5">
            <Label>Policy</Label>
            <Select value={policyId} onValueChange={setPolicyId}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {policies.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    <span className="inline-flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full" style={{ background: p.color }} />
                      {p.name}
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">{policy.description}</p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>From</Label>
              <DateField
                value={start}
                onChange={(d) => {
                  setStart(d);
                  if (end < d) setEnd(d);
                }}
                min={day(-30)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Until</Label>
              <DateField value={end} onChange={setEnd} min={start} />
            </div>
          </div>
          {policy.halfDay && single ? (
            <RadioGroup
              value={half}
              onValueChange={(v) => setHalf(v as typeof half)}
              className="flex flex-wrap gap-4"
            >
              {(
                [
                  ["full", "Full day"],
                  ["morning", "Half day, morning"],
                  ["afternoon", "Half day, afternoon"],
                ] as const
              ).map(([v, l]) => (
                <label key={v} className="flex cursor-pointer items-center gap-2 text-sm">
                  <RadioGroupItem value={v} /> {l}
                </label>
              ))}
            </RadioGroup>
          ) : null}
          {preview ? (
            <div
              className={cn(
                "rounded-lg border px-3 py-2.5 text-sm",
                preview.enough && !preview.overlap && !preview.overMax
                  ? "border-success/20 bg-success-soft/60"
                  : "border-danger/20 bg-danger-soft/60",
              )}
            >
              <div className="flex items-start gap-2">
                {preview.enough && !preview.overlap && !preview.overMax ? (
                  <CircleCheck className="mt-0.5 h-4 w-4 text-success" />
                ) : (
                  <CircleAlert className="mt-0.5 h-4 w-4 text-danger" />
                )}
                <div className="space-y-0.5">
                  <p className="font-medium">
                    {num(preview.days, 1)} {preview.days === 1 ? "day" : "days"} requested
                    {preview.available !== null ? `, ${num(preview.available, 1)} available` : ""}
                  </p>
                  {preview.afterRequest !== null ? (
                    <p className="text-xs text-muted-foreground">
                      Balance after this request: {num(preview.afterRequest, 1)} days
                    </p>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      This policy has no fixed balance.
                    </p>
                  )}
                  {!preview.enough ? (
                    <p className="text-xs font-medium text-danger">
                      Not enough balance
                      {policy.tracksBalance ? " (down to −2 days is allowed)" : ""}.
                    </p>
                  ) : null}
                  {preview.overMax ? (
                    <p className="text-xs font-medium text-danger">
                      At most {policy.maxPerRequest} days per request.
                    </p>
                  ) : null}
                  {preview.overlap ? (
                    <p className="text-xs font-medium text-danger">
                      Overlaps another request on these dates.
                    </p>
                  ) : null}
                  {preview.days === 0 ? (
                    <p className="text-xs font-medium text-danger">
                      These dates are days off for this employee.
                    </p>
                  ) : null}
                </div>
              </div>
            </div>
          ) : null}
          <div className="space-y-1.5">
            <Label htmlFor="to-reason">Reason</Label>
            <Textarea
              id="to-reason"
              rows={2}
              value={reason}
              onChange={(ev) => setReason(ev.target.value)}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Delegate (optional)</Label>
              <Select value={delegate} onValueChange={setDelegate} disabled={!delegates.length}>
                <SelectTrigger>
                  <SelectValue placeholder="No delegate" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No delegate</SelectItem>
                  {delegates.map((d) => (
                    <SelectItem key={d.id} value={d.id}>
                      {d.fullName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>
                Attachment{" "}
                {policy.attachment === "required" ? (
                  <span className="text-danger">*</span>
                ) : (
                  <span className="font-normal text-muted-foreground">(optional)</span>
                )}
              </Label>
              <input
                ref={fileRef}
                type="file"
                className="hidden"
                accept=".pdf,.jpg,.jpeg,.png"
                onChange={(ev) => setAttachment(ev.target.files?.[0]?.name ?? null)}
              />
              <Button
                type="button"
                variant="outline"
                className="w-full justify-start font-normal"
                onClick={() => fileRef.current?.click()}
              >
                <Paperclip className="text-muted-foreground" />
                <span className="truncate">{attachment ?? "Upload document"}</span>
              </Button>
            </div>
          </div>
          <label className="flex cursor-pointer items-start gap-2 text-sm">
            <Checkbox
              checked={approveNow}
              onCheckedChange={(v) => setApproveNow(!!v)}
              className="mt-0.5"
            />
            <span>
              Approve now
              <span className="block text-xs text-muted-foreground">
                Skips the approval line. The balance is deducted immediately.
              </span>
            </span>
          </label>
          {error ? <p className="text-sm text-danger">{error}</p> : null}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={m.pending}>
            {m.pending ? <Loader2 className="animate-spin" /> : null}
            {approveNow ? "Save and approve" : "Submit request"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function AdjustBalanceDialog({
  open,
  onOpenChange,
  defaultEmployeeId,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  defaultEmployeeId?: string;
}) {
  const session = useSession();
  const options = useVisibleEmployees();
  const [employeeId, setEmployeeId] = useState("");
  const [direction, setDirection] = useState<"add" | "deduct">("add");
  const [days, setDays] = useState("1");
  const [reason, setReason] = useState("");
  const [effective, setEffective] = useState(day(0));
  const [error, setError] = useState<string | null>(null);
  const m = useMutation(adjustBalance);
  useEffect(() => {
    if (open) {
      setEmployeeId(defaultEmployeeId ?? "");
      setDirection("add");
      setDays("1");
      setReason("");
      setEffective(day(0));
      setError(null);
    }
  }, [open, defaultEmployeeId]);
  const preview = employeeId ? previewLeave(employeeId, "lp-annual", day(0), day(0), false) : null;
  const value = Number(days) * (direction === "add" ? 1 : -1);
  const submit = async () => {
    if (!employeeId) return setError("Pick an employee.");
    try {
      await m.run(
        { employeeIds: [employeeId], days: value, reason, effectiveDate: effective },
        session.employee.id,
      );
      toast.success("Balance adjusted");
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Adjust annual leave balance</DialogTitle>
          <DialogDescription>
            Adds or deducts days outside a request, for example replacement days or a correction.
            It's recorded in the balance history.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>Employee</Label>
            <EmployeePicker value={employeeId} onChange={setEmployeeId} options={options} />
            {preview && preview.available !== null ? (
              <p className="text-xs text-muted-foreground">
                Current balance: {num(preview.available, 1)} days
              </p>
            ) : null}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Adjustment</Label>
              <Select value={direction} onValueChange={(v) => setDirection(v as "add" | "deduct")}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="add">Add days</SelectItem>
                  <SelectItem value="deduct">Deduct days</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="adj-days">Days</Label>
              <Input
                id="adj-days"
                type="number"
                min={0.5}
                max={30}
                step={0.5}
                value={days}
                onChange={(ev) => setDays(ev.target.value)}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Effective date</Label>
            <DateField value={effective} onChange={setEffective} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="adj-reason">Reason</Label>
            <Textarea
              id="adj-reason"
              rows={2}
              value={reason}
              onChange={(ev) => setReason(ev.target.value)}
              placeholder="For example: replacement day for weekend stock opname"
            />
          </div>
          {preview && preview.available !== null && Number(days) > 0 ? (
            <p className="rounded-md bg-muted px-3 py-2 text-xs">
              New balance:{" "}
              <span className="font-semibold">{num(preview.available + value, 1)} days</span>
            </p>
          ) : null}
          {error ? <p className="text-sm text-danger">{error}</p> : null}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={m.pending}>
            {m.pending ? <Loader2 className="animate-spin" /> : null}
            Save adjustment
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
