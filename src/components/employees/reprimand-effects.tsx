/**
 * What a reprimand type does to the employee while the letter is active,
 * shown wherever a type or a letter is: type settings, the create form and
 * the letter's detail.
 */
import {
  CalendarX2,
  Gift,
  GraduationCap,
  HandCoins,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  NEVER_AFFECTED,
  effectInfo,
  escalationOf,
  type ReprimandEffect,
  type ReprimandTypeDef,
} from "@/lib/api/employees-reprimand";

export const EFFECT_ICON: Record<ReprimandEffect, LucideIcon> = {
  "no-attendance-incentive": CalendarX2,
  "no-bonus": Gift,
  "no-raise": TrendingUp,
  "no-loan": HandCoins,
  "refresher-training": GraduationCap,
};

export function ReprimandEffects({
  type,
  className,
  compact,
}: {
  type: Pick<ReprimandTypeDef, "effects" | "level">;
  className?: string;
  /** Labels only, for tight spaces such as the create form. */
  compact?: boolean;
}) {
  const escalation = escalationOf(type);
  return (
    <div className={cn("space-y-3", className)}>
      {type.effects.length ? (
        <ul className={cn(compact ? "space-y-1.5" : "space-y-3")}>
          {type.effects.map((k) => {
            const Icon = EFFECT_ICON[k];
            const info = effectInfo(k);
            return (
              <li key={k} className="flex gap-2.5">
                <span
                  className={cn(
                    "flex shrink-0 items-center justify-center rounded-md bg-danger-soft text-danger",
                    compact ? "h-5 w-5" : "h-7 w-7",
                  )}
                >
                  <Icon className={compact ? "h-3 w-3" : "h-3.5 w-3.5"} />
                </span>
                <div className="min-w-0 text-sm">
                  <p className={cn("font-medium", compact && "leading-5")}>{info.label}</p>
                  {compact ? null : (
                    <p className="text-[13px] text-muted-foreground">{info.description}</p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">
          No pay or benefit changes. The letter is kept on their record.
        </p>
      )}
      {escalation ? (
        <p className="flex gap-2.5 text-sm">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          <span>{escalation}</span>
        </p>
      ) : null}
      <p className="flex gap-2.5 text-[13px] text-muted-foreground">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-success" />
        <span>{NEVER_AFFECTED}</span>
      </p>
    </div>
  );
}
