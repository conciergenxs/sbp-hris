/**
 * The icon tile on a KPI card: a lucide icon in a small rounded
 * square, one colour for every card. The icon is picked
 * from the card's label, so every KPI card gets one without per-page wiring.
 */
import {
  BadgeCheck,
  Banknote,
  Briefcase,
  Calendar,
  CalendarCheck,
  CalendarX,
  ChartColumn,
  CircleAlert,
  ClipboardList,
  Clock,
  Coins,
  FileText,
  HandCoins,
  Hourglass,
  LogOut,
  MapPin,
  MessageSquareText,
  Percent,
  Plane,
  Receipt,
  ShieldAlert,
  Sparkles,
  Star,
  Timer,
  TimerReset,
  TrendingUp,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

/** First match wins, so the specific phrases sit above the broad ones. */
const RULES: [RegExp, LucideIcon][] = [
  [/clock-in review|outside/, MapPin],
  [/waiting|awaiting|approvals?$|pending|processed request/, Hourglass],
  [/not (yet )?eligible/, TimerReset],
  [/approved|ready to|deposited|eligible|convert/, BadgeCheck],
  [/overdue|negative|final warning|warning|reprimand/, CircleAlert],
  [/pph|tax|withheld|deposit|bpjs/, Receipt],
  [/overtime hours|near the weekly/, Timer],
  [/overtime/, Clock],
  [/early out|left early/, LogOut],
  [/present|on time/, UserCheck],
  [/late|absent|attendance/, CalendarCheck],
  [/leaving|leaver|resign|turnover/, UserMinus],
  [/time off|leave|taken|take|balance/, Plane],
  [/contract|ending|expir/, CalendarX],
  [/new hire|joiner/, UserPlus],
  [/loan|settlement/, HandCoins],
  [/reimburs|claim/, Receipt],
  [/thr|net pay|paid|transfer|disburse|deducted/, Wallet],
  [/cost|gross|pay|salary|prorat/, Banknote],
  [/ai |shortlist/, Sparkles],
  [/job|role|hire|offer|listing|candidate|applicant/, Briefcase],
  [/rating/, Star],
  [/response|question/, MessageSquareText],
  [/form|survey/, ClipboardList],
  [/deadline|due|last /, Calendar],
  [/rate|%|average/, Percent],
  [/planned|current|total|headcount|employees?|active|people/, Users],
  [/issued|document|letter/, FileText],
  [/unused|amount|budget/, Coins],
  [/compliance|risk/, ShieldAlert],
  [/trend|growth/, TrendingUp],
];

export function metricIcon(label: string): LucideIcon {
  const l = label.toLowerCase();
  return RULES.find(([rx]) => rx.test(l))?.[1] ?? ChartColumn;
}

export type MetricTone = "default" | "brand" | "warning" | "danger" | "success";

/** One look for every KPI icon, whatever the card's tone. */
const TILE = "bg-card text-plum-chart ring-border";

export function MetricIconTile({
  label,
  icon,
  tone: _tone,
  className,
}: {
  label: string;
  icon?: LucideIcon;
  tone?: MetricTone;
  className?: string;
}) {
  const I = icon ?? metricIcon(label);
  return (
    <span
      aria-hidden
      className={cn(
        "flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] ring-1 ring-inset",
        TILE,
        className,
      )}
    >
      <I className="h-[18px] w-[18px]" strokeWidth={2.2} />
    </span>
  );
}
