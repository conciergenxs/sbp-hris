import { SHOW_COST_CENTER, SHOW_SALARY_BAND, SHOW_UMK } from "@/lib/features";
import { useEffect, useState } from "react";
import { Lock, TrendingUp } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Field, SelectField, errorMessage } from "@/components/employees/fields";
import { EditSheet, mask, type ProfileTabContext } from "@/components/employees/profile-shared";
import {
  Fields,
  ProfileCard,
  ProfileSection,
  SectionAction,
} from "@/components/employees/profile-layout";
import { Link } from "@tanstack/react-router";
import { familyOf } from "@/mocks/employees/store";
import { updatePayroll } from "@/lib/api/employees";
import { useMutation } from "@/lib/use-api";
import { branchById, departmentById, entityById, levelById } from "@/mocks/data/company";
import type { Employee } from "@/mocks/data/employees";
import { fmtDate, idr } from "@/lib/format";
import { currentSalary } from "@/mocks/payroll/salary";
import { SalaryHistoryList, UpdateSalaryDialog } from "@/components/payroll/component-dialogs";
import { PAYROLL_SETTINGS } from "@/mocks/payroll/config";
import { overtimeEligible } from "@/mocks/time/overtime-source";

const BANKS = ["BCA", "Mandiri", "BRI", "BNI", "CIMB Niaga", "Permata", "BTN"];

export function PayrollTab({ profile, canSeePayroll, canEditPayroll }: ProfileTabContext) {
  const e = profile.employee;
  const [sheet, setSheet] = useState<SheetKind | null>(null);
  const [updating, setUpdating] = useState(false);
  const covered = familyOf(e).filter((m) => m.bpjsCovered);
  const ent = entityById(e.entityId);
  const br = branchById(e.branchId);
  const level = levelById(e.levelId);
  const hidden = "Rp ••••••••";
  const show = (v: string) => (canSeePayroll ? v : hidden);
  const overtime = overtimeEligible(e);
  const canEdit = canEditPayroll && e.active;
  return (
    <div className="grid gap-5">
      {!canSeePayroll ? (
        <div className="flex items-center gap-2.5 rounded-xl border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
          <Lock className="h-4 w-4" />
          Salary, bank account and BPJS numbers are visible to payroll admins and Super Admins only.
        </div>
      ) : null}
      <ProfileCard>
        <ProfileSection
          title="Salary"
          action={
            canEdit ? (
              // Changes go into the salary history payroll reads, so every screen agrees.
              <SectionAction
                onClick={() => setUpdating(true)}
                label="Update salary"
                icon={<TrendingUp />}
              />
            ) : null
          }
        >
          <Fields
            items={[
              {
                label: "Basic salary",
                value: <span className="tabular">{show(idr(currentSalary(e.id)))}</span>,
              },
              { label: "Paid", value: `Monthly, on the ${ent?.payrollDate ?? 25}th` },
              { label: "Overtime", value: overtime ? "Eligible" : "Not eligible" },
              ...(SHOW_UMK
                ? [
                    {
                      label: "Site UMK",
                      value: <span className="tabular">{idr(br?.umk ?? 0)}</span>,
                    },
                  ]
                : []),
              ...(SHOW_SALARY_BAND
                ? [
                    {
                      label: "Salary band",
                      value:
                        canSeePayroll && level
                          ? `${idr(level.salaryMin)} to ${idr(level.salaryMax)}`
                          : (level?.grade ?? "-"),
                    },
                  ]
                : []),
              ...(SHOW_COST_CENTER
                ? [
                    {
                      label: "Cost center",
                      value: `${departmentById(e.departmentId)?.costCenter ?? "-"} (${(level?.rank ?? 9) >= 8 ? "direct" : "indirect"})`,
                    },
                  ]
                : []),
            ]}
          />
        </ProfileSection>
        {canSeePayroll ? (
          <ProfileSection title="Salary history">
            <SalaryHistoryList key={String(updating)} employeeId={e.id} />
          </ProfileSection>
        ) : null}
        <ProfileSection
          title="Bank account"
          action={canEdit ? <SectionAction onClick={() => setSheet("bank")} /> : null}
        >
          <Fields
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
            ]}
          />
        </ProfileSection>
        <ProfileSection
          title="Tax"
          action={canEdit ? <SectionAction onClick={() => setSheet("tax")} /> : null}
        >
          <Fields
            items={[
              {
                label: "PTKP status",
                value: (
                  <span className="inline-flex items-baseline gap-2">
                    {e.ptkp}
                    <Link
                      to="/employees/ptkp-adjustment"
                      className="text-[13px] font-normal text-primary hover:underline"
                    >
                      Change
                    </Link>
                  </span>
                ),
              },
              { label: "NPWP", value: e.npwp ? <span className="tabular">{e.npwp}</span> : null },
              { label: "Tax method", value: PAYROLL_SETTINGS.taxMethod },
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
        </ProfileSection>
        <ProfileSection
          title="BPJS"
          action={canEdit ? <SectionAction onClick={() => setSheet("bpjs")} /> : null}
        >
          <Fields
            items={[
              {
                label: "BPJS Ketenagakerjaan",
                value: e.bpjsKetenagakerjaan ? (
                  <span className="tabular">
                    {canSeePayroll ? e.bpjsKetenagakerjaan : mask(e.bpjsKetenagakerjaan)}
                  </span>
                ) : (
                  <span className="font-normal text-muted-foreground">Not registered yet</span>
                ),
              },
              {
                label: "BPJS Kesehatan",
                value: e.bpjsKesehatan ? (
                  <span className="tabular">
                    {canSeePayroll ? e.bpjsKesehatan : mask(e.bpjsKesehatan)}
                  </span>
                ) : (
                  <span className="font-normal text-muted-foreground">Not registered yet</span>
                ),
              },
              {
                label: "Covered family members",
                value: covered.length
                  ? `${covered.length} (${covered.map((m) => m.relation.toLowerCase()).join(", ")})`
                  : "None",
              },
              {
                label: "Company NPP",
                value: (
                  <span className="tabular">
                    {ent?.npp ?? "-"}, JKK {ent?.jkkRate ?? 0}%
                  </span>
                ),
              },
            ]}
          />
        </ProfileSection>
      </ProfileCard>
      {canEditPayroll ? (
        <PayrollSheet kind={sheet} onClose={() => setSheet(null)} employee={e} />
      ) : null}
      {canEdit ? (
        <UpdateSalaryDialog
          employeeId={updating ? e.id : null}
          currentBasic={currentSalary(e.id)}
          onOpenChange={(v) => !v && setUpdating(false)}
        />
      ) : null}
    </div>
  );
}

