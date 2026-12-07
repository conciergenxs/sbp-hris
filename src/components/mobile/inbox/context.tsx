/**
 * What a request asks for, in the app's language: the headline number, the
 * per-type context a manager needs to decide (leave balance after approval,
 * teammates off, overtime pay and weekly limit, recorded vs requested times,
 * claim limit, old vs new data), and the detail rows.
 */
import type { ReactNode } from "react";
import {
  ArrowRight,
  CalendarHeart,
  CircleCheck,
  FileText,
  Paperclip,
  TriangleAlert,
} from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useT, type TFn } from "@/lib/app/i18n";
import { useFmt, type Fmt } from "@/lib/app/format";
import { describeRequest, holidayName } from "@/lib/app/describe";
import { CATEGORY_META } from "@/lib/app/requests";
import type { RequestContext } from "@/lib/api/app-inbox";
import type { InboxItem } from "@/mocks/inbox";
import { employeeById } from "@/mocks/data/employees";
import {
  Avatar,
  Card,
  DetailRow,
  IconTile,
  ListGroup,
  StatusPill,
  useDocViewer,
} from "@/components/mobile";
import { shiftName, tr } from "@/components/mobile/inbox/describe";

// ── Headline ──────────────────────────────────────────────────────────────

export interface Headline {
  value: string;
  unit?: string;
  line: string;
  /** Money and dates are long: set them smaller. */
  long?: boolean;
}

const hoursOf = (min: number, f: Fmt) => f.num(min / 60, 1);

export function headlineOf(
  item: InboxItem,
  c: RequestContext,
  t: TFn,
  f: Fmt,
  lang: "id" | "en",
): Headline {
  const wdRange = (a: string, b: string) =>
    a === b
      ? f.weekdayDate(a)
      : `${f.weekdayShort(a)} ${f.dayMonth(a)} – ${f.weekdayShort(b)} ${f.dayMonth(b)}`;
  switch (c.kind) {
    case "leave":
      return {
        value: c.halfDay ? "½" : f.num(c.days, 1),
        unit: lang === "id" ? "hari" : c.days === 1 || c.halfDay ? "day" : "days",
        line: `${t(`policy.${c.policyId}`)}, ${wdRange(c.start, c.end)}`,
      };
    case "overtime":
      return {
        value: hoursOf(c.minutes, f),
        unit: lang === "id" ? "jam" : "hours",
        line: `${f.weekdayDate(c.date)}, ${c.start}–${c.end}`,
      };
    case "correction":
      return {
        value: f.dayMonth(c.date),
        line: `${tr(t, `cor.${c.category}`, c.category)}, ${f.weekday(c.date)}`,
        long: true,
      };
    case "shift":
      return {
        value: f.dayMonth(c.date),
        line: `${f.weekday(c.date)}, ${c.from.start}–${c.from.end} → ${c.to.start}–${c.to.end}`,
        long: true,
      };
    case "reimburse":
      return {
        value: f.money(c.amount),
        line: `${t(`policy.${c.policyId}`)}, ${c.merchant}`,
        long: true,
      };
    case "cash":
      return { value: f.money(c.amount), line: c.purpose, long: true };
    case "data":
      return {
        value: tr(t, `data.${c.dataKind}`, c.dataKind),
        line: c.changes.map((x) => tr(t, `data.field.${x.field}`, x.label)).join(", "),
        long: true,
      };
    case "facts":
      return {
        value: item.amount ? f.money(item.amount) : describeRequest(item, t, f).title,
        line: describeRequest(item, t, f).subtitle,
        long: true,
      };
    default:
      return {
        value: item.amount ? f.money(item.amount) : t(CATEGORY_META[item.category].labelKey),
        line: f.date(item.submittedAt),
        long: true,
      };
  }
}

// ── Context blocks ────────────────────────────────────────────────────────

