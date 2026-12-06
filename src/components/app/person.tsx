import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";
import { initials } from "@/lib/format";
import { employeeById, type Employee } from "@/mocks/data/employees";
import { positionById, branchById } from "@/mocks/data/company";

/** Initials avatar with a stable, muted colour per person. */
export function PersonAvatar({
  name,
  hue = 320,
  size = 32,
  className,
}: {
  name: string;
  hue?: number;
  size?: number;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full font-semibold select-none",
        className,
      )}
      style={{
        width: size,
        height: size,
        fontSize: Math.max(10, Math.round(size * 0.38)),
        background: `hsl(${hue} 45% 92%)`,
        color: `hsl(${hue} 45% 30%)`,
      }}
    >
      {initials(name)}
    </span>
  );
}

/** Avatar + name + secondary line; links to the employee profile. */
export function EmployeeCell({
  employee,
  employeeId,
  sub,
  size = 32,
  link = true,
  className,
}: {
  employee?: Employee;
  employeeId?: string;
  sub?: string | null;
  size?: number;
  link?: boolean;
  className?: string;
}) {
  const e = employee ?? employeeById(employeeId);
  if (!e) return <span className="text-muted-foreground">-</span>;
  const secondary = sub === undefined ? `${positionById(e.positionId)?.name ?? ""}` : sub;
  const name = (
    <span className="block truncate font-medium text-foreground group-hover:text-primary">
      {e.fullName}
    </span>
  );
  return (
    <div className={cn("flex min-w-0 items-center gap-2.5", className)}>
      <PersonAvatar name={e.fullName} hue={e.avatarHue} size={size} />
      <div className="min-w-0 leading-tight">
        {link ? (
          <Link
            to="/employees/$employeeId"
            params={{ employeeId: e.id }}
            className="group block min-w-0"
          >
            {name}
          </Link>
        ) : (
          name
        )}
        {secondary ? (
          <span className="block truncate text-xs text-muted-foreground">{secondary}</span>
        ) : null}
      </div>
    </div>
  );
}

export function employeeSubline(e: Employee) {
  return `${e.employeeId}, ${branchById(e.branchId)?.name ?? ""}`;
}
