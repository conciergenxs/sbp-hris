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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useApi, useMutation } from "@/lib/use-api";
import { addRunAdjustment, listComponents } from "@/lib/api/payroll";
import {
  EmployeePicker,
  Field,
  MoneyInput,
  useActor,
  withToast,
} from "@/components/payroll/common";

type Kind = "Bonus" | "Allowance" | "Deduction";

const DEFAULT_LABEL: Record<Kind, string> = {
  Bonus: "Performance bonus",
  Allowance: "One-time allowance",
  Deduction: "One-time deduction",
};

export function AdjustmentDialog({
  runId,
  employeeIds,
  open,
  onOpenChange,
  initialEmployeeId,
}: {
  runId: string;
  employeeIds: string[];
  open: boolean;
  onOpenChange: (v: boolean) => void;
  initialEmployeeId?: string;
}) {
  const actor = useActor();
  const [employeeId, setEmployeeId] = useState("");
  const [kind, setKind] = useState<Kind>("Bonus");
  const [label, setLabel] = useState(DEFAULT_LABEL.Bonus);
  const comps = useApi(() => listComponents(), [open]);
  const oneTime = (comps.data ?? []).filter(
    (c) => !c.builtIn && c.method === "one-time" && c.active,
  );
  const [amount, setAmount] = useState<number | "">("");
  const [taxable, setTaxable] = useState(true);
  const [note, setNote] = useState("");
  const [tried, setTried] = useState(false);
  const save = useMutation(addRunAdjustment);

  useEffect(() => {
    if (open) {
      setEmployeeId(initialEmployeeId ?? "");
      setKind("Bonus");
      setLabel(DEFAULT_LABEL.Bonus);
      setAmount("");
      setTaxable(true);
      setNote("");
      setTried(false);
    }
  }, [open, initialEmployeeId]);

  const errors = {
    employee: !employeeId ? "Choose an employee." : null,
    label: !label.trim() ? "Enter a description." : null,
    amount: !amount ? "Enter an amount." : null,
  };

  const submit = async () => {
    setTried(true);
    if (errors.employee || errors.label || errors.amount) return;
    const r = await withToast(
      save.run(runId, {
        employeeId,
        kind,
        label: label.trim(),
        amount: Number(amount),
        taxable,
        note: note.trim(),
        createdBy: actor,
      }),
      "Adjustment added. Run recalculated",
    );
    if (r.ok) onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add adjustment</DialogTitle>
          <DialogDescription>
            A one-off bonus, allowance or deduction for this period only. The run is recalculated
            when you save.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-5">
          <Field label="Employee" error={tried ? errors.employee : null}>
            <EmployeePicker
              value={employeeId}
              onChange={setEmployeeId}
              filter={(e) => employeeIds.includes(e.id)}
              invalid={tried && !!errors.employee}
            />
          </Field>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Type">
              <Select
                value={kind}
                onValueChange={(v) => {
                  const k = v as Kind;
                  if (label === DEFAULT_LABEL[kind]) setLabel(DEFAULT_LABEL[k]);
                  setKind(k);
                  setTaxable(k !== "Deduction");
                }}
              >
                <SelectTrigger className="h-10">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Bonus">Bonus</SelectItem>
                  <SelectItem value="Allowance">Allowance</SelectItem>
                  <SelectItem value="Deduction">Deduction</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label="Amount" htmlFor="adj-amount" error={tried ? errors.amount : null}>
              <MoneyInput
                id="adj-amount"
                value={amount}
                onChange={setAmount}
                invalid={tried && !!errors.amount}
              />
            </Field>
          </div>
          <Field label="Description" htmlFor="adj-label" error={tried ? errors.label : null}>
            <Input
              id="adj-label"
              // One-time components set up in Salary & Components are offered as names.
              list="adj-presets"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              className="h-10"
            />
            <datalist id="adj-presets">
              {oneTime.map((c) => (
                <option key={c.id} value={c.name} />
              ))}
            </datalist>
          </Field>
          <Field label="Note" htmlFor="adj-note" hint="Shown on the payslip under the line.">
            <Input
              id="adj-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="For example: Q4 sales target achieved"
              className="h-10"
            />
          </Field>
          <label className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5">
            <span>
              <span className="block text-sm font-medium">
                {kind === "Deduction" ? "Reduces taxable income" : "Taxable"}
              </span>
              <span className="block text-xs text-muted-foreground">
                {kind === "Deduction"
                  ? "Turn on for unpaid-pay corrections; leave off for repayments."
                  : "Included in the PPh 21 gross for this month."}
              </span>
            </span>
            <Switch checked={taxable} onCheckedChange={setTaxable} />
          </label>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={save.pending}>
            {save.pending ? "Saving" : "Add adjustment"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