/** Per-type context for deciding. Renders nothing for types without any. */
export function RequestContextBlocks({ item, c }: { item: InboxItem; c: RequestContext }) {
  switch (c.kind) {
    case "leave":
      return <LeaveContext c={c} />;
    case "overtime":
      return <OvertimeContext c={c} />;
    case "correction":
      return <CorrectionContext c={c} />;
    case "shift":
      return <ShiftContext c={c} />;
    case "reimburse":
      return <ReimburseContext c={c} />;
    case "cash":
      return <CashContext c={c} />;
    case "data":
      return <DataContext c={c} />;
    default:
      void item;
      return null;
  }
}

function BlockTitle({ children }: { children: ReactNode }) {
  return <h2 className="mb-3 px-1 text-app-title3 text-app-ink">{children}</h2>;
}

function BigNum({ value, unit, tone }: { value: string; unit?: string; tone?: string }) {
  return (
    <p className="flex items-baseline gap-1.5">
      <span
        className={cn(
          "text-[34px] leading-[38px] font-[750] tracking-[-0.04em] tabular-nums",
          tone ?? "text-app-ink",
        )}
      >
        {value}
      </span>
      {unit && <span className="text-[15px] font-semibold text-app-ink-2">{unit}</span>}
    </p>
  );
}

function LeaveContext({ c }: { c: Extract<RequestContext, { kind: "leave" }> }) {
  const { t } = useT();
  const f = useFmt();
  return (
    <>
      {c.annual && (
        <section>
          <BlockTitle>{t("ctx.balance")}</BlockTitle>
          <Card className="p-4">
            <div className="flex items-end gap-3">
              <div className="flex-1">
                <p className="text-app-footnote text-app-ink-2">{t("ctx.balanceNow")}</p>
                <BigNum value={f.num(c.annual.remaining, 1)} unit={t("ctx.daysUnit")} />
              </div>
              <ArrowRight size={20} className="mb-3 text-app-ink-3" />
              <div className="flex-1 text-right">
                <p className="text-app-footnote text-app-ink-2">{t("ctx.balanceAfter")}</p>
                <div className="flex justify-end">
                  <BigNum
                    value={f.num(c.annual.after, 1)}
                    unit={t("ctx.daysUnit")}
                    tone={c.annual.after < 0 ? "text-app-danger" : "text-app-plum"}
                  />
                </div>
              </div>
            </div>
            <BalanceBar
              total={Math.max(c.annual.entitlement, c.annual.remaining)}
              now={c.annual.remaining}
              after={c.annual.after}
            />
            <p className="mt-2.5 text-app-footnote text-app-ink-3">
              {t("ctx.expires", { date: f.date(c.annual.expiresOn) })}
            </p>
          </Card>
        </section>
      )}
      {c.usage && (
        <p className="-mt-3 px-1 text-app-subhead text-app-ink-2">
          {c.usage.limit !== null
            ? t("ctx.usage", { used: f.num(c.usage.used, 1), limit: c.usage.limit })
            : t("ctx.usageNoLimit", { used: f.num(c.usage.used, 1) })}
        </p>
      )}
      <section>
        <BlockTitle>{t("ctx.whoOff")}</BlockTitle>
        {c.overlap.length ? (
          <ListGroup>
            {c.overlap.map((o) => {
              const e = employeeById(o.employeeId)!;
              return (
                <div
                  key={`${o.employeeId}${o.start}`}
                  className="relative flex items-center gap-3.5 px-4 py-3"
                >
                  <Avatar employee={e} size={40} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[16px] leading-[22px] font-semibold text-app-ink">
                      {e.fullName}
                    </p>
                    <p className="truncate text-app-subhead text-app-ink-2">
                      {f.range(o.start, o.end)}, {t(`policy.${o.policyId}`)}
                    </p>
                  </div>
                  {o.status === "pending" && (
                    <StatusPill tone="pending" live>
                      {t("ctx.whoOffPending")}
                    </StatusPill>
                  )}
                </div>
              );
            })}
          </ListGroup>
        ) : (
          <Card className="flex items-center gap-3 p-4">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-app-success-tint text-app-success">
              <CircleCheck size={20} strokeWidth={2.2} />
            </span>
            <p className="flex-1 text-app-callout font-medium text-app-ink">
              {t("ctx.whoOffNone")}
            </p>
          </Card>
        )}
        {c.holidays.map((h) => (
          <p
            key={h.date}
            className="mt-3 flex items-center gap-2 px-1 text-app-subhead font-medium text-app-ink-2"
          >
            <CalendarHeart size={16} className="text-app-success" />
            {t("ctx.holidayIn", { name: holidayName(h.name, t) })}
          </p>
        ))}
      </section>
    </>
  );
}

