import { Link } from "@tanstack/react-router";
import {
  ArrowRightLeft,
  Building2,
  CalendarDays,
  ChevronDown,
  Hash,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Printer,
  ShieldAlert,
  UserMinus,
  UserRound,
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
  const meta = [
    { icon: Hash, text: e.employeeId },
    { icon: Building2, text: entityName(e.entityId) },
    { icon: MapPin, text: branchName(e.branchId) },
    {
      icon: CalendarDays,
      text: `Joined ${fmtDate(e.joinDate)} (${fmtTenure(e.joinDate, e.active ? null : e.resignDate)})`,
    },
  ];
  return (
    <section className="mb-5 rounded-xl border bg-card p-5 shadow-[0_1px_2px_rgba(58,18,54,0.04)]">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
        <PersonAvatar name={e.fullName} hue={e.avatarHue} size={72} className="ring-4 ring-card" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[1.45rem] font-bold leading-tight tracking-[-0.02em]">
              {e.fullName}
            </h1>
            <StatusBadge>{e.status}</StatusBadge>
            {!e.active ? (
              <StatusBadge>Resigned</StatusBadge>
            ) : leaving ? (
              <StatusBadge tone="danger">{`Leaving ${fmtDate(e.resignDate)}`}</StatusBadge>
            ) : (
              <StatusBadge>Active</StatusBadge>
            )}
            {e.activeReprimand ? (
              <StatusBadge tone="danger" dot={false}>
                {e.activeReprimand === "Verbal warning"
                  ? "Verbal warning active"
                  : `${e.activeReprimand} active`}
              </StatusBadge>
            ) : null}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {positionName(e.positionId)}, {departmentName(e.departmentId)}
          </p>
          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-sm text-muted-foreground">
            {meta.map((m) => (
              <span key={m.text} className="inline-flex items-center gap-1.5">
                <m.icon className="h-3.5 w-3.5" />
                {m.text}
              </span>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-sm">
            <a
              href={`mailto:${e.email}`}
              className="inline-flex items-center gap-1.5 text-muted-foreground hover:text-primary"
            >
              <Mail className="h-3.5 w-3.5" />
              {e.email}
            </a>
            <a
              href={`tel:${e.phone}`}
              className="inline-flex items-center gap-1.5 text-muted-foreground hover:text-primary"
            >
              <Phone className="h-3.5 w-3.5" />
              {e.phone}
            </a>
            <span className="inline-flex items-center gap-1.5 text-muted-foreground">
              <UserRound className="h-3.5 w-3.5" />
              {profile.manager ? (
                <>
                  Reports to{" "}
                  <Link
                    to="/employees/$employeeId"
                    params={{ employeeId: profile.manager.id }}
                    className="font-medium text-foreground hover:text-primary"
                  >
                    {profile.manager.fullName}
                  </Link>
                </>
              ) : (
                "No manager set"
              )}
            </span>
            {end ? (
              <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                <CalendarDays className="h-3.5 w-3.5" />
                {e.status === "Probation" ? "Probation ends" : "Contract ends"} {fmtDate(end)}
              </span>
            ) : null}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 lg:justify-end">
          <Button variant="outline" asChild>
            <a href={`/docs/employee-profile/${e.id}`}>
              <Printer /> Print profile
            </a>
          </Button>
          {canEdit && e.active ? (
            <>
              <Button variant="outline" onClick={() => onAction("edit")}>
                <Pencil /> Edit
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button>
                    Actions <ChevronDown />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-52">
                  <DropdownMenuItem
                    onClick={() => onAction("transfer")}
                    disabled={!!profile.pendingTransfer || !!e.resignDate}
                  >
                    <ArrowRightLeft /> Transfer
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => onAction("reprimand")}>
                    <ShieldAlert /> Issue reprimand (SP)
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    className="text-danger"
                    onClick={() => onAction("resign")}
                    disabled={!!e.resignDate}
                  >
                    <UserMinus /> Resign
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          ) : null}
        </div>
      </div>
    </section>
  );
}
