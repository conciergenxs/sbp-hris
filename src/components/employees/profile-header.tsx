import { Link } from "@tanstack/react-router";
import {
  ArrowRightLeft,
  MoreHorizontal,
  Pencil,
  Printer,
  ShieldAlert,
  UserMinus,
} from "lucide-react";
import { PersonAvatar } from "@/components/app/person";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { EmployeeProfile } from "@/lib/api/employees";
import { branchName, departmentName, entityName, positionName } from "@/mocks/employees/labels";
import { fmtDate, fmtTenure } from "@/lib/format";
import { day } from "@/mocks/dates";

export type HeaderAction = "edit" | "transfer" | "resign" | "reprimand";

export function ProfileHeader({
  profile,
  canEdit,
  onAction,
}: {
  profile: EmployeeProfile;
  canEdit: boolean;
  onAction: (a: HeaderAction) => void;
}) {
  const e = profile.employee;
  const leaving = e.active && e.resignDate && e.resignDate >= day(0);
  const end = e.status === "Probation" ? e.probationEnd : e.contractEnd;
  const ending = end && end >= day(0) ? end : null;
  return (
    <section className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start">
      <PersonAvatar name={e.fullName} hue={e.avatarHue} size={56} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-bold leading-tight tracking-[-0.02em]">{e.fullName}</h1>
          {!e.active ? (
            <StatusBadge>Resigned</StatusBadge>
          ) : leaving ? (
            <StatusBadge tone="danger">{`Leaving ${fmtDate(e.resignDate)}`}</StatusBadge>
          ) : e.status === "Contract" || e.status === "Probation" ? (
            <StatusBadge tone={e.status === "Contract" ? "info" : "plum"}>
              {ending ? `${e.status} until ${fmtDate(ending)}` : e.status}
            </StatusBadge>
          ) : null}
          {e.activeReprimand ? (
            <StatusBadge tone="danger">
              {e.activeReprimand === "Verbal warning"
                ? "Verbal warning active"
                : `${e.activeReprimand} active`}
            </StatusBadge>
          ) : null}
        </div>
        <p className="mt-1 truncate text-sm text-foreground">
          {positionName(e.positionId)}, {departmentName(e.departmentId)}
          <span className="text-muted-foreground">
            {" "}
            at {branchName(e.branchId)}, {entityName(e.entityId)}
          </span>
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-[13px] text-muted-foreground">
          <span className="tabular">{e.employeeId}</span>
          <span>
            Joined {fmtDate(e.joinDate)} ({fmtTenure(e.joinDate, e.active ? null : e.resignDate)})
          </span>
          <span>
            {profile.manager ? (
              <>
                Reports to{" "}
                <Link
                  to="/employees/$employeeId"
                  params={{ employeeId: profile.manager.id }}
                  className="text-foreground hover:text-primary"
                >
                  {profile.manager.fullName}
                </Link>
              </>
            ) : (
              "No manager set"
            )}
          </span>
          <a href={`mailto:${e.email}`} className="hover:text-primary">
            {e.email}
          </a>
          <a href={`tel:${e.phone}`} className="hover:text-primary">
            {e.phone}
          </a>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {canEdit && e.active ? (
          <Button variant="outline" onClick={() => onAction("edit")}>
            <Pencil /> Edit
          </Button>
        ) : null}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="icon" aria-label="More actions">
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52">
            {canEdit && e.active ? (
              <>
                <DropdownMenuItem
                  onClick={() => onAction("transfer")}
                  disabled={!!profile.pendingTransfer || !!e.resignDate}
                >
                  <ArrowRightLeft /> Transfer
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => onAction("reprimand")}>
                  <ShieldAlert /> Issue reprimand
                </DropdownMenuItem>
              </>
            ) : null}
            <DropdownMenuItem asChild>
              <a href={`/docs/employee-profile/${e.id}`}>
                <Printer /> Print profile
              </a>
            </DropdownMenuItem>
            {canEdit && e.active ? (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="text-danger"
                  onClick={() => onAction("resign")}
                  disabled={!!e.resignDate}
                >
                  <UserMinus /> Resign
                </DropdownMenuItem>
              </>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </section>
  );
}
