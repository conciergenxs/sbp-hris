import { useEffect, useState } from "react";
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
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useMutation, useApi } from "@/lib/use-api";
import { fmtMonth, idr } from "@/lib/format";
import {
  createComponent,
  earliestSalaryMonth,
  getSalaryHistory,
  updateComponent,
  updateSalary,
  SALARY_REASONS,
  type PayrollComponent,
  type SalaryReason,
} from "@/lib/api/payroll";
import { jobLevels, levelById } from "@/mocks/data/company";
import { employeeById } from "@/mocks/data/employees";
import { monthKey } from "@/mocks/dates";
import { Field, MoneyInput, MonthSelect, useActor, withToast } from "@/components/payroll/common";

export function NewComponentDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const [name, setName] = useState("");
  const [type, setType] = useState<"Allowance" | "Deduction">("Allowance");
  const [amount, setAmount] = useState<number | "">("");
  const [taxable, setTaxable] = useState(true);
  const [prorate, setProrate] = useState(true);
  const [levels, setLevels] = useState<string[]>([]);
  const [tried, setTried] = useState(false);
  const save = useMutation(createComponent);
  useEffect(() => {
    if (open) {
      setName("");
      setType("Allowance");
      setAmount("");
      setTaxable(true);
      setProrate(true);
      setLevels([]);
      setTried(false);
    }
  }, [open]);
  const errors = {
    name: !name.trim() ? "Enter a name." : null,
    amount: !amount ? "Enter a monthly amount." : null,
  };
  const submit = async () => {
    setTried(true);
    if (errors.name || errors.amount) return;
    const r = await withToast(
      save.run({ name, type, amount: Number(amount), taxable, prorate, levelIds: levels }),
      `${name.trim()} added. Open runs need recalculating`,
    );
    if (r.ok) onOpenChange(false);
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Add component</DialogTitle>
          <DialogDescription>
            A fixed monthly allowance or deduction, applied to every employee or to selected job
            levels.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-5">
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Name" htmlFor="cmp-name" error={tried ? errors.name : null}>
              <Input
                id="cmp-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="For example: Housing allowance"
                className="h-10"
              />
            </Field>
            <Field label="Type">
              <Select value={type} onValueChange={(v) => setType(v as "Allowance" | "Deduction")}>
                <SelectTrigger className="h-10">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Allowance">Allowance</SelectItem>
                  <SelectItem value="Deduction">Deduction</SelectItem>
                </SelectContent>
              </Select>
            </Field>
          </div>
          <Field label="Monthly amount" htmlFor="cmp-amount" error={tried ? errors.amount : null}>
            <MoneyInput
              id="cmp-amount"
              value={amount}
              onChange={setAmount}
              invalid={tried && !!errors.amount}
            />
          </Field>
          <Field
            label="Applies to"
            hint={levels.length ? `${levels.length} job levels` : "Every employee"}
          >
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {jobLevels.map((l) => (
                <label
                  key={l.id}
                  className="flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-sm"
                >
                  <Checkbox
                    checked={levels.includes(l.id)}
                    onCheckedChange={(v) =>
                      setLevels((s) => (v ? [...s, l.id] : s.filter((x) => x !== l.id)))
                    }
                  />
                  {l.name}
                </label>
              ))}
            </div>
          </Field>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-sm">
              Taxable <Switch checked={taxable} onCheckedChange={setTaxable} />
            </label>
            <label className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-sm">
              Prorate joiners and leavers <Switch checked={prorate} onCheckedChange={setProrate} />
            </label>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={save.pending}>
            {save.pending ? "Saving" : "Add component"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function EditComponentDialog({
  component,
  onOpenChange,
}: {
  component: PayrollComponent | null;
  onOpenChange: (v: boolean) => void;
}) {
  const [amount, setAmount] = useState<number | "">("");
  const [active, setActive] = useState(true);
  const save = useMutation(updateComponent);
  useEffect(() => {
    if (component) {
      setAmount(component.amount ?? "");
      setActive(component.active);
    }
  }, [component]);
  const c = component;
  const submit = async () => {
    if (!c) return;
    const r = await withToast(
      save.run(c.id, {
        amount: c.amount === null ? undefined : amount === "" ? 0 : amount,
        active,
      }),
      `${c.name} updated`,
    );
    if (r.ok) onOpenChange(false);
  };
  return (
    <Dialog open={!!c} onOpenChange={onOpenChange}>
      <DialogContent>
        {c ? (
          <>
            <DialogHeader>
              <DialogTitle>Edit {c.name}</DialogTitle>
              <DialogDescription>{c.rule}</DialogDescription>
            </DialogHeader>
            <div className="grid gap-5">
              {c.amount !== null ? (
                <Field
                  label={c.basis === "Daily" ? "Amount per day" : "Monthly amount"}
                  htmlFor="edit-amount"
                  hint="Applies from the next calculation of any open run."
                >
                  <MoneyInput id="edit-amount" value={amount} onChange={setAmount} />
                </Field>
              ) : (
                <p className="rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">
                  The amount is calculated by formula or set per job level, so only its status can
                  be changed here.
                </p>
              )}
              <label className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5">
                <span>
                  <span className="block text-sm font-medium">Active</span>
                  <span className="block text-xs text-muted-foreground">
                    {c.statutory
                      ? "Statutory components are always calculated."
                      : "Inactive components are skipped in payroll."}
                  </span>
                </span>
                <Switch checked={active} onCheckedChange={setActive} disabled={c.statutory} />
              </label>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button onClick={submit} disabled={save.pending}>
                {save.pending ? "Saving" : "Save changes"}
              </Button>
            </DialogFooter>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

export function UpdateSalaryDialog({
  employeeId,
  currentBasic,
  onOpenChange,
}: {
  employeeId: string | null;
  currentBasic: number;
  onOpenChange: (v: boolean) => void;
}) {
  const actor = useActor();
  const e = employeeById(employeeId);
  const first = employeeId ? earliestSalaryMonth(employeeId) : monthKey(0);
  const months = [0, 1, 2, 3].map((i) => {
    const [y, m] = first.split("-").map(Number);
    const d = new Date(y!, m! - 1 + i, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  });
  const [amount, setAmount] = useState<number | "">("");
  const [month, setMonth] = useState(first);
  const [reason, setReason] = useState<SalaryReason>("Annual increment");
  const [note, setNote] = useState("");
  const [tried, setTried] = useState(false);
  const save = useMutation(updateSalary);
  useEffect(() => {
    if (employeeId) {
      setAmount("");
      setMonth(first);
      setReason("Annual increment");
      setNote("");
      setTried(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [employeeId]);
  const lvl = e ? levelById(e.levelId) : undefined;
  const change = amount ? (Number(amount) - currentBasic) / currentBasic : 0;
  const submit = async () => {
    setTried(true);
    if (!amount || !employeeId) return;
    const r = await withToast(
      save.run({ employeeId, amount: Number(amount), effectiveMonth: month, reason, note }, actor),
      `Salary updated from ${fmtMonth(month)}`,
    );
    if (r.ok) onOpenChange(false);
  };
  return (
    <Dialog open={!!employeeId} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Update salary</DialogTitle>
          <DialogDescription>
            {e?.fullName}, {lvl?.name} ({lvl?.grade}). Current basic salary {idr(currentBasic)}.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-5">
          <Field
            label="New basic salary"
            htmlFor="sal-amount"
            error={tried && !amount ? "Enter the new basic salary." : null}
            hint={
              amount
                ? `${change >= 0 ? "+" : ""}${(change * 100).toFixed(1)}% change. Band ${idr(lvl?.salaryMin ?? 0)} to ${idr(lvl?.salaryMax ?? 0)}.`
                : `Band ${idr(lvl?.salaryMin ?? 0)} to ${idr(lvl?.salaryMax ?? 0)}.`
            }
          >
            <MoneyInput
              id="sal-amount"
              value={amount}
              onChange={setAmount}
              invalid={tried && !amount}
            />
          </Field>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Effective from payroll" hint="Earlier months are already closed.">
              <MonthSelect
                value={month}
                onChange={setMonth}
                months={months}
                className="h-10 w-full"
              />
            </Field>
            <Field label="Reason">
              <Select value={reason} onValueChange={(v) => setReason(v as SalaryReason)}>
                <SelectTrigger className="h-10">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SALARY_REASONS.map((r) => (
                    <SelectItem key={r} value={r}>
                      {r}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>
          <Field label="Note" htmlFor="sal-note">
            <Textarea
              id="sal-note"
              rows={2}
              value={note}
              onChange={(ev) => setNote(ev.target.value)}
              placeholder="For example: Promotion letter no. 041/HC/XII/2026"
            />
          </Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={save.pending}>
            {save.pending ? "Saving" : "Update salary"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function SalaryHistoryList({ employeeId }: { employeeId: string }) {
  const h = useApi(() => getSalaryHistory(employeeId), [employeeId]);
  if (!h.data) return <p className="py-6 text-center text-sm text-muted-foreground">Loading</p>;
  return (
    <ol className="relative space-y-4 border-l pl-5">
      {h.data.map((c) => (
        <li key={c.id} className="relative">
          <span className="absolute -left-[1.6rem] top-1 h-2.5 w-2.5 rounded-full border-2 border-card bg-plum" />
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-sm font-medium text-foreground">{idr(c.amount)}</p>
            <p className="text-xs text-muted-foreground">From {fmtMonth(c.effectiveMonth)}</p>
          </div>
          <p className="text-xs text-muted-foreground">
            {c.reason}
            {c.previous
              ? `, ${c.amount >= c.previous ? "+" : ""}${(((c.amount - c.previous) / c.previous) * 100).toFixed(1)}% from ${idr(c.previous)}`
              : ""}
          </p>
          {c.note ? <p className="mt-0.5 text-xs text-foreground">{c.note}</p> : null}
        </li>
      ))}
    </ol>
  );
}