function BalanceBar({ total, now, after }: { total: number; now: number; after: number }) {
  const pct = (n: number) => `${Math.max(0, Math.min(100, (n / Math.max(1, total)) * 100))}%`;
  return (
    <div className="relative mt-4 h-2.5 overflow-hidden rounded-full bg-app-sunken">
      <span
        className="absolute inset-y-0 left-0 rounded-full bg-app-plum/25"
        style={{ width: pct(now) }}
      />
      <span
        className="absolute inset-y-0 left-0 rounded-full bg-app-plum"
        style={{ width: pct(after) }}
      />
    </div>
  );
}

function OvertimeContext({ c }: { c: Extract<RequestContext, { kind: "overtime" }> }) {
  const { t } = useT();
  const f = useFmt();
  const over = c.weekMinutes > c.weekLimit;
  const pct = Math.min(100, (c.weekMinutes / c.weekLimit) * 100);
  return (
    <section className="grid grid-cols-2 gap-3">
      <Card className="col-span-2 p-4">
        <p className="text-[15px] font-semibold text-app-ink-2">{t("ctx.otPay")}</p>
        <p className="mt-1 text-[30px] leading-9 font-[750] tracking-[-0.035em] text-app-ink tabular-nums">
          {f.money(c.pay)}
        </p>
        <p className="mt-1 text-app-footnote text-app-ink-3">
          {t("ctx.otPayHint", { rate: f.money(c.hourly) })}
        </p>
      </Card>
      <Card className="flex flex-col p-4">
        <p className="text-[15px] font-semibold text-app-ink-2">{t("ctx.otWeek")}</p>
        <p className="mt-auto pt-3">
          <span
            className={cn(
              "text-[28px] leading-8 font-[750] tracking-[-0.04em] tabular-nums",
              over ? "text-app-danger" : "text-app-ink",
            )}
          >
            {f.num(c.weekMinutes / 60, 1)}
          </span>
          <span className="ml-1 text-[14px] font-semibold text-app-ink-2">
            {t("ctx.otWeekOf", { limit: c.weekLimit / 60 })}
          </span>
        </p>
        <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-app-sunken">
          <span
            className={cn("block h-full rounded-full", over ? "bg-app-danger" : "bg-[#5a3ec2]")}
            style={{ width: `${pct}%` }}
          />
        </div>
        {over && (
          <p className="mt-2 text-app-footnote font-semibold text-app-danger">
            {t("ctx.otWeekOver")}
          </p>
        )}
      </Card>
      <Card className="flex flex-col p-4">
        <p className="text-[15px] font-semibold text-app-ink-2">{t("ctx.otShift")}</p>
        <p className="mt-auto pt-3 text-[20px] leading-7 font-[750] tracking-[-0.02em] text-app-ink tabular-nums">
          {c.shift ? `${c.shift.start}–${c.shift.end}` : t("shift.OFF")}
        </p>
        <p className="mt-1 flex items-baseline justify-between gap-2 text-app-footnote text-app-ink-2">
          {t("lbl.clockOut")}
          <span className="text-[15px] font-bold text-app-ink tabular-nums">
            {c.actualOut ?? t("ctx.otNoPunch")}
          </span>
        </p>
      </Card>
    </section>
  );
}