type SheetKind = "bank" | "tax" | "bpjs";

const SHEET_TITLE: Record<SheetKind, string> = {
  bank: "Edit bank account",
  tax: "Edit tax",
  bpjs: "Edit BPJS",
};

/** One sheet per card: bank account, tax (NPWP) or BPJS numbers. */
function PayrollSheet({
  kind,
  onClose,
  employee: e,
}: {
  kind: SheetKind | null;
  onClose: () => void;
  employee: Employee;
}) {
  const init = () => ({
    bankName: e.bank.name,
    accountNumber: e.bank.accountNumber,
    accountHolder: e.bank.accountHolder,
    npwp: e.npwp,
    bpjsKesehatan: e.bpjsKesehatan,
    bpjsKetenagakerjaan: e.bpjsKetenagakerjaan,
  });
  const [f, setF] = useState(init);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { run, pending } = useMutation(updatePayroll);
  useEffect(() => {
    if (kind) {
      setF(init());
      setErrors({});
    }
  }, [kind]); // eslint-disable-line react-hooks/exhaustive-deps
  const submit = async () => {
    const errs: Record<string, string> = {};
    if (kind === "bank") {
      if (!/^\d{8,16}$/.test(f.accountNumber))
        errs.account = "Account number must be 8 to 16 digits.";
      if (!f.accountHolder.trim()) errs.holder = "Account holder is required.";
    }
    if (
      kind === "tax" &&
      f.npwp &&
      !/^(\d{2}\.\d{3}\.\d{3}\.\d-\d{3}\.\d{3}|\d{15,16})$/.test(f.npwp)
    )
      errs.npwp = "Use the 15-digit format 00.000.000.0-000.000 or the 16-digit NIK.";
    if (kind === "bpjs") {
      if (f.bpjsKesehatan && !/^\d{13}$/.test(f.bpjsKesehatan))
        errs.kes = "BPJS Kesehatan number has 13 digits.";
      if (f.bpjsKetenagakerjaan && !/^\d{11}$/.test(f.bpjsKetenagakerjaan))
        errs.tk = "BPJS Ketenagakerjaan number has 11 digits.";
    }
    setErrors(errs);
    if (Object.keys(errs).length) return;
    try {
      await run(
        e.id,
        kind === "bank"
          ? {
              bank: {
                name: f.bankName,
                accountNumber: f.accountNumber,
                accountHolder: f.accountHolder.toUpperCase(),
              },
            }
          : kind === "tax"
            ? { npwp: f.npwp.trim() }
            : { bpjsKesehatan: f.bpjsKesehatan, bpjsKetenagakerjaan: f.bpjsKetenagakerjaan },
      );
      toast.success(
        kind === "bank" ? "Bank account updated" : kind === "tax" ? "Tax updated" : "BPJS updated",
      );
      onClose();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };
  return (
    <EditSheet
      open={!!kind}
      onOpenChange={(v) => !v && onClose()}
      title={kind ? SHEET_TITLE[kind] : ""}
      description={kind === "bank" ? "The next payroll run pays into this account." : undefined}
      onSave={submit}
      saving={pending}
    >
      {kind === "bank" ? (
        <div className="grid gap-5">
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
        </div>
      ) : kind === "tax" ? (
        <div className="grid gap-5">
          <Field
            label="NPWP"
            error={errors.npwp}
            hint="Without NPWP, PPh 21 is withheld at 20% higher."
          >
            <Input value={f.npwp} onChange={(ev) => setF({ ...f, npwp: ev.target.value })} />
          </Field>
          <p className="text-sm text-muted-foreground">
            PTKP status changes through Tax Status Adjustment and takes effect on 1 January.
          </p>
        </div>
      ) : kind === "bpjs" ? (
        <div className="grid gap-5">
          <Field label="BPJS Ketenagakerjaan number" error={errors.tk}>
            <Input
              inputMode="numeric"
              value={f.bpjsKetenagakerjaan}
              onChange={(ev) =>
                setF({ ...f, bpjsKetenagakerjaan: ev.target.value.replace(/\D/g, "").slice(0, 11) })
              }
            />
          </Field>
          <Field label="BPJS Kesehatan number" error={errors.kes}>
            <Input
              inputMode="numeric"
              value={f.bpjsKesehatan}
              onChange={(ev) =>
                setF({ ...f, bpjsKesehatan: ev.target.value.replace(/\D/g, "").slice(0, 13) })
              }
            />
          </Field>
        </div>
      ) : null}
    </EditSheet>
  );
}
