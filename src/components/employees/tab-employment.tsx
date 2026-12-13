import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRightLeft, Info } from "lucide-react";
import { toast } from "sonner";
import { DetailList, Panel } from "@/components/app/page";
import { EmployeeCell } from "@/components/app/person";
import { StatusBadge } from "@/components/app/status-badge";
import { Input } from "@/components/ui/input";
import { Field, SelectField, EmployeePicker, errorMessage } from "@/components/employees/fields";
import {
  EditSheet,
  SectionCard,
  type ProfileTabContext,
  SECTION_GROUP,
} from "@/components/employees/profile-shared";
import { approvalChain, updateEmployment, type EmploymentPatch } from "@/lib/api/employees";
import { EmploymentStatus as EmploymentStatusBadge } from "@/components/employees/ui";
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
import { employeeById, SCHEDULES, type Employee, type ScheduleId } from "@/mocks/data/employees";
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

export function EmploymentTab({ profile, canEdit, session }: ProfileTabContext) {
  const e = profile.employee;
  const [open, setOpen] = useState(false);
  const end = e.status === "Probation" ? e.probationEnd : e.contractEnd;
  const t = profile.pendingTransfer;
  const chain = approvalChain(e.id);
  return (
    <div className="grid gap-5">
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
      <div className={SECTION_GROUP}>
        <SectionCard
          title="Employment data"
          onEdit={canEdit && e.active ? () => setOpen(true) : undefined}
        >
          <DetailList
            columns={3}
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
              { label: "Employment status", value: <EmploymentStatusBadge status={e.status} /> },
              {
                label: e.status === "Probation" ? "Probation ends" : "Contract ends",
                value: end ? fmtDate(end) : e.status === "Permanent" ? "No end date (PKWTT)" : "-",
              },
              {
                label: "Join date",
                value: (
                  <>
                    {fmtDate(e.joinDate)}
                    <span className="text-muted-foreground">
                      {" "}
                      ({fmtTenure(e.joinDate, e.active ? null : e.resignDate)})
                    </span>
                  </>
                ),
              },
              { label: "Work schedule", value: scheduleName(e.scheduleId) },
              {
                label: "ESS account",
                value:
                  e.ess === "Active" ? (
                    <StatusBadge tone="success">Active</StatusBadge>
                  ) : (
                    <StatusBadge tone={e.ess === "Invited" ? "info" : "warning"}>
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
        <Panel
          title="Reporting line"
          description="Who approves this employee's time off, overtime and claims, and who reports to them"
        >
          <div className="grid gap-8 md:grid-cols-2">
            <div>
              <p className="mb-3 text-[13px] font-medium text-muted-foreground">Approval line</p>
              {chain.length ? (
                <ol className="space-y-3">
                  {chain.map((id, i) => {
                    const a = employeeById(id);
                    if (!a) return null;
                    return (
                      <li key={id} className="flex items-center gap-3">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-muted text-[12px] font-semibold text-muted-foreground tabular">
                          {i + 1}
                        </span>
                        <EmployeeCell
                          employee={a}
                          size={32}
                          sub={`${positionName(a.positionId)}${i === 0 && profile.manager?.id === id ? ", manager" : ""}`}
                        />
                      </li>
                    );
                  })}
                </ol>
              ) : (
                <p className="text-sm text-muted-foreground">
                  No approver. Requests from this employee are approved by HR directly.
                </p>
              )}
            </div>
            <div>
              <p className="mb-3 text-[13px] font-medium text-muted-foreground">
                Direct reports
                {profile.directReports.length ? (
                  <span className="ml-1.5 rounded-full bg-muted px-1.5 text-[12px] tabular">
                    {profile.directReports.length}
                  </span>
                ) : null}
              </p>
              {profile.directReports.length ? (
                <ul className="max-h-72 space-y-3 overflow-y-auto">
                  {profile.directReports.map((d) => (
                    <li key={d.id}>
                      <EmployeeCell employee={d} size={32} sub={positionName(d.positionId)} />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">Nobody reports to this employee.</p>
              )}
            </div>
          </div>
        </Panel>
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
      contractEnd: f.status === "Contract" || f.status === "Apprentice" ? f.endDate : null,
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
      <p className="mb-5 flex gap-2 text-[14px] text-muted-foreground">
        <Info className="mt-0.5 h-4 w-4 shrink-0" />
        For corrections only. Promotions and moves go through a transfer.
      </p>
      <div className="grid gap-5 sm:grid-cols-2">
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
