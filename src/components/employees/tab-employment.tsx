import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRightLeft, Info } from "lucide-react";
import { toast } from "sonner";
import { DetailList, EmptyState, Panel } from "@/components/app/page";
import { EmployeeCell } from "@/components/app/person";
import { StatusBadge } from "@/components/app/status-badge";
import { Input } from "@/components/ui/input";
import { Field, SelectField, EmployeePicker, errorMessage } from "@/components/employees/fields";
import {
  EditSheet,
  SectionCard,
  type ProfileTabContext,
} from "@/components/employees/profile-shared";
import { updateEmployment, type EmploymentPatch } from "@/lib/api/employees";
import { useMutation } from "@/lib/use-api";
import {
  branches,
  departmentById,
  departments,
  entityById,
  EMPLOYMENT_STATUSES,
  jobLevels,
  jobPositions,
  type EmploymentStatus,
} from "@/mocks/data/company";
import { SCHEDULES, type Employee, type ScheduleId } from "@/mocks/data/employees";
import {
  branchName,
  departmentName,
  entityName,
  levelName,
  positionName,
  scheduleName,
} from "@/mocks/employees/labels";
import { placementSummary } from "@/mocks/employees/labels";
import { fmtDate, fmtTenure } from "@/lib/format";
import { Users } from "lucide-react";

