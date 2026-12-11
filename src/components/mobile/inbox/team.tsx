/**
 * Manager team views: status meta, the member row, the member profile sheet
 * (contact, today, leave balance, the next 7 days) and the month switcher.
 */
import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  ChevronLeft,
  ChevronRight,
  Mail,
  MessageCircle,
  Phone,
  ShieldAlert,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useApi } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { positionOf } from "@/lib/api/app";
import { teamMember, type TeamMemberDay, type TeamStatus } from "@/lib/api/app-team";
import { employeeById } from "@/mocks/data/employees";
import { parseYmd } from "@/mocks/dates";
import {
  Avatar,
  BottomSheet,
  PillButton,
  Skeleton,
  StatusPill,
  haptic,
  type StatusTone,
} from "@/components/mobile";
import { shiftName } from "@/components/mobile/inbox/describe";

export const STATUS_TONE: Record<TeamStatus, { text: string; dot: string; pill: StatusTone }> = {
  present: { text: "text-app-success", dot: "bg-app-success", pill: "success" },
  review: { text: "text-app-warning", dot: "bg-app-warning", pill: "pending" },
  late: { text: "text-app-warning", dot: "bg-app-warning", pill: "pending" },
  notIn: { text: "text-app-ink", dot: "bg-app-ink-3", pill: "neutral" },
  absent: { text: "text-app-danger", dot: "bg-app-danger", pill: "danger" },
  leave: { text: "text-app-info", dot: "bg-app-info", pill: "info" },
  off: { text: "text-app-ink-2", dot: "bg-app-line", pill: "neutral" },
  scheduled: { text: "text-app-ink", dot: "bg-app-plum", pill: "plum" },
};

/** One team member on a day: face with a status dot, name, role, and the time. */
export function TeamMemberRow({ m, onOpen }: { m: TeamMemberDay; onOpen: () => void }) {
  const { t } = useT();
  const e = employeeById(m.employeeId);
  if (!e) return null;
  const tone = STATUS_TONE[m.status];
  const sub =
    m.status === "leave" && m.leavePolicyId ? t(`policy.${m.leavePolicyId}`) : positionOf(e);
  let right: React.ReactNode = null;
  if (m.clockIn)
    right = (
      <span className="flex flex-col items-end">
        <span className="text-[17px] leading-6 font-bold text-app-ink tabular-nums">
          {m.clockIn}
        </span>
        {m.status === "late" ? (
          <span className="text-app-footnote font-semibold text-app-warning">
            {t("team.lateBy", { n: m.lateMinutes })}
          </span>
        ) : m.flagged ? (
          <span className="flex items-center gap-1 text-app-footnote font-semibold text-app-warning">
            <ShieldAlert size={13} strokeWidth={2.4} />
            {t("team.flagNote")}
          </span>
        ) : m.clockOut ? (
          <span className="text-app-footnote text-app-ink-3 tabular-nums">{m.clockOut}</span>
        ) : null}
      </span>
    );
  else if (m.shift && (m.status === "notIn" || m.status === "scheduled" || m.status === "absent"))
    right = (
      <span className="text-app-footnote font-semibold text-app-ink-3 tabular-nums">
        {t("team.shiftAt", { time: m.shift.start })}
      </span>
    );
  return (
    <button
      type="button"
      onClick={() => {
        haptic();
        onOpen();
      }}
      style={{ "--inset": "74px" } as React.CSSProperties}
      className="app-press-row relative flex min-h-[68px] w-full items-center gap-3.5 px-4 py-2.5 text-left outline-none focus-visible:bg-app-sunken"
    >
      <span className="relative shrink-0">
        <Avatar
          employee={e}
          size={44}
          className={cn((m.status === "off" || m.status === "leave") && "opacity-60")}
        />
        <span
          className={cn(
            "absolute right-0 bottom-0 h-3.5 w-3.5 rounded-full ring-[2.5px] ring-app-surface",
            tone.dot,
          )}
        />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[16px] leading-[22px] font-semibold tracking-[-0.01em] text-app-ink">
          {e.fullName}
        </span>
        <span className="mt-0.5 block truncate text-app-subhead text-app-ink-2">{sub}</span>
      </span>
      {right}
    </button>
  );
}

// ── Member sheet ─────────────────────────────────────────────────────────

function Action({ icon: Icon, label, href }: { icon: LucideIcon; label: string; href: string }) {
  return (
    <a
      href={href}
      target={href.startsWith("http") ? "_blank" : undefined}
      rel="noreferrer"
      onClick={() => haptic()}
      className="app-press flex flex-1 flex-col items-center gap-1.5 rounded-[18px] bg-app-magenta-tint py-3 text-app-magenta"
    >
      <Icon size={21} strokeWidth={2.1} />
      <span className="text-[13px] font-semibold">{label}</span>
    </a>
  );
}

