import { useState } from "react";
import { cn } from "@/lib/app/cn";
import { initials } from "@/lib/format";
import { photoOf } from "@/lib/api/app";
import type { Employee } from "@/mocks/data/employees";

/** A person's face (their registered photo), falling back to initials. */
export function Avatar({
  employee,
  size = 40,
  ring = false,
  className,
}: {
  employee: Pick<Employee, "id" | "gender" | "fullName" | "avatarHue">;
  size?: number;
  /** White ring, for avatars on photos, cards or in stacks. */
  ring?: boolean;
  className?: string;
}) {
  const [broken, setBroken] = useState(false);
  const style = { width: size, height: size };
  const ringCls = ring && "ring-[2.5px] ring-app-surface";
  if (broken || !photoOf(employee))
    return (
      <span
        aria-hidden
        style={{
          ...style,
          fontSize: Math.round(size * 0.38),
          background: `hsl(${employee.avatarHue} 45% 92%)`,
          color: `hsl(${employee.avatarHue} 45% 30%)`,
        }}
        className={cn(
          "inline-flex shrink-0 items-center justify-center rounded-full font-bold",
          ringCls,
          className,
        )}
      >
        {initials(employee.fullName)}
      </span>
    );
  return (
    <img
      src={photoOf(employee)}
      alt=""
      draggable={false}
      onError={() => setBroken(true)}
      style={style}
      className={cn("shrink-0 rounded-full bg-app-sunken object-cover", ringCls, className)}
    />
  );
}

/** Overlapping avatars with a "+n" chip. */
export function AvatarStack({
  people,
  max = 4,
  size = 28,
}: {
  people: Pick<Employee, "id" | "gender" | "fullName" | "avatarHue">[];
  max?: number;
  size?: number;
}) {
  const shown = people.slice(0, max);
  const extra = people.length - shown.length;
  return (
    <span className="flex items-center">
      {shown.map((p, i) => (
        <Avatar key={p.id} employee={p} size={size} ring className={i ? "-ml-2" : ""} />
      ))}
      {extra > 0 && (
        <span
          style={{ width: size, height: size }}
          className="-ml-2 inline-flex items-center justify-center rounded-full bg-app-sunken text-[12px] font-bold text-app-ink-2 ring-[2.5px] ring-app-surface"
        >
          +{extra}
        </span>
      )}
    </span>
  );
}