export function EmploymentTab({ profile, canEdit, session }: ProfileTabContext) {
  const e = profile.employee;
  const [open, setOpen] = useState(false);
  const end = e.status === "Probation" ? e.probationEnd : e.contractEnd;
  const t = profile.pendingTransfer;
  return (
    <div className="grid gap-4">
      {t ? (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-info/20 bg-info-soft px-4 py-3 text-sm">
          <ArrowRightLeft className="h-4 w-4 text-info" />
          <span className="flex-1">
            {t.type} {t.status === "pending" ? "waiting for approval" : "scheduled"}:{" "}
            {placementSummary(t.from, t.to)}, effective {fmtDate(t.effectiveDate)}.
          </span>
          <Link
            to="/employees/transfers"
            search={{ open: t.id }}
            className="text-sm font-medium text-primary hover:underline"
          >
            View transfer
          </Link>
        </div>
      ) : null}
      <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <SectionCard
          title="Employment data"
          onEdit={canEdit && e.active ? () => setOpen(true) : undefined}
        >
          <DetailList
            items={[
              { label: "Employee ID", value: <span className="tabular">{e.employeeId}</span> },
              { label: "Company", value: entityName(e.entityId) },
              { label: "Site", value: branchName(e.branchId) },
              {
                label: "Department",
                value: `${departmentName(e.departmentId)} (${departmentById(e.departmentId)?.costCenter ?? "-"})`,
              },
              { label: "Job position", value: positionName(e.positionId) },
              { label: "Job level and grade", value: levelName(e.levelId) },
              { label: "Employment status", value: <StatusBadge>{e.status}</StatusBadge> },
              {
                label: e.status === "Probation" ? "Probation ends" : "Contract ends",
                value: end ? fmtDate(end) : e.status === "Permanent" ? "No end date (PKWTT)" : "-",
              },
              { label: "Join date", value: fmtDate(e.joinDate) },
              {
                label: "Length of service",
                value: fmtTenure(e.joinDate, e.active ? null : e.resignDate),
              },
              { label: "Work schedule", value: scheduleName(e.scheduleId) },
              {
                label: "ESS account",
                value: (
                  <StatusBadge
                    tone={e.ess === "Active" ? "success" : e.ess === "Invited" ? "info" : "neutral"}
                  >
                    {e.ess}
                  </StatusBadge>
                ),
              },
              ...(e.resignDate
                ? [
                    { label: "Last working day", value: fmtDate(e.resignDate) },
                    { label: "Resignation reason", value: e.resignReason ?? "-" },
                  ]
                : []),
            ]}
          />
        </SectionCard>
        <div className="grid content-start gap-4">
          <Panel title="Manager" description="Approves time off, overtime and claims">
            {profile.manager ? (
              <EmployeeCell employee={profile.manager} size={36} />
            ) : (
              <p className="text-sm text-muted-foreground">
                No manager set. This employee is at the top of the reporting line.
              </p>
            )}
          </Panel>
          <Panel
            title="Direct reports"
            description={
              profile.directReports.length ? `${profile.directReports.length} people` : undefined
            }
            bodyClassName={profile.directReports.length ? "p-0" : undefined}
          >
            {profile.directReports.length ? (
              <ul className="max-h-80 divide-y overflow-y-auto">
                {profile.directReports.map((r) => (
                  <li key={r.id} className="px-5 py-2.5">
                    <EmployeeCell employee={r} size={30} />
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState icon={Users} title="No direct reports" className="py-6" />
            )}
          </Panel>
        </div>
      </div>
      <EmploymentSheet
        open={open}
        onOpenChange={setOpen}
        employee={e}
        allowedEntityIds={session.allowedEntities.map((x) => x.id)}
      />
    </div>
  );
}

function EmploymentSheet({
  open,
  onOpenChange,
  employee: e,
  allowedEntityIds,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  employee: Employee;
  allowedEntityIds: string[];
}) {
  const init = () => ({
    branchId: e.branchId,
    departmentId: e.departmentId,
    positionId: e.positionId,
    levelId: e.levelId,
    status: e.status,
    joinDate: e.joinDate,
    endDate: (e.status === "Probation" ? e.probationEnd : e.contractEnd) ?? "",
    managerId: e.managerId,
    scheduleId: e.scheduleId,
  });
  const [f, setF] = useState(init);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { run, pending } = useMutation(updateEmployment);
  useEffect(() => {
    if (open) {
      setF(init());
      setErrors({});
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const entityId = branches.find((b) => b.id === f.branchId)?.entityId;
  const submit = async () => {
    const errs: Record<string, string> = {};
    if (f.status !== "Permanent" && !f.endDate) errs.endDate = "Set the end date.";
    if (!f.joinDate) errs.joinDate = "Join date is required.";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    const patch: EmploymentPatch = {
      branchId: f.branchId,
      departmentId: f.departmentId,
      positionId: f.positionId,
      levelId: f.levelId,
      status: f.status,
      joinDate: f.joinDate,
      managerId: f.managerId,
      scheduleId: f.scheduleId,
      contractEnd: f.status === "Contract" || f.status === "Internship" ? f.endDate : null,
      probationEnd: f.status === "Probation" ? f.endDate : null,
    };
    try {
      await run(e.id, patch);
      toast.success("Employment data updated");
      onOpenChange(false);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };
  return (
    <EditSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Edit employment data"
      onSave={submit}
      saving={pending}
    >
      <div className="mb-4 flex gap-2.5 rounded-lg border bg-muted/40 px-3 py-2.5 text-xs text-muted-foreground">
        <Info className="mt-0.5 h-4 w-4 shrink-0" />
        <span>
          Use this to correct data. For promotions, moves and status changes, create a transfer so
          the change is approved and kept in the employee's history.
        </span>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Site" required hint={entityId ? entityById(entityId)?.legalName : undefined}>
          <SelectField
            value={f.branchId}
            onChange={(v) => setF({ ...f, branchId: v })}
            options={branches
              .filter((b) => allowedEntityIds.includes(b.entityId))
              .map((b) => ({ value: b.id, label: b.name }))}
          />
        </Field>
        <Field label="Department" required>
          <SelectField
            value={f.departmentId}
            onChange={(v) => setF({ ...f, departmentId: v })}
            options={departments
              .filter((d) => !entityId || d.entityIds.includes(entityId))
              .map((d) => ({ value: d.id, label: d.name }))}
          />
        </Field>
        <Field label="Job position" required>
          <SelectField
            value={f.positionId}
            onChange={(v) =>
              setF({
                ...f,
                positionId: v,
                levelId: jobPositions.find((p) => p.id === v)?.levelId ?? f.levelId,
              })
            }
            options={jobPositions
              .filter((p) => p.departmentId === f.departmentId)
              .map((p) => ({ value: p.id, label: p.name }))}
            placeholder="Select position"
          />
        </Field>
        <Field label="Job level" required>
          <SelectField
            value={f.levelId}
            onChange={(v) => setF({ ...f, levelId: v })}
            options={jobLevels.map((l) => ({ value: l.id, label: `${l.name} (${l.grade})` }))}
          />
        </Field>
        <Field label="Employment status" required>
          <SelectField
            value={f.status}
            onChange={(v) => setF({ ...f, status: v as EmploymentStatus })}
            options={EMPLOYMENT_STATUSES.map((s) => ({ value: s, label: s }))}
          />
        </Field>
        {f.status !== "Permanent" ? (
          <Field
            label={f.status === "Probation" ? "Probation end" : "Contract end"}
            required
            error={errors.endDate}
          >
            <Input
              type="date"
              value={f.endDate}
              onChange={(ev) => setF({ ...f, endDate: ev.target.value })}
            />
          </Field>
        ) : (
          <div className="hidden sm:block" />
        )}
        <Field label="Join date" required error={errors.joinDate}>
          <Input
            type="date"
            value={f.joinDate}
            onChange={(ev) => setF({ ...f, joinDate: ev.target.value })}
          />
        </Field>
        <Field label="Work schedule" required>
          <SelectField
            value={f.scheduleId}
            onChange={(v) => setF({ ...f, scheduleId: v as ScheduleId })}
            options={SCHEDULES.map((s) => ({ value: s.id, label: s.name }))}
          />
        </Field>
        <Field label="Manager" className="sm:col-span-2">
          <EmployeePicker
            value={f.managerId}
            onChange={(v) => setF({ ...f, managerId: v })}
            filter={(x) => x.id !== e.id}
          />
        </Field>
      </div>
    </EditSheet>
  );
}