function TimeCell({ label, value, changed }: { label: string; value: string; changed?: boolean }) {
  return (
    <div className="flex-1">
      <p className="text-app-footnote text-app-ink-2">{label}</p>
      <p
        className={cn(
          "mt-0.5 text-[22px] leading-7 font-[750] tracking-[-0.02em] tabular-nums",
          changed ? "text-app-plum" : "text-app-ink",
          value.length > 5 && "text-[17px] text-app-ink-3",
        )}
      >
        {value}
      </p>
    </div>
  );
}

function CorrectionContext({ c }: { c: Extract<RequestContext, { kind: "correction" }> }) {
  const { t } = useT();
  const none = t("ctx.corNone");
  return (
    <section>
      <BlockTitle>{t("ctx.corTimes")}</BlockTitle>
      <ListGroup>
        <div className="relative px-4 py-3.5">
          <p className="mb-2 text-app-subhead font-semibold text-app-ink-2">{t("lbl.recorded")}</p>
          <div className="flex gap-3">
            <TimeCell label={t("lbl.clockIn")} value={c.originalIn ?? none} />
            <TimeCell label={t("lbl.clockOut")} value={c.originalOut ?? none} />
          </div>
        </div>
        <div className="relative bg-app-plum-tint/50 px-4 py-3.5">
          <p className="mb-2 text-app-subhead font-semibold text-app-plum">{t("lbl.requested")}</p>
          <div className="flex gap-3">
            <TimeCell
              label={t("lbl.clockIn")}
              value={c.clockIn ?? none}
              changed={c.clockIn !== c.originalIn}
            />
            <TimeCell
              label={t("lbl.clockOut")}
              value={c.clockOut ?? none}
              changed={c.clockOut !== c.originalOut}
            />
          </div>
        </div>
      </ListGroup>
      {c.shift && (
        <p className="mt-2 px-4 text-app-footnote text-app-ink-2">
          {t("ctx.otShift")}: {shiftName(t, c.shift.code)}, {c.shift.start}–{c.shift.end}
        </p>
      )}
    </section>
  );
}

function ShiftContext({ c }: { c: Extract<RequestContext, { kind: "shift" }> }) {
  const { t } = useT();
  const f = useFmt();
  const len = (s: { start: string; end: string }) => {
    const [a, b] = [s.start, s.end].map((x) => {
      const [h, m] = x.split(":").map(Number);
      return (h ?? 0) * 60 + (m ?? 0);
    });
    return ((b! - a! + 1440) % 1440) / 60;
  };
  const swap = c.swapWithId ? employeeById(c.swapWithId) : null;
  return (
    <section>
      <BlockTitle>{t("ctx.shiftChange")}</BlockTitle>
      <Card className="p-4">
        <div className="flex items-stretch gap-3">
          <ShiftTile label={t("lbl.current")} code={c.from.code} s={c.from} hours={len(c.from)} />
          <span className="flex items-center text-app-ink-3">
            <ArrowRight size={20} />
          </span>
          <ShiftTile label={t("lbl.new")} code={c.to.code} s={c.to} hours={len(c.to)} accent />
        </div>
        {swap && (
          <div className="mt-4 flex items-center gap-3 border-t border-app-line pt-4">
            <Avatar employee={swap} size={36} />
            <p className="min-w-0 flex-1 truncate text-app-callout text-app-ink">
              <span className="text-app-ink-2">{t("lbl.swap")} </span>
              <span className="font-semibold">{swap.fullName}</span>
            </p>
          </div>
        )}
        <p className="mt-3 text-app-footnote text-app-ink-3">{f.weekdayDate(c.date)}</p>
      </Card>
    </section>
  );
  function ShiftTile({
    label,
    code,
    s,
    hours,
    accent,
  }: {
    label: string;
    code: string;
    s: { start: string; end: string };
    hours: number;
    accent?: boolean;
  }) {
    return (
      <div
        className={cn(
          "flex-1 rounded-[18px] px-3.5 py-3",
          accent ? "bg-[#dcf1f0] text-[#0c7472]" : "bg-app-sunken text-app-ink",
        )}
      >
        <p className={cn("text-app-footnote", accent ? "text-[#0c7472]" : "text-app-ink-2")}>
          {label}
        </p>
        <p className="mt-1 text-[16px] leading-5 font-bold">{shiftName(t, code)}</p>
        <p className="mt-0.5 text-[15px] font-semibold tabular-nums">
          {s.start}–{s.end}
        </p>
        <p className={cn("mt-0.5 text-app-footnote", accent ? "" : "text-app-ink-2")}>
          {t("ctx.shiftHours", { h: f.num(hours, 1) })}
        </p>
      </div>
    );
  }
}

