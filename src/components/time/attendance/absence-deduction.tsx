/**
 * Absence deduction: scheduled days without a clock-in, turned into time off
 * (Talenta: Attendance › Absence deduction › Mark as Time-Off).
 */
import { useMemo, useState } from "react";
import { CalendarMinus, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { DataTable, type Column } from "@/components/app/data-table";
import { companyColumn } from "@/components/app/company";
import { EmployeeCell } from "@/components/app/person";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useApi, useMutation } from "@/lib/use-api";
import { useScope, useSession } from "@/lib/session";
import {
  annualLeft,
  deductionPolicies,
  listAbsences,
  markAbsencesAsTimeOff,
  type AbsenceRow,
} from "@/lib/api/time-absence";
import { employeeById } from "@/mocks/data/employees";
import { fmtDateDay, num } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * Unexplained absent days for a month, shown inside Monthly recap when the
 * "With absences" card is picked. Tick days and mark them as time off.
 */
export function AbsenceDeductionView({
  from,
  to,
  companyId,
}: {
  from: string;
  to: string;
  companyId: string;
}) {
  const scope = useScope();
  const { data, loading } = useApi(() => listAbsences(from, to), [from, to]);
  const [picked, setPicked] = useState<{ rows: AbsenceRow[]; clear: () => void } | null>(null);

  const rows = useMemo(
    () =>
      data
        ? scope
            .byEmployee(data)
            .filter(
              (r) => companyId === "all" || employeeById(r.employeeId)?.entityId === companyId,
            )
        : undefined,
    [data, scope, companyId],
  );

  const columns: Column<AbsenceRow>[] = [
    {
      key: "employee",
      header: "Employee",
      cell: (r) => <EmployeeCell employeeId={r.employeeId} />,
      sort: (r) => employeeById(r.employeeId)?.fullName,
      csv: (r) => employeeById(r.employeeId)?.fullName,
    },
    companyColumn((r) => employeeById(r.employeeId)?.entityId),
    {
      key: "empid",
      header: "Employee ID",
      cell: (r) => (
        <span className="whitespace-nowrap">{employeeById(r.employeeId)?.employeeId}</span>
      ),
      sort: (r) => employeeById(r.employeeId)?.employeeId,
      csv: (r) => employeeById(r.employeeId)?.employeeId,
    },
    {
      key: "date",
      header: "Absent on",
      cell: (r) => <span className="whitespace-nowrap">{fmtDateDay(r.date)}</span>,
      sort: (r) => r.date,
      csv: (r) => r.date,
    },
    {
      key: "shift",
      header: "Shift",
      cell: (r) => (
        <span className="whitespace-nowrap">
          {r.shiftName}
          {r.scheduleIn ? (
            <span className="text-muted-foreground tabular">
              {" "}
              {r.scheduleIn} to {r.scheduleOut}
            </span>
          ) : null}
        </span>
      ),
      sort: (r) => r.shiftName,
    },
    {
      key: "balance",
      header: "Annual leave left",
      cell: (r) => {
        const left = annualLeft(r.employeeId);
        return (
          <span className={cn("tabular", left <= 0 && "text-danger")}>
            {num(left)} {Math.abs(left) === 1 ? "day" : "days"}
          </span>
        );
      },
      sort: (r) => annualLeft(r.employeeId),
    },
  ];

  return (
    <>
      <DataTable
        layout="detached"
        rows={rows}
        loading={loading}
        columns={columns}
        rowKey={(r) => r.id}
        searchText={(r) => {
          const e = employeeById(r.employeeId);
          return `${e?.fullName} ${e?.employeeId}`;
        }}
        searchPlaceholder="Search employees"
        selectable
        bulkActions={(sel, clear) => (
          <Button size="sm" onClick={() => setPicked({ rows: sel, clear })}>
            <CalendarMinus /> Mark as time off
          </Button>
        )}
        exportName={`absences-${from}-to-${to}`}
        initialSort={{ key: "date", dir: "desc" }}
        emptyTitle="No unexplained absences"
        emptyDescription="Every scheduled day in this period has a clock-in or time off."
      />
      <MarkDialog picked={picked} onClose={() => setPicked(null)} />
    </>
  );
}

function MarkDialog({
  picked,
  onClose,
}: {
  picked: { rows: AbsenceRow[]; clear: () => void } | null;
  onClose: () => void;
}) {
  const session = useSession();
  const m = useMutation(markAbsencesAsTimeOff);
  const policies = deductionPolicies();
  const [policyId, setPolicyId] = useState(policies[0]?.id ?? "");
  const [error, setError] = useState<string | null>(null);
  const n = picked?.rows.length ?? 0;
  const people = new Set(picked?.rows.map((r) => r.employeeId)).size;

  return (
    <Dialog
      open={!!picked}
      onOpenChange={(o) => {
        if (!o) {
          setError(null);
          onClose();
        }
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Mark as time off</DialogTitle>
          <DialogDescription>
            {num(n)} absent {n === 1 ? "day" : "days"} for {num(people)}{" "}
            {people === 1 ? "employee" : "employees"}. The days are deducted from the policy you
            pick and show its code in attendance.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label>Deduct from</Label>
          <RadioGroup value={policyId} onValueChange={setPolicyId} className="gap-2">
            {policies.map((p) => (
              <label
                key={p.id}
                className={cn(
                  "flex cursor-pointer items-start gap-3 rounded-lg border p-3",
                  policyId === p.id && "border-primary bg-magenta-soft/40",
                )}
              >
                <RadioGroupItem value={p.id} className="mt-0.5" />
                <span>
                  <span className="block text-sm font-medium">
                    {p.name} <span className="text-muted-foreground">({p.code})</span>
                  </span>
                  <span className="block text-[13px] text-muted-foreground">
                    {p.tracksBalance
                      ? "Reduces the annual leave balance."
                      : "Paid as a deduction in payroll."}
                  </span>
                </span>
              </label>
            ))}
          </RadioGroup>
          {error ? <p className="text-sm text-danger">{error}</p> : null}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={m.pending || !picked}
            onClick={async () => {
              if (!picked) return;
              try {
                const done = await m.run(
                  picked.rows.map((r) => ({ employeeId: r.employeeId, date: r.date })),
                  policyId,
                  session.employee.id,
                );
                toast.success(
                  `${num(done)} ${done === 1 ? "day" : "days"} marked as ${policies.find((p) => p.id === policyId)?.name.toLowerCase()}`,
                );
                picked.clear();
                onClose();
              } catch (e) {
                setError(e instanceof Error ? e.message : "Something went wrong");
              }
            }}
          >
            {m.pending ? <Loader2 className="animate-spin" /> : null}
            Mark {num(n)} as time off
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
