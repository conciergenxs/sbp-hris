import { useEffect, useState } from "react";
import { Lock } from "lucide-react";
import { toast } from "sonner";
import { DetailList } from "@/components/app/page";
import { Input } from "@/components/ui/input";
import { Field, SelectField, MoneyInput, errorMessage } from "@/components/employees/fields";
import {
  EditSheet,
  SectionCard,
  mask,
  type ProfileTabContext,
} from "@/components/employees/profile-shared";
import { updatePayroll } from "@/lib/api/employees";
import { useMutation } from "@/lib/use-api";
import { branchById, departmentById, entityById, levelById } from "@/mocks/data/company";
import type { Employee } from "@/mocks/data/employees";
import { fmtDate, idr } from "@/lib/format";

const PTKP = ["TK/0", "TK/1", "TK/2", "TK/3", "K/0", "K/1", "K/2", "K/3"];
const BANKS = ["BCA", "Mandiri", "BRI", "BNI", "CIMB Niaga", "Permata", "BTN"];

export function PayrollTab({ profile, canSeePayroll, canEditPayroll }: ProfileTabContext) {
  const e = profile.employee;
  const [open, setOpen] = useState(false);
  const ent = entityById(e.entityId);
  const br = branchById(e.branchId);
  const level = levelById(e.levelId);
  const hidden = "Rp ••••••••";
  const show = (v: string) => (canSeePayroll ? v : hidden);
  const overtime = (level?.rank ?? 9) >= 6;
  return (
    <div className="grid gap-5">
      {!canSeePayroll ? (
        <div className="flex items-center gap-2.5 rounded-xl border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
          <Lock className="h-4 w-4" />
          Salary, bank account and BPJS numbers are visible to payroll admins and Super Admins only.
        </div>
      ) : null}
      <div className="grid gap-5 xl:grid-cols-2">
        <SectionCard
          title="Salary"
          onEdit={canEditPayroll && e.active ? () => setOpen(true) : undefined}
        >
          <DetailList
            items={[
              {
                label: "Basic salary",
                value: <span className="tabular">{show(idr(e.basicSalary))}</span>,
              },
              { label: "Salary type", value: "Monthly" },
              { label: "Site UMK", value: <span className="tabular">{idr(br?.umk ?? 0)}</span> },
              {
                label: "Salary band",
                value:
                  canSeePayroll && level
                    ? `${idr(level.salaryMin)} to ${idr(level.salaryMax)}`
                    : (level?.grade ?? "-"),
              },
              { label: "Payment schedule", value: `Monthly, on the ${ent?.payrollDate ?? 25}th` },
              { label: "Prorate", value: "Based on working days" },
              {
                label: "Overtime",
                value: overtime ? "Eligible (Kepmen 102/2004 formula)" : "Not eligible",
              },
              {
                label: "Cost center",
                value: `${departmentById(e.departmentId)?.costCenter ?? "-"} (${(level?.rank ?? 9) >= 8 ? "direct" : "indirect"})`,
              },
            ]}
          />
        </SectionCard>
        <SectionCard title="Bank account">
          <DetailList
            items={[
              { label: "Bank", value: e.bank.name },
              {
                label: "Account number",
                value: (
                  <span className="tabular">
                    {canSeePayroll ? e.bank.accountNumber : mask(e.bank.accountNumber)}
                  </span>
                ),
              },
              { label: "Account holder", value: e.bank.accountHolder },
              { label: "Payment method", value: "Bank transfer (payroll file)" },
            ]}
          />
        </SectionCard>
        <SectionCard title="Tax configuration">
          <DetailList
            items={[
              { label: "NPWP", value: <span className="tabular">{e.npwp || "-"}</span> },
              { label: "NIK (NPWP 16 digit)", value: <span className="tabular">{e.nik}</span> },
              { label: "PTKP status", value: e.ptkp },
              { label: "Tax method", value: (level?.rank ?? 9) <= 3 ? "Gross up" : "Gross" },
              {
                label: "Employment tax status",
                value:
                  e.status === "Permanent" || e.status === "Probation"
                    ? "Permanent employee (pegawai tetap)"
                    : "Non-permanent employee",
              },
              { label: "Taxable since", value: fmtDate(e.joinDate) },
            ]}
          />
        </SectionCard>
        <SectionCard title="BPJS">
          <DetailList
            items={[
              {
                label: "BPJS Ketenagakerjaan",
                value: (
                  <span className="tabular">
                    {canSeePayroll ? e.bpjsKetenagakerjaan : mask(e.bpjsKetenagakerjaan)}
                  </span>
                ),
              },
              { label: "NPP", value: `${ent?.npp ?? "-"} (JKK ${ent?.jkkRate ?? 0}%)` },
              {
                label: "BPJS Kesehatan",
                value: (
                  <span className="tabular">
                    {canSeePayroll ? e.bpjsKesehatan : mask(e.bpjsKesehatan)}
                  </span>
                ),
              },
              {
                label: "Covered family members",
                value: `${(e.maritalStatus === "Married" ? 1 : 0) + Math.min(3, e.children)} of 4`,
              },
              { label: "JHT", value: "3.7% company, 2% employee" },
              { label: "Jaminan Pensiun", value: "2% company, 1% employee" },
            ]}
          />
        </SectionCard>
      </div>
      {canEditPayroll ? <PayrollSheet open={open} onOpenChange={setOpen} employee={e} /> : null}
    </div>
  );
}

