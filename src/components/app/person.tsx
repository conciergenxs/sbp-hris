import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";
import { initials } from "@/lib/format";
import { useState } from "react";
import { employeeById, employees, type Employee } from "@/mocks/data/employees";
import { profilePhoto } from "@/mocks/time/photos";
import { entityById } from "@/mocks/data/company";

let byName: Map<string, Employee> | null = null;
/** Unique full names → employee, for avatars that only get a name. */
function employeeNamed(name: string): Employee | undefined {
  if (!byName) {
    byName = new Map();
    const dup = new Set<string>();
    for (const e of employees) {
      if (byName.has(e.fullName)) dup.add(e.fullName);
      else byName.set(e.fullName, e);
    }
    dup.forEach((n) => byName!.delete(n));
  }
  return byName.get(name);
}

/**
 * The person's profile photo (the same one the employee app shows), or their
 * initials on a stable, muted colour when there is no photo.
 */
export function PersonAvatar({
  name,
  hue = 320,
  size = 32,
  className,
  id,
}: {
  name: string;
  hue?: number;
  size?: number;
  className?: string;
  /** Employee id; without it the photo is found by name. */
  id?: string;
}) {
  const [failed, setFailed] = useState(false);
  const e = (id ? employeeById(id) : undefined) ?? employeeNamed(name);
  const style = { width: size, height: size };
  const src = e ? profilePhoto(e.id, e.gender) : "";
  if (src && !failed)
    return (
      <img
        aria-hidden
        alt=""
        src={src}
        onError={() => setFailed(true)}
        loading="lazy"
        className={cn("shrink-0 rounded-full bg-muted object-cover", className)}
        style={style}
      />
    );
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full font-semibold select-none",
        className,
      )}
      style={{
        ...style,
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
  size = 28,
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
  const secondary = sub ?? null;
  const name = (
    <span className="block truncate font-medium text-foreground group-hover:text-primary">
      {e.fullName}
    </span>
  );
  return (
    <div className={cn("flex min-w-0 items-center gap-2.5", className)}>
      <PersonAvatar id={e.id} name={e.fullName} hue={e.avatarHue} size={size} />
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
  return `${e.employeeId}, ${entityById(e.entityId)?.legalName ?? ""}`;
}