function ReimburseContext({ c }: { c: Extract<RequestContext, { kind: "reimburse" }> }) {
  const { t } = useT();
  const openDoc = useDocViewer();
  const f = useFmt();
  const over = c.after !== null && c.after < 0;
  const used = c.limit ? Math.min(100, (c.used / c.limit) * 100) : 0;
  const thisOne = c.limit ? Math.min(100 - used, (c.amount / c.limit) * 100) : 0;
  return (
    <>
      <section>
        <BlockTitle>{t("ctx.reimbBalance")}</BlockTitle>
        <Card className="p-4">
          {c.limit === null ? (
            <p className="text-app-callout font-medium text-app-ink">{t("ctx.reimbNoLimit")}</p>
          ) : (
            <>
              <p className="text-[28px] leading-8 font-[750] tracking-[-0.035em] text-app-ink tabular-nums">
                {f.money(c.limit)}
              </p>
              <div className="mt-3 flex h-2.5 overflow-hidden rounded-full bg-app-sunken">
                <span className="h-full bg-app-ink-3/50" style={{ width: `${used}%` }} />
                <span
                  className={cn("h-full", over ? "bg-app-danger" : "bg-[#12805c]")}
                  style={{ width: `${thisOne}%` }}
                />
              </div>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <div>
                  <p className="text-app-footnote text-app-ink-2">{t("ctx.reimbUsedLabel")}</p>
                  <p className="text-[16px] font-bold text-app-ink tabular-nums">
                    {f.money(c.used)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-app-footnote text-app-ink-2">
                    {over ? t("ctx.reimbOverLabel") : t("ctx.reimbAfterLabel")}
                  </p>
                  <p
                    className={cn(
                      "text-[16px] font-bold tabular-nums",
                      over ? "text-app-danger" : "text-app-success",
                    )}
                  >
                    {f.money(Math.abs(c.after ?? 0))}
                  </p>
                </div>
              </div>
            </>
          )}
        </Card>
      </section>
      {c.receipts.length > 0 && (
        <ListGroup>
          {c.receipts.map((r, i) => (
            <button
              key={r.path}
              type="button"
              onClick={() => openDoc({ path: r.path, title: r.name })}
              className="app-press-row relative flex min-h-[64px] w-full items-center gap-3.5 px-4 py-2.5 text-left"
            >
              <IconTile icon={FileText} tone="green" />
              <span className="min-w-0 flex-1">
                <span className="block text-[16px] leading-[22px] font-semibold text-app-ink">
                  {t("lbl.receipt", { n: i + 1 })}
                </span>
                <span className="block truncate text-app-subhead text-app-ink-2">
                  {c.merchant}, {f.dayMonth(c.expenseDate)}
                </span>
              </span>
              <span className="text-[15px] font-semibold text-app-magenta">
                {t("ctx.openFile")}
              </span>
            </button>
          ))}
        </ListGroup>
      )}
    </>
  );
}

function CashContext({ c }: { c: Extract<RequestContext, { kind: "cash" }> }) {
  const { t } = useT();
  const f = useFmt();
  return (
    <section>
      <BlockTitle>{t("ctx.cashLines")}</BlockTitle>
      <ListGroup footer={t("ctx.cashDue", { date: f.date(c.dueDate) })}>
        {c.lines.map((l, i) => (
          <div key={i} className="relative flex items-center gap-3 px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-[16px] leading-[22px] font-semibold text-app-ink">
                {tr(t, `ca.line.${l.type}`, l.type)}
              </p>
              <p className="truncate text-app-subhead text-app-ink-2">{l.description}</p>
            </div>
            <p className="shrink-0 text-[15px] font-semibold text-app-ink tabular-nums">
              {f.money(l.amount)}
            </p>
          </div>
        ))}
        <div className="relative flex items-center justify-between px-4 py-3.5">
          <p className="text-[16px] font-bold text-app-ink">{t("lbl.total")}</p>
          <p className="text-[17px] font-[750] text-app-ink tabular-nums">{f.money(c.amount)}</p>
        </div>
      </ListGroup>
    </section>
  );
}

function DataContext({ c }: { c: Extract<RequestContext, { kind: "data" }> }) {
  const { t } = useT();
  const openDoc = useDocViewer();
  return (
    <section>
      <BlockTitle>{t("ctx.dataChange")}</BlockTitle>
      <ListGroup>
        {c.changes.map((x) =>
          x.field === "photo" ? (
            <div key={x.field} className="relative flex items-center gap-4 px-4 py-3.5">
              {c.photo ? (
                <img src={c.photo} alt="" className="h-16 w-16 rounded-[18px] object-cover" />
              ) : null}
              <div className="min-w-0">
                <p className="text-app-footnote font-semibold text-app-ink-2">
                  {t("request.dataChange.photo")}
                </p>
                <p className="mt-0.5 truncate text-[17px] leading-6 font-bold text-app-plum">
                  {x.to}
                </p>
              </div>
            </div>
          ) : (
            <div key={x.field} className="relative px-4 py-3.5">
              <p className="text-app-footnote font-semibold text-app-ink-2">
                {tr(t, `data.field.${x.field}`, x.label)}
              </p>
              <p className="mt-1 text-app-callout text-app-ink-3 line-through decoration-app-ink-3/60">
                {x.from || t("ctx.dataEmpty")}
              </p>
              <p className="mt-0.5 text-[17px] leading-6 font-bold text-app-plum">{x.to}</p>
            </div>
          ),
        )}
      </ListGroup>
      {c.attachment && (
        <ListGroup className="mt-3">
          <button
            type="button"
            onClick={() => openDoc({ path: c.attachment!, title: t("lbl.attachment") })}
            className="app-press-row relative flex min-h-[60px] w-full items-center gap-3.5 px-4 py-2.5 text-left"
          >
            <IconTile icon={Paperclip} tone="slate" />
            <span className="flex-1 text-[16px] font-semibold text-app-ink">
              {t("lbl.attachment")}
            </span>
            <span className="text-[15px] font-semibold text-app-magenta">{t("ctx.openFile")}</span>
          </button>
        </ListGroup>
      )}
    </section>
  );
}

// ── Detail rows ───────────────────────────────────────────────────────────

/** Localised detail rows. Reason and notes go in a quote above, not here. */
export function RequestDetailRows({ item, c }: { item: InboxItem; c: RequestContext }) {
  const { t } = useT();
  const f = useFmt();
  const rows: [string, ReactNode][] = [];
  switch (c.kind) {
    case "leave": {
      rows.push([t("lbl.policy"), t(`policy.${c.policyId}`)]);
      rows.push([t("lbl.dates"), f.range(c.start, c.end)]);
      rows.push([
        t("lbl.days"),
        c.halfDay
          ? `${t("lbl.halfDay")}, ${t(c.halfDay === "morning" ? "lbl.morning" : "lbl.afternoon").toLowerCase()}`
          : t("ctx.workdays", { n: f.num(c.days, 1) }),
      ]);
      const d = c.delegateId ? employeeById(c.delegateId) : null;
      if (d) rows.push([t("lbl.delegate"), d.fullName]);
      if (c.attachmentName) rows.push([t("lbl.attachment"), c.attachmentName]);
      break;
    }
    case "overtime":
      rows.push([t("lbl.date"), f.weekdayDate(c.date)]);
      rows.push([t("lbl.time"), `${c.start}–${c.end}`]);
      rows.push([t("lbl.duration"), f.duration(c.minutes)]);
      if (c.breakMinutes) rows.push([t("lbl.break"), f.duration(c.breakMinutes)]);
      rows.push([t("lbl.dayType"), tr(t, `day.${c.dayType}`, c.dayType)]);
      break;
    case "correction":
      rows.push([t("lbl.date"), f.weekdayDate(c.date)]);
      rows.push([t("lbl.category"), tr(t, `cor.${c.category}`, c.category)]);
      if (c.attachmentName) rows.push([t("lbl.attachment"), c.attachmentName]);
      break;
    case "shift":
      rows.push([t("lbl.date"), f.weekdayDate(c.date)]);
      rows.push([t("lbl.current"), `${c.from.start}–${c.from.end}`]);
      rows.push([t("lbl.new"), `${c.to.start}–${c.to.end}`]);
      break;
    case "reimburse":
      rows.push([t("lbl.number"), c.code]);
      rows.push([t("lbl.benefit"), t(`policy.${c.policyId}`)]);
      rows.push([t("lbl.expenseDate"), f.date(c.expenseDate)]);
      rows.push([t("lbl.merchant"), c.merchant]);
      rows.push([t("lbl.amount"), f.money(c.amount)]);
      break;
    case "cash":
      rows.push([t("lbl.number"), c.code]);
      rows.push([t("lbl.category"), tr(t, `ca.${c.category}`, c.category)]);
      rows.push([t("lbl.destination"), c.destination]);
      rows.push([t("lbl.useDate"), f.weekdayDate(c.useDate)]);
      break;
    case "facts":
      for (const r of c.rows) {
        const v = r.value;
        const value =
          "text" in v
            ? v.text
            : "money" in v
              ? f.money(v.money)
              : "month" in v
                ? f.month(v.month)
                : "date" in v
                  ? f.date(v.date)
                  : "count" in v
                    ? t(`gen.unit.${v.unit}`, { n: v.count })
                    : tr(t, v.key, v.fallback);
        if (value) rows.push([t(`gen.f.${r.label}`), value]);
      }
      break;
    case "generic":
      for (const d of c.details) {
        const label = tr(t, `gen.${d.label}`, "");
        if (label) rows.push([label, d.value]);
      }
      break;
  }
  if (!rows.length) return null;
  void item;
  return (
    <ListGroup title={t("req.details")}>
      {rows.map(([label, value]) => (
        <DetailRow key={label} label={label} value={value} />
      ))}
    </ListGroup>
  );
}

/** The requester's words (reason or note), shown as a quote. */
export function reasonOf(c: RequestContext): string | null {
  switch (c.kind) {
    case "leave":
    case "overtime":
    case "correction":
    case "shift":
      return c.reason || null;
    case "reimburse":
      return c.description || null;
    case "cash":
      return null;
    case "data":
      return c.note || null;
    default:
      return null;
  }
}

/** A warning line when the request needs a closer look. */
export function warningOf(c: RequestContext, t: TFn): string | null {
  if (c.kind === "overtime" && c.weekMinutes > c.weekLimit) return t("ctx.otWeekOver");
  return null;
}

export function WarningLine({ text }: { text: string }) {
  return (
    <p className="flex items-center gap-2 rounded-[16px] bg-app-warning-tint px-3.5 py-2.5 text-app-subhead font-semibold text-app-warning">
      <TriangleAlert size={16} />
      {text}
    </p>
  );
}