export function TeamMemberSheet({
  employeeId,
  onOpenChange,
}: {
  employeeId: string | null;
  onOpenChange: (o: boolean) => void;
}) {
  const me = useMe();
  const { t } = useT();
  const f = useFmt();
  const navigate = useNavigate();
  // Keep the last person while the sheet animates closed.
  const [shown, setShown] = useState(employeeId);
  if (employeeId && employeeId !== shown) setShown(employeeId);
  const { data } = useApi(
    () => (shown ? teamMember(me.id, shown) : Promise.resolve(null)),
    [me.id, shown],
  );
  const p = data && data.employee.id === shown ? data : null;
  const phone = p?.employee.phone.replace(/\D/g, "") ?? "";
  const wa = phone.startsWith("0") ? `62${phone.slice(1)}` : phone;
  const ratio = p
    ? Math.max(0, Math.min(1, p.leave.remaining / Math.max(1, p.leave.entitlement)))
    : 0;

  return (
    <BottomSheet
      open={!!employeeId}
      onOpenChange={onOpenChange}
      label={p?.employee.fullName ?? t("team.month")}
      footer={
        shown ? (
          <PillButton
            block
            variant="secondary"
            onClick={() => {
              onOpenChange(false);
              navigate({ to: "/app/tim/$employeeId", params: { employeeId: shown } });
            }}
          >
            {t("team.month")}
          </PillButton>
        ) : undefined
      }
    >
      {!p ? (
        <div className="flex flex-col items-center gap-3 pt-4 pb-6">
          <Skeleton className="h-20 w-20 rounded-full" />
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-4 w-56" />
          <Skeleton className="mt-4 h-24 w-full rounded-[20px]" />
        </div>
      ) : (
        <div className="flex flex-col gap-5 pb-2">
          <div className="flex flex-col items-center pt-2 text-center">
            <Avatar employee={p.employee} size={80} className="shadow-app-raised" />
            <h2 className="mt-3 text-app-title2 text-app-ink">{p.employee.fullName}</h2>
            <p className="mt-0.5 text-app-subhead text-app-ink-2">
              {p.position}, {p.site}
            </p>
            <p className="mt-0.5 text-app-footnote text-app-ink-3 tabular-nums">
              {p.employee.employeeId}
            </p>
          </div>

          <div className="flex gap-2.5">
            <Action icon={Phone} label={t("team.call")} href={`tel:${phone}`} />
            <Action icon={MessageCircle} label={t("team.chat")} href={`https://wa.me/${wa}`} />
            <Action icon={Mail} label={t("team.email")} href={`mailto:${p.employee.email}`} />
          </div>

          {p.today && (
            <div className="rounded-[20px] bg-app-sunken/70 p-4">
              <div className="flex items-center justify-between gap-3">
                <p className="text-[15px] font-semibold text-app-ink-2">{t("team.todayShift")}</p>
                <StatusPill
                  tone={STATUS_TONE[p.today.status].pill}
                  live={p.today.status === "review"}
                >
                  {t(`team.s.${p.today.status}`)}
                </StatusPill>
              </div>
              <div className="mt-2 flex items-end justify-between gap-3">
                <p className="text-[24px] leading-8 font-[750] tracking-[-0.03em] text-app-ink tabular-nums">
                  {p.today.clockIn
                    ? p.today.clockOut
                      ? t("team.inOut", { in: p.today.clockIn, out: p.today.clockOut })
                      : p.today.clockIn
                    : p.today.shift
                      ? `${p.today.shift.start}–${p.today.shift.end}`
                      : t("team.s.off")}
                </p>
              </div>
              {p.today.shift && (
                <p className="mt-1 text-app-footnote text-app-ink-2">
                  {shiftName(t, p.today.shift.code)}, {p.today.shift.start}–{p.today.shift.end}
                </p>
              )}
              {p.place && <p className="mt-0.5 text-app-footnote text-app-ink-2">{p.place}</p>}
            </div>
          )}

          <div className="flex items-center gap-4 rounded-[20px] bg-app-sunken/70 p-4">
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-semibold text-app-ink-2">{t("team.leaveBalance")}</p>
              <p className="mt-1 flex items-baseline gap-1.5">
                <span className="text-[32px] leading-9 font-[750] tracking-[-0.04em] text-app-ink tabular-nums">
                  {f.num(p.leave.remaining, 1)}
                </span>
                <span className="text-[15px] font-semibold text-app-ink-2">
                  {t("team.leaveOf", { n: p.leave.entitlement })}
                </span>
              </p>
              {p.leave.pending > 0 && (
                <p className="mt-0.5 text-app-footnote font-semibold text-app-warning">
                  {t("team.leavePending", { n: f.num(p.leave.pending, 1) })}
                </p>
              )}
            </div>
            <Ring value={ratio} />
          </div>

          <div>
            <p className="mb-2.5 px-1 text-[15px] font-semibold text-app-ink-2">{t("team.week")}</p>
            <div className="grid grid-cols-7 gap-1.5">
              {p.week.map((d, i) => (
                <div
                  key={d.date}
                  className={cn(
                    "flex flex-col items-center rounded-[14px] py-2",
                    d.leave
                      ? "bg-[#e6eefc] text-[#2a5db0]"
                      : d.off
                        ? "bg-app-sunken/70 text-app-ink-3"
                        : i === 0
                          ? "bg-app-plum text-white"
                          : "bg-app-plum-tint text-app-plum",
                  )}
                >
                  <span className="text-[12px] leading-4 font-semibold opacity-80">
                    {f.weekdayShort(d.date)}
                  </span>
                  <span className="text-[17px] leading-6 font-bold tabular-nums">
                    {parseYmd(d.date).getDate()}
                  </span>
                  <span className="text-[11px] leading-4 font-semibold tabular-nums">
                    {d.leave ? t("team.s.leave") : d.off ? t("team.s.off") : d.start}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {p.upcoming.length > 0 && (
            <div>
              <p className="mb-2.5 px-1 text-[15px] font-semibold text-app-ink-2">
                {t("team.upcoming")}
              </p>
              <div className="overflow-hidden rounded-[20px] bg-app-sunken/70">
                {p.upcoming.map((u, i) => (
                  <div
                    key={u.id}
                    className={cn(
                      "flex items-center gap-3 px-4 py-3",
                      i > 0 && "border-t border-app-line",
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] font-semibold text-app-ink">
                        {t(`policy.${u.policyId}`)}
                      </p>
                      <p className="text-app-footnote text-app-ink-2">
                        {f.range(u.start, u.end)}, {f.days(u.days)}
                      </p>
                    </div>
                    {u.status === "pending" && (
                      <StatusPill tone="pending" live>
                        {t("status.pending")}
                      </StatusPill>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </BottomSheet>
  );
}

function Ring({ value }: { value: number }) {
  const r = 22;
  const c = 2 * Math.PI * r;
  return (
    <svg width="56" height="56" viewBox="0 0 56 56" aria-hidden className="shrink-0">
      <circle cx="28" cy="28" r={r} fill="none" stroke="var(--color-app-surface)" strokeWidth="7" />
      <circle
        cx="28"
        cy="28"
        r={r}
        fill="none"
        stroke="#2a5db0"
        strokeWidth="7"
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - Math.max(0.02, value))}
        transform="rotate(-90 28 28)"
        className="transition-[stroke-dashoffset] duration-700 ease-app-out"
      />
    </svg>
  );
}

// ── Month switcher ───────────────────────────────────────────────────────

export function MonthSwitcher({
  month,
  onChange,
  min,
  max,
}: {
  month: string;
  onChange: (m: string) => void;
  min?: string;
  max?: string;
}) {
  const { t } = useT();
  const f = useFmt();
  const shift = (n: number) => {
    const d = parseYmd(`${month}-01`);
    d.setMonth(d.getMonth() + n);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  };
  const prev = shift(-1);
  const next = shift(1);
  const btn =
    "app-press flex h-10 w-10 items-center justify-center rounded-full bg-app-surface text-app-ink shadow-app-card disabled:opacity-35 disabled:shadow-none";
  return (
    <div className="flex items-center justify-between gap-3">
      <button
        type="button"
        aria-label={t("team.prevMonth")}
        disabled={!!min && prev < min}
        onClick={() => {
          haptic();
          onChange(prev);
        }}
        className={btn}
      >
        <ChevronLeft size={20} strokeWidth={2.2} />
      </button>
      <p className="text-app-headline text-app-ink">{f.month(month)}</p>
      <button
        type="button"
        aria-label={t("team.nextMonth")}
        disabled={!!max && next > max}
        onClick={() => {
          haptic();
          onChange(next);
        }}
        className={btn}
      >
        <ChevronRight size={20} strokeWidth={2.2} />
      </button>
    </div>
  );
}
