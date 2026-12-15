import { useEffect, useMemo, useState } from "react";
import { SheetActions } from "@/components/app/sheet-actions";
import { ApprovalSteps } from "@/components/employees/approval-steps";
import {
  Banner,
  DetailBody,
  DetailHeader,
  Section,
  type BannerTone,
} from "@/components/time/detail-sheet";
import { ArrowRight, Check, X } from "lucide-react";
import { DataTable, type Column } from "@/components/app/data-table";
import { EmployeeCell } from "@/components/app/person";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { DecisionDialog, RequestBadge, ShiftChip } from "@/components/time/shared";
import { fmtDate, fmtDateDay, fmtRelative } from "@/lib/format";
import { useApi, useMutation } from "@/lib/use-api";
import { useScope, useSession } from "@/lib/session";
import { decideShiftChange, listShiftChanges, type ShiftChangeRequest } from "@/lib/api/time";
import { employeeById } from "@/mocks/data/employees";
import { shiftByCode } from "@/mocks/time/shifts";

/**
 * Shift changes employees request in the app, for HR to decide. HR doesn't
 * file them here: a schedule is changed directly in the Schedule tab.
 */
export function ShiftRequestsView({ focusId }: { focusId?: string }) {
  const session = useSession();
  const scope = useScope();
  const { data, loading } = useApi(listShiftChanges, []);
  const [openId, setOpenId] = useState<string | null>(focusId ?? null);
  const [decision, setDecision] = useState<{ id: string; d: "approved" | "rejected" } | null>(null);
  const decide = useMutation(decideShiftChange);
  useEffect(() => {
    if (focusId) setOpenId(focusId);
  }, [focusId]);
  const all = useMemo(() => scope.byEmployee(data ?? []), [data, scope]);
  const pending = all.filter((r) => r.status === "pending").length;
  const [filterValues, setFilterValues] = useState<Record<string, string>>({});
  // Opens on "Waiting for approval" when anything waits; the other statuses are one pick away.
  const effectiveFilters = useMemo(
    () =>
      filterValues.status === undefined && data
        ? { ...filterValues, status: pending ? "pending" : "__all" }
        : filterValues,
    [filterValues, pending, data],
  );
  const open = all.find((r) => r.id === openId) ?? null;
  // Super Admin decides any request; anyone else only on their own turn.
  const canDecide = (r: ShiftChangeRequest) =>
    r.status === "pending" &&
    (session.role.key === "super-admin" ||
      r.steps.find((x) => x.status === "waiting")?.approverId === session.employee.id);

  const columns: Column<ShiftChangeRequest>[] = [
    {
      key: "employee",
      header: "Employee",
      cell: (r) => <EmployeeCell employeeId={r.employeeId} link={false} />,
      sort: (r) => employeeById(r.employeeId)?.fullName,
      csv: (r) => employeeById(r.employeeId)?.fullName,
    },
    { key: "date", header: "Date", cell: (r) => fmtDate(r.date), sort: (r) => r.date },
    {
      key: "change",
      header: "Change",
      // One line, current → requested; hours show on hover and in the drawer.
      cell: (r) => (
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
          <ShiftChip code={r.fromShift} showTime={false} className="opacity-70" />
          <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          <ShiftChip code={r.toShift} showTime={false} className="font-medium" />
        </span>
      ),
      csv: (r) =>
        `${shiftByCode(r.fromShift)?.name ?? r.fromShift} to ${shiftByCode(r.toShift)?.name ?? r.toShift}`,
    },
    {
      key: "submitted",
      header: "Submitted",
      cell: (r) => <span className="text-muted-foreground">{fmtRelative(r.submittedAt)}</span>,
      sort: (r) => r.submittedAt,
      hideOnMobile: true,
    },
    {
      key: "status",
      header: "Status",
      cell: (r) => <RequestBadge status={r.status} steps={r.steps} />,
      sort: (r) => r.status,
      csv: (r) => r.status,
    },
  ];

  return (
    <div className="space-y-4">
      <div>
        <DataTable
          layout="detached"
          rows={data ? all : undefined}
          loading={loading}
          columns={columns}
          rowKey={(r) => r.id}
          searchText={(r) => employeeById(r.employeeId)?.fullName ?? ""}
          searchPlaceholder="Search employees"
          filters={[
            {
              key: "status",
              label: "Status",
              options: [
                { value: "pending", label: "Waiting for approval" },
                { value: "approved", label: "Approved" },
                { value: "rejected", label: "Rejected" },
                { value: "cancelled", label: "Cancelled" },
              ],
              match: (r, v) => r.status === v,
            },
          ]}
          filterValues={effectiveFilters}
          onFilterValuesChange={setFilterValues}
          onRowClick={(r) => setOpenId(r.id)}
          initialSort={{ key: "submitted", dir: "desc" }}
          emptyTitle="No shift change requests"
        />
      </div>
      <Sheet open={!!open} onOpenChange={(o) => !o && setOpenId(null)}>
        <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-xl">
          {open ? (
            <ShiftChangeDetail
              r={open}
              canDecide={canDecide(open)}
              onDecide={(d) => setDecision({ id: open.id, d })}
            />
          ) : null}
        </SheetContent>
      </Sheet>
      <DecisionDialog
        open={!!decision}
        onOpenChange={(o) => !o && setDecision(null)}
        decision={decision?.d ?? "approved"}
        title={decision?.d === "rejected" ? "Reject shift change" : "Approve shift change"}
        description={
          decision?.d === "approved" ? "The schedule is updated for that day." : undefined
        }
        onConfirm={async (note) => {
          if (!decision) return;
          await decide.run(decision.id, session.employee.id, decision.d, note);
        }}
      />
    </div>
  );
}

