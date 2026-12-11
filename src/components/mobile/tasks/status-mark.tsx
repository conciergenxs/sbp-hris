import { Check, Circle, CircleDot, Eye } from "lucide-react";
import { cn } from "@/lib/app/cn";
import type { TaskStatus } from "@/lib/api/app-tasks";

/** A task's status as a round mark: open, in progress, in review, done. */
export function StatusMark({ status, size = 40 }: { status: TaskStatus; size?: number }) {
  const map = {
    todo: [Circle, "bg-app-sunken text-app-ink-3"],
    progress: [CircleDot, "bg-app-warning-tint text-app-warning"],
    review: [Eye, "bg-app-info-tint text-app-info"],
    done: [Check, "bg-app-success text-white"],
  } as const;
  const [Icon, cls] = map[status];
  return (
    <span
      className={cn("flex shrink-0 items-center justify-center rounded-full", cls)}
      style={{ width: size, height: size }}
    >
      <Icon size={size * 0.45} strokeWidth={2.4} />
    </span>
  );
}
