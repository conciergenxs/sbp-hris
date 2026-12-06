import { cn } from "@/lib/utils";

export type Tone = "neutral" | "success" | "warning" | "danger" | "info" | "brand" | "plum";

const TONES: Record<Tone, string> = {
  neutral: "bg-muted text-muted-foreground border-border",
  success: "bg-success-soft text-success border-success/15",
  warning: "bg-warning-soft text-warning border-warning/15",
  danger: "bg-danger-soft text-danger border-danger/15",
  info: "bg-info-soft text-info border-info/15",
  brand: "bg-magenta-soft text-primary border-primary/15",
  plum: "bg-secondary text-plum border-plum/15",
};

/** Common status words mapped to a tone, so every module colours them alike. */
const AUTO: Record<string, Tone> = {
  pending: "warning",
  "waiting approval": "warning",
  "in review": "warning",
  draft: "neutral",
  approved: "success",
  paid: "success",
  completed: "success",
  done: "success",
  active: "success",
  present: "success",
  "on time": "success",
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
  permanent: "plum",
  contract: "info",
  probation: "warning",
  internship: "neutral",
};

export function toneFor(label: string): Tone {
  return AUTO[label.toLowerCase()] ?? "neutral";
}

export function StatusBadge({
  children,
  tone,
  dot = true,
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
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium",
        TONES[t],
        className,
      )}
    >
      {dot ? <span className="h-1.5 w-1.5 rounded-full bg-current opacity-80" /> : null}
      {children}
    </span>
  );
}