function ShiftChangeDetail({
  r,
  canDecide,
  onDecide,
}: {
  r: ShiftChangeRequest;
  canDecide: boolean;
  onDecide: (d: "approved" | "rejected") => void;
}) {
  const session = useSession();
  const waitingFor = employeeById(
    r.steps.find((x) => x.status === "waiting" || x.status === "pending")?.approverId,
  );
  const rejectNote = r.steps.find((x) => x.status === "rejected")?.note;
  const banner: { tone: BannerTone; text: string } =
    r.status === "pending"
      ? canDecide
        ? { tone: "action", text: "Your approval is needed. Approving updates the schedule." }
        : { tone: "wait", text: `Waiting for ${waitingFor?.fullName ?? "the approver"}.` }
      : r.status === "approved"
        ? { tone: "done", text: `Approved. The schedule for ${fmtDateDay(r.date)} is updated.` }
        : r.status === "rejected"
          ? { tone: "bad", text: `Rejected${rejectNote ? `: ${rejectNote}` : "."}` }
          : { tone: "off", text: "Cancelled. The schedule stays as it was." };
  return (
    <>
      <DetailHeader
        employeeId={r.employeeId}
        badges={
          <>
            <RequestBadge status={r.status} steps={r.steps} />
            <span className="text-[13px] text-muted-foreground">
              Shift change, {fmtDateDay(r.date)}
            </span>
          </>
        }
      />
      <DetailBody>
        <Banner tone={banner.tone}>{banner.text}</Banner>
        <Section title="What changes" aside={fmtDateDay(r.date)}>
          <div className="overflow-hidden rounded-lg border">
            <div className="grid grid-cols-[minmax(0,1fr)_20px_minmax(0,1fr)] gap-x-3 border-b bg-muted/45 px-4 py-2 text-[12px] font-medium text-muted-foreground">
              <span>Current shift</span>
              <span />
              <span>Requested shift</span>
            </div>
            <div className="grid grid-cols-[minmax(0,1fr)_20px_minmax(0,1fr)] items-center gap-x-3 px-4 py-3 text-sm">
              <ShiftChip code={r.fromShift} className="flex-wrap" />
              <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
              <ShiftChip code={r.toShift} className="flex-wrap font-semibold" />
            </div>
          </div>
        </Section>
        <Section title="Reason">
          <p className="text-sm leading-relaxed">{r.reason}</p>
        </Section>
        <Section title="Approval">
          <ApprovalSteps
            steps={r.steps}
            submittedAt={r.submittedAt}
            submittedById={r.filedBy ?? r.employeeId}
            me={session.employee.id}
          />
        </Section>
      </DetailBody>
      {canDecide ? (
        <SheetActions>
          <Button
            variant="outline"
            className="text-danger hover:text-danger"
            onClick={() => onDecide("rejected")}
          >
            <X /> Reject
          </Button>
          <Button onClick={() => onDecide("approved")}>
            <Check /> Approve
          </Button>
        </SheetActions>
      ) : null}
    </>
  );
}