function PayrollSheet({
  open,
  onOpenChange,
  employee: e,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  employee: Employee;
}) {
  const init = () => ({
    basicSalary: e.basicSalary as number | "",
    ptkp: e.ptkp as string,
    bankName: e.bank.name,
    accountNumber: e.bank.accountNumber,
    accountHolder: e.bank.accountHolder,
    bpjsKesehatan: e.bpjsKesehatan,
    bpjsKetenagakerjaan: e.bpjsKetenagakerjaan,
  });
  const [f, setF] = useState(init);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { run, pending } = useMutation(updatePayroll);
  useEffect(() => {
    if (open) {
      setF(init());
      setErrors({});
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const umk = branchById(e.branchId)?.umk ?? 0;
  const submit = async () => {
    const errs: Record<string, string> = {};
    if (f.basicSalary === "" || f.basicSalary < umk)
      errs.salary = `Can't be below the UMK of ${idr(umk)}.`;
    if (!/^\d{8,16}$/.test(f.accountNumber))
      errs.account = "Account number must be 8 to 16 digits.";
    if (!f.accountHolder.trim()) errs.holder = "Account holder is required.";
    if (f.bpjsKesehatan && !/^\d{13}$/.test(f.bpjsKesehatan))
      errs.kes = "BPJS Kesehatan number has 13 digits.";
    if (f.bpjsKetenagakerjaan && !/^\d{11}$/.test(f.bpjsKetenagakerjaan))
      errs.tk = "BPJS Ketenagakerjaan number has 11 digits.";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    try {
      await run(e.id, {
        basicSalary: f.basicSalary as number,
        ptkp: f.ptkp as Employee["ptkp"],
        bank: {
          name: f.bankName,
          accountNumber: f.accountNumber,
          accountHolder: f.accountHolder.toUpperCase(),
        },
        bpjsKesehatan: f.bpjsKesehatan,
        bpjsKetenagakerjaan: f.bpjsKetenagakerjaan,
      });
      toast.success("Payroll info updated");
      onOpenChange(false);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };
  return (
    <EditSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Edit payroll info"
      description="Changes apply from the next payroll run."
      onSave={submit}
      saving={pending}
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Basic salary" required error={errors.salary} className="sm:col-span-2">
          <MoneyInput
            value={f.basicSalary}
            onChange={(v) => setF({ ...f, basicSalary: v })}
            invalid={!!errors.salary}
          />
        </Field>
        <Field label="PTKP status" required>
          <SelectField
            value={f.ptkp}
            onChange={(v) => setF({ ...f, ptkp: v })}
            options={PTKP.map((x) => ({ value: x, label: x }))}
          />
        </Field>
        <Field label="Bank" required>
          <SelectField
            value={f.bankName}
            onChange={(v) => setF({ ...f, bankName: v })}
            options={BANKS.map((x) => ({ value: x, label: x }))}
          />
        </Field>
        <Field label="Account number" required error={errors.account}>
          <Input
            inputMode="numeric"
            value={f.accountNumber}
            onChange={(ev) => setF({ ...f, accountNumber: ev.target.value.replace(/\D/g, "") })}
          />
        </Field>
        <Field label="Account holder" required error={errors.holder}>
          <Input
            value={f.accountHolder}
            onChange={(ev) => setF({ ...f, accountHolder: ev.target.value })}
          />
        </Field>
        <Field label="BPJS Ketenagakerjaan" error={errors.tk}>
          <Input
            inputMode="numeric"
            value={f.bpjsKetenagakerjaan}
            onChange={(ev) =>
              setF({ ...f, bpjsKetenagakerjaan: ev.target.value.replace(/\D/g, "") })
            }
          />
        </Field>
        <Field label="BPJS Kesehatan" error={errors.kes}>
          <Input
            inputMode="numeric"
            value={f.bpjsKesehatan}
            onChange={(ev) => setF({ ...f, bpjsKesehatan: ev.target.value.replace(/\D/g, "") })}
          />
        </Field>
      </div>
    </EditSheet>
  );
}
