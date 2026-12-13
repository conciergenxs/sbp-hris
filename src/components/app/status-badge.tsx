import { cn } from "@/lib/utils";
import { titleCase } from "@/lib/title-case";

export type Tone = "neutral" | "success" | "warning" | "danger" | "info" | "brand" | "plum";

const TONES: Record<Tone, string> = {
  neutral: "bg-muted text-muted-foreground",
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  danger: "bg-danger-soft text-danger",
  info: "bg-info-soft text-info",
  brand: "bg-magenta-soft text-primary",
  plum: "bg-secondary text-plum",
};

/** Common status words mapped to a tone, so every module colours them alike. */
const AUTO: Record<string, Tone> = {
  pending: "warning",
  "waiting approval": "warning",
  "in review": "warning",
  draft: "neutral",
  approved: "success",
  paid: "neutral",
  completed: "success",
  done: "success",
  active: "neutral",
  present: "success",
  "on time": "neutral",
  published: "success",
  live: "success",
  hired: "success",
  "on track": "success",
  rejected: "danger",
  cancelled: "neutral",
  canceled: "neutral",
  absent: "danger",
  late: "warning",
  "early out": "warning",
  "off track": "danger",
  overdue: "danger",
  inactive: "neutral",
  resigned: "neutral",
  closed: "neutral",
  locked: "plum",
  open: "info",
  ongoing: "info",
  "in progress": "info",
  scheduled: "info",
  permanent: "neutral",
  contract: "info",
  probation: "warning",
  apprentice: "neutral",
};

export function toneFor(label: string): Tone {
  return AUTO[label.toLowerCase()] ?? "neutral";
}

export function StatusBadge({
  children,
  tone,
  dot = false,
  className,
}: {
  children: string;
  tone?: Tone;
  dot?: boolean;
  className?: string;
}) {
  const t = tone ?? toneFor(children);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium leading-4 ring-1 ring-inset ring-current/20",
        TONES[t],
        className,
      )}
    >
      {dot ? <span className="h-1.5 w-1.5 rounded-full bg-current opacity-80" /> : null}
      {titleCase(children)}
    </span>
  );
}
