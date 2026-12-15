import { SelfRequester } from "@/components/app/self-requester";
import { useEffect, useMemo, useRef, useState } from "react";
import { CircleAlert, CircleCheck, Loader2, Paperclip } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
import { delegateCandidates, holdsApprovals, needsAttachment } from "@/lib/api/app-requests";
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
  // Dashboard requests are always for the person signed in.
  const employeeId = session.employee.id;
  const [policyId, setPolicyId] = useState("lp-annual");
  const [start, setStart] = useState(day(1));
  const [end, setEnd] = useState(day(1));
  const [reason, setReason] = useState("");
  const [delegate, setDelegate] = useState("none");
  const [attachment, setAttachment] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const m = useMutation(createLeaveRequest);
  useEffect(() => {
    if (open) {
      setPolicyId("lp-annual");
      setStart(defaultDate ?? day(1));
      setEnd(defaultDate ?? day(1));
      setReason("");
      setDelegate("none");
      setAttachment(null);
      setError(null);
    }
  }, [open, defaultDate]);
  const e = employeeById(employeeId);
  const policies = leavePolicies.filter((p) => !e || !p.gender || p.gender === e.gender);
  const policy = leavePolicies.find((p) => p.id === policyId)!;
  // Same rules as the employee app: whole days only, sick leave can be
  // backdated 30 days, anything else starts today at the earliest.
  const minDate = policyId === "lp-sick" ? day(-30) : day(0);
  const preview = employeeId
    ? previewLeave(employeeId, policyId, start, end < start ? start : end, false)
    : null;
  const attachNeeded = needsAttachment(policy, preview?.days ?? 0);
  const delegates = useMemo(() => delegateCandidates(employeeId), [employeeId]);
  const canDelegate = holdsApprovals(employeeId) && delegates.length > 0;

  // Talenta: a request HR files for someone still goes through their approval line.
  const submit = async () => {
    if (!reason.trim()) return setError("Write a reason.");
    if (attachNeeded && !attachment)
      return setError(
        policy.attachment === "over-1-day"
          ? "A doctor's note is required for more than 1 day."
          : `${policy.name} needs a supporting document.`,
      );
    try {
      await m.run(
        {
          employeeId,
          policyId,
          startDate: start,
          endDate: end < start ? start : end,
          halfDay: null,
          reason,
          delegateId: delegate === "none" ? null : delegate,
          attachmentName: attachment,
          approveNow: false,
        },
        session.employee.id,
      );
      toast.success("Time off requested. It's waiting for approval.");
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
            For yourself; it goes to your approver. Other employees request time off in their
            employee app.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>Employee</Label>
            <SelfRequester />
          </div>
          <div className="space-y-1.5">
            <Label>Policy</Label>
            <Select
              value={policyId}
              onValueChange={(v) => {
                setPolicyId(v);
                const min = v === "lp-sick" ? day(-30) : day(0);
                if (start < min) {
                  setStart(min);
                  if (end < min) setEnd(min);
                }
              }}
            >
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
                min={minDate}
                max={day(365)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Until</Label>
              <DateField value={end} onChange={setEnd} min={start} max={day(365)} />
            </div>
          </div>
          {preview ? (
            <div
              className={cn(
                "rounded-lg px-3 py-2.5 text-sm",
                preview.enough && !preview.overlap && !preview.overMax && preview.days > 0
                  ? "bg-muted"
                  : "bg-danger-soft/60",
              )}
            >
              <div className="flex items-start gap-2">
                {preview.enough && !preview.overlap && !preview.overMax && preview.days > 0 ? (
                  <CircleCheck className="mt-0.5 h-4 w-4 text-muted-foreground" />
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
                    <p className="text-xs font-medium text-danger">Not enough balance.</p>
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
            <Label htmlFor="to-reason">
              Reason <span className="text-danger">*</span>
            </Label>
            <Textarea
              id="to-reason"
              rows={2}
              value={reason}
              placeholder="For example: family event back home"
              onChange={(ev) => setReason(ev.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label>
              Attachment{" "}
              {attachNeeded ? (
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
            {policy.attachment === "over-1-day" ? (
              <p className="text-xs text-muted-foreground">
                A doctor's note is required for more than 1 day.
              </p>
            ) : policy.attachment === "required" ? (
              <p className="text-xs text-muted-foreground">
                {policy.name} needs a supporting document.
              </p>
            ) : null}
          </div>
          {/* Only for people who approve others, like the app. */}
          {canDelegate ? (
            <div className="space-y-1.5">
              <Label>
                Delegate my approvals to{" "}
                <span className="font-normal text-muted-foreground">(optional)</span>
              </Label>
              <Select value={delegate} onValueChange={setDelegate}>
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
              <p className="text-xs text-muted-foreground">
                Your team's requests go to this person while you're away.
              </p>
            </div>
          ) : null}
          {error ? <p className="text-sm text-danger">{error}</p> : null}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={() => submit()} disabled={m.pending}>
            {m.pending ? <Loader2 className="animate-spin" /> : null}
            Submit request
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
  const [effective, setEffective] = useState(day(0));
  const [error, setError] = useState<string | null>(null);
  const m = useMutation(adjustBalance);
  useEffect(() => {
    if (open) {
      setEmployeeId(defaultEmployeeId ?? "");
      setDirection("add");
      setDays("1");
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
        { employeeIds: [employeeId], days: value, effectiveDate: effective },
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
          <DialogDescription>Recorded in the balance history.</DialogDescription>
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
          {preview && preview.available !== null && Number(days) > 0 ? (
            <p className="text-sm text-muted-foreground">
              New balance:{" "}
              <span className="font-medium text-foreground">
                {num(preview.available + value, 1)} days
              </span>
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
