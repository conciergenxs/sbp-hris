import { useMemo, useState, type ReactNode } from "react";
import {
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  FileDown,
  Landmark,
  Wallet,
} from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useT, type TFn } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { useApi } from "@/lib/use-api";
import {
  getPayslipDetail,
  myPayslips,
  type PayslipDetail,
  type PayslipLine,
} from "@/lib/api/app-account";
import type { EmployeePayslip } from "@/lib/api/payroll";
import {
  BottomSheet,
  EmptyState,
  Header,
  PillButton,
  Screen,
  ScreenBody,
  ListRow,
  SegmentedPills,
  Skeleton,
  SkeletonList,
  haptic,
} from "@/components/mobile";
import { IllustratedTile, type IllustratedKey } from "@/components/mobile/illustrated-icons";
import { useDocViewer } from "@/components/mobile/doc-context";
import { AmountLine, Stat } from "@/components/mobile/account/bits";
import { maskTail, tOr } from "@/components/mobile/account/text";
import { HistoryGroup, HistoryPanel, LoadError, PlumCard } from "@/components/mobile/requests";

/**
 * Slip gaji on one screen. One month (the latest by default) shows its net
 * pay, account and breakdown; a range of months shows the total take-home
 * pay and one row per month, each opening that month's slip.
 */

type Range = { from: string; to: string };

const DOTS = "Rp ••••••";

/**
 * Payslip component label, by payroll component code. Custom components and
 * one-off adjustments keep the name HR gave them.
 */
function lineLabel(l: PayslipLine, t: TFn) {
  // An intern's BASIC line is their allowance (uang saku), not a wage.
  if (l.code === "BASIC" && l.label.startsWith("Intern "))
    return tOr(t, "payslip.code.BASIC_INTERN", l.label);
  if (l.code === "ADJ") return l.label || t("payslip.code.ADJ");
  // JKK's rate is the company's risk class, carried on the engine's label.
  if (l.code === "JKK") {
    const rate = /([\d.]+)%/.exec(l.label)?.[1];
    return rate ? t("payslip.code.JKK", { rate }) : "BPJS JKK";
  }
  if (l.code === "CA")
    return t(l.label === "Cash advance overspend" ? "payslip.code.CA_IN" : "payslip.code.CA_OUT");
  return tOr(t, `payslip.code.${l.code}`, l.label);
}

/** Which claim, loan or adjustment a line is, when there can be several of a kind. */
function lineHint(l: PayslipLine, t: TFn): string | undefined {
  if (l.code === "REIMB") return l.label.replace(/^Reimbursement:\s*/, "");
  if (l.code === "LOAN") return l.label.replace(/^Loan installment:\s*/, "");
  if (l.code === "ADJ") return t("payslip.adjHint");
  if (l.code === "BONUS" && l.label && l.label !== "Bonus") return l.label;
  return undefined;
}

/** `runId` opens a given month (a notification link); otherwise the latest. */
export function PayslipScreen({ runId }: { runId?: string }) {
  const me = useMe();
  const { t } = useT();
  const f = useFmt();
  const open = useDocViewer();
  const list = useApi(() => myPayslips(me.id), [me.id]);
  const slips = useMemo(() => (list.data ?? []).filter((s) => s.published), [list.data]);
  const [picked, setPicked] = useState(runId);
  const [range, setRange] = useState<Range | null>(null);
  const current = picked ?? slips[0]?.runId;
  const q = useApi(
    () => (current ? getPayslipDetail(current, me.id) : Promise.resolve(null)),
    [current, me.id],
  );
  const [hidden, setHidden] = useState(false);
  const p = q.data && q.data.runId === current ? q.data : undefined;
  // While another month loads, keep the last one on screen, dimmed.
  const shown = p ?? q.data ?? undefined;

  return (
    <Screen
      header={<Header title={t("screen.slip-gaji")} large backTo="/app" />}
      onRefresh={async () => {
        list.reload();
        q.reload();
      }}
      footer={
        shown &&
        !range && (
          <PillButton
            block
            icon={FileDown}
            onClick={() =>
              open({
                path: shown.pdfPath,
                title: t("payslip.pdfTitle", { month: f.month(shown.month) }),
                meta: shown.company.legalName,
                fileName: `Slip-gaji-${shown.month}-${shown.employee.code}.pdf`,
              })
            }
          >
            {t("payslip.download")}
          </PillButton>
        )
      }
    >
      <ScreenBody>
        {(list.error && !list.data) || (q.error && !shown) ? (
          <LoadError
            onRetry={() => {
              list.reload();
              q.reload();
            }}
          />
        ) : list.data && !slips.length ? (
          <EmptyState
            icon={Wallet}
            tone="magenta"
            title={t("payslip.emptyTitle")}
            body={t("payslip.emptyBody")}
          />
        ) : !shown ? (
          <>
            <Skeleton className="h-[300px] rounded-app-card" />
            <SkeletonList rows={4} />
          </>
        ) : (
          <>
            <MonthPicker
              p={shown}
              slips={slips}
              range={range}
              onPick={(id) => {
                setRange(null);
                setPicked(id);
              }}
              onRange={setRange}
            />
            {range ? (
              <RangeView
                range={range}
                slips={slips}
                hidden={hidden}
                onToggle={() => {
                  haptic();
                  setHidden((h) => !h);
                }}
                onOpen={(id) => {
                  setRange(null);
                  setPicked(id);
                }}
              />
            ) : (
              <>
                <NetCard
                  p={shown}
                  slips={slips}
                  hidden={hidden}
                  onToggle={() => {
                    haptic();
                    setHidden((h) => !h);
                  }}
                />
                <HistoryPanel className={cn("transition-opacity", !p && "opacity-60")}>
                  <Breakdown key={shown.runId} p={shown} hidden={hidden} />
                </HistoryPanel>
              </>
            )}
          </>
        )}
      </ScreenBody>
    </Screen>
  );
}

// ── Take-home pay ─────────────────────────────────────────────────────────

/** The month or range the screen shows, above the card; tapping it opens the picker. */
function MonthPicker({
  p,
  slips,
  range,
  onPick,
  onRange,
}: {
  p: PayslipDetail;
  slips: EmployeePayslip[];
  range: Range | null;
  onPick: (runId: string) => void;
  onRange: (r: Range) => void;
}) {
  const f = useFmt();
  const [sheet, setSheet] = useState(false);
  const [nonce, setNonce] = useState(0);
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setNonce((n) => n + 1);
          setSheet(true);
        }}
        className="app-press flex h-12 w-full items-center gap-2.5 rounded-full bg-app-surface px-4 text-[15px] font-semibold text-app-ink ring-1 ring-app-line outline-none"
      >
        <CalendarDays size={18} className="shrink-0 text-app-ink-3" />
        <span className="flex-1 truncate text-left">
          {range ? rangeLabel(f, range) : f.month(p.month)}
        </span>
        <ChevronDown size={18} className="shrink-0 text-app-ink-3" />
      </button>
      <MonthSheet
        key={nonce}
        open={sheet}
        onClose={() => setSheet(false)}
        slips={slips}
        current={p.month}
        range={range}
        onPick={(id) => {
          setSheet(false);
          onPick(id);
        }}
        onRange={(r) => {
          setSheet(false);
          onRange(r);
        }}
      />
    </>
  );
}

/** Net pay, when it was paid and the account it went to. */
function NetCard({
  p,
  slips,
  hidden,
  onToggle,
}: {
  p: PayslipDetail;
  slips: EmployeePayslip[];
  hidden: boolean;
  onToggle: () => void;
}) {
  const { t } = useT();
  const f = useFmt();
  const [showAcct, setShowAcct] = useState(false);
  const prev = slips[slips.findIndex((s) => s.runId === p.runId) + 1];
  const delta = prev ? p.totals.net - prev.net : 0;
  return (
    <PlumCard>
      <div className="px-5 pt-5">
        <div className="flex items-center gap-3.5">
          <IllustratedTile name="payslip" size={50} />
          <div className="min-w-0 flex-1">
            <p className="text-[14px] leading-[18px] font-semibold text-white/75">
              {t("payslip.net")}
            </p>
            <button
              type="button"
              onClick={onToggle}
              className="block max-w-full truncate text-left text-[28px] leading-9 font-[750] tracking-[-0.04em] text-white tabular-nums outline-none"
            >
              {hidden ? DOTS : f.money(p.totals.net)}
            </button>
          </div>
          <button
            type="button"
            aria-label={hidden ? t("payslip.showAmounts") : t("payslip.hideAmounts")}
            onClick={onToggle}
            className="app-press -mr-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/14 text-white outline-none"
          >
            {hidden ? <Eye size={18} /> : <EyeOff size={18} />}
          </button>
        </div>
        <p className="mt-2 text-[14px] leading-5 text-white/70">
          {t("payslip.paidOnLong", { date: f.weekdayDate(p.paymentDate) })}
          {!hidden && prev && (
            <>
              {", "}
              {delta === 0
                ? t("payslip.sameAsLastShort")
                : t(delta > 0 ? "payslip.upShort" : "payslip.downShort", {
                    amount: f.money(Math.abs(delta)),
                  })}
            </>
          )}
        </p>
      </div>
      <button
        type="button"
        onClick={() => {
          haptic();
          setShowAcct((s) => !s);
        }}
        aria-label={showAcct ? t("payslip.hideAccount") : t("payslip.showAccount")}
        className="app-press m-3 mt-4 flex min-h-[60px] w-[calc(100%-24px)] items-center gap-3 rounded-[18px] bg-white/12 px-4 py-2.5 text-left outline-none"
      >
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/16">
          <Landmark size={17} className="text-white" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] leading-[18px] text-white/70">
            {t("payslip.transferTo")}
          </span>
          <span className="block truncate text-[15px] leading-5 font-semibold text-white tabular-nums">
            {p.bank.name} {showAcct ? p.bank.accountNumber : maskTail(p.bank.accountNumber)}
          </span>
        </span>
        {showAcct ? (
          <EyeOff size={17} className="shrink-0 text-white/70" />
        ) : (
          <Eye size={17} className="shrink-0 text-white/70" />
        )}
      </button>
    </PlumCard>
  );
}

const rangeLabel = (f: ReturnType<typeof useFmt>, r: Range) =>
  r.from === r.to ? f.month(r.from) : `${f.month(r.from)} – ${f.month(r.to)}`;

/**
 * A year of months; only the ones with a payslip can be picked. "Satu bulan"
 * opens one month; "Rentang" takes a first and a last month.
 */
function MonthSheet({
  open,
  onClose,
  slips,
  current,
  range,
  onPick,
  onRange,
}: {
  open: boolean;
  onClose: () => void;
  slips: EmployeePayslip[];
  current: string;
  range: Range | null;
  onPick: (runId: string) => void;
  onRange: (r: Range) => void;
}) {
  const { t } = useT();
  const f = useFmt();
  const byMonth = new Map(slips.map((s) => [s.month, s]));
  const years = slips.map((s) => Number(s.month.slice(0, 4)));
  const [mode, setMode] = useState<"month" | "range">(range ? "range" : "month");
  const [from, setFrom] = useState<string | null>(null);
  const [year, setYear] = useState(Number((range?.to ?? current).slice(0, 4)));
  const pick = (k: string, slip: EmployeePayslip) => {
    if (mode === "month") return onPick(slip.runId);
    if (!from) return setFrom(k);
    onRange(k < from ? { from: k, to: from } : { from, to: k });
  };
  const inPicked = (k: string) =>
    mode === "month"
      ? k === current
      : from
        ? k === from
        : !!range && k >= range.from && k <= range.to;
  return (
    <BottomSheet open={open} onOpenChange={(o) => !o && onClose()} title={t("payslip.pickPeriod")}>
      <SegmentedPills
        tone="surface"
        value={mode}
        onChange={(v) => {
          setMode(v);
          setFrom(null);
        }}
        options={[
          { value: "month", label: t("payslip.mode.month") },
          { value: "range", label: t("payslip.mode.range") },
        ]}
      />
      {mode === "range" && (
        <p className="mt-3 px-1 text-app-footnote text-app-ink-2">
          {from ? t("payslip.rangeTo", { month: f.month(from) }) : t("payslip.rangeFrom")}
        </p>
      )}
      <div className="mt-3 flex items-center justify-between">
        <button
          type="button"
          aria-label={t("req.period.prev")}
          disabled={year <= Math.min(...years)}
          onClick={() => setYear((y) => y - 1)}
          className="app-press flex h-10 w-10 items-center justify-center rounded-full bg-app-sunken text-app-ink outline-none disabled:opacity-35"
        >
          <ChevronLeft size={20} />
        </button>
        <span className="text-[17px] font-bold text-app-ink tabular-nums">{year}</span>
        <button
          type="button"
          aria-label={t("req.period.next")}
          disabled={year >= Math.max(...years)}
          onClick={() => setYear((y) => y + 1)}
          className="app-press flex h-10 w-10 items-center justify-center rounded-full bg-app-sunken text-app-ink outline-none disabled:opacity-35"
        >
          <ChevronRight size={20} />
        </button>
      </div>
      <div className="mt-2 mb-2 grid grid-cols-4 gap-1.5">
        {f.monthsShort.map((label, i) => {
          const k = `${year}-${String(i + 1).padStart(2, "0")}`;
          const slip = byMonth.get(k);
          const on = inPicked(k);
          return (
            <button
              key={k}
              type="button"
              aria-pressed={on}
              disabled={!slip}
              onClick={() => slip && pick(k, slip)}
              className={cn(
                "app-press flex h-12 items-center justify-center rounded-[14px] text-[15px] font-semibold outline-none disabled:text-app-ink-3 disabled:opacity-50",
                on ? "bg-app-magenta text-white" : "text-app-ink",
              )}
            >
              {label}
            </button>
          );
        })}
      </div>
    </BottomSheet>
  );
}

/** A range of months: the total take-home pay, then one row per month. */
function RangeView({
  range,
  slips,
  hidden,
  onToggle,
  onOpen,
}: {
  range: Range;
  slips: EmployeePayslip[];
  hidden: boolean;
  onToggle: () => void;
  onOpen: (runId: string) => void;
}) {
  const { t } = useT();
  const f = useFmt();
  const rows = slips.filter((s) => s.month >= range.from && s.month <= range.to);
  const total = rows.reduce((sum, s) => sum + s.net, 0);
  return (
    <>
      <PlumCard>
        <div className="flex items-center gap-3.5 px-5 py-5">
          <IllustratedTile name="payslip" size={50} />
          <div className="min-w-0 flex-1">
            <p className="text-[14px] leading-[18px] font-semibold text-white/75">
              {t("payslip.rangeTotal", { n: rows.length })}
            </p>
            <button
              type="button"
              onClick={onToggle}
              className="block max-w-full truncate text-left text-[28px] leading-9 font-[750] tracking-[-0.04em] text-white tabular-nums outline-none"
            >
              {hidden ? DOTS : f.money(total)}
            </button>
          </div>
          <button
            type="button"
            aria-label={hidden ? t("payslip.showAmounts") : t("payslip.hideAmounts")}
            onClick={onToggle}
            className="app-press -mr-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/14 text-white outline-none"
          >
            {hidden ? <Eye size={18} /> : <EyeOff size={18} />}
          </button>
        </div>
      </PlumCard>
      <HistoryPanel>
        <HistoryGroup>
          {rows.map((s) => (
            <ListRow
              key={s.runId}
              leading={<IllustratedTile name="payslip" size={40} />}
              title={f.month(s.month)}
              subtitle={t("payslip.paidOnLong", { date: f.dayMonth(s.paymentDate) })}
              value={hidden ? DOTS : f.money(s.net)}
              onClick={() => onOpen(s.runId)}
            />
          ))}
        </HistoryGroup>
      </HistoryPanel>
    </>
  );
}

// ── Breakdown ─────────────────────────────────────────────────────────────

/**
 * Earnings and deductions; then what the
 * company paid on top and the month's attendance, which do not change it.
 */
function Breakdown({ p, hidden }: { p: PayslipDetail; hidden: boolean }) {
  const { t } = useT();
  const f = useFmt();
  const m = (n: number) => (hidden ? DOTS : f.money(n));
  const neg = (n: number) => (hidden ? DOTS : `−${f.money(n)}`);
  // A December refund (negative PPh 21) is paid as an earning, not a deduction,
  // so earnings minus deductions is always the take-home pay.
  const refund = p.tax.pph21 < 0;
  const a = p.attendance;
  return (
    <>
      <div>
        <p className="mb-2 text-[16px] font-bold text-app-ink">{t("payslip.breakdown")}</p>
        <HistoryGroup>
          <Fold
            art="payday"
            title={t("payslip.earnings")}
            subtitle={t("payslip.items", { n: p.earnings.length })}
            value={m(p.totals.earnings)}
            defaultOpen
          >
            {p.earnings.map((l, i) => (
              <AmountLine
                key={`${l.code}-${i}`}
                label={lineLabel(l, t)}
                hint={lineHint(l, t)}
                amount={m(l.amount)}
              />
            ))}
            {refund && <Foot>{t("payslip.refundNote")}</Foot>}
            {p.proration && (
              <Foot>
                {t("payslip.prorated", {
                  days: p.proration.daysEmployed,
                  of: p.proration.daysInMonth,
                })}
              </Foot>
            )}
          </Fold>
          <Fold
            art="unpaid"
            title={t("payslip.deductions")}
            subtitle={t("payslip.items", {
              n: p.bpjs.length + (refund ? 0 : 1) + p.deductions.length,
            })}
            value={neg(p.totals.deductions)}
          >
            {p.bpjs.map((l, i) => (
              <AmountLine
                key={`${l.code}-${i}`}
                label={lineLabel(l, t)}
                amount={neg(l.amount)}
                negative
              />
            ))}
            {!refund && <AmountLine label={t("payslip.tax")} amount={neg(p.tax.pph21)} negative />}
            {p.deductions.map((l, i) => (
              <AmountLine
                key={`${l.code}-${i}`}
                label={lineLabel(l, t)}
                hint={lineHint(l, t)}
                amount={neg(l.amount)}
                negative
              />
            ))}
            {refund && <Foot>{t("payslip.refundDedNote")}</Foot>}
          </Fold>
        </HistoryGroup>
      </div>

      <HistoryGroup title={t("payslip.moreInfo")}>
        <Fold
          art="medical"
          title={t("payslip.benefits")}
          subtitle={t("payslip.benefitsHint")}
          value={m(p.totals.benefits)}
        >
          {p.benefits.map((l, i) => (
            <AmountLine key={`${l.code}-${i}`} label={lineLabel(l, t)} amount={m(l.amount)} />
          ))}
        </Fold>
        <Fold
          art="calendar"
          title={t("payslip.attendance")}
          subtitle={t("payslip.attendanceLine", { n: a.presentDays, of: a.scheduledDays })}
        >
          <div className="-mx-2 flex">
            <Stat value={a.presentDays} label={t("payslip.att.present")} />
            <Stat value={a.leaveDays} label={t("payslip.att.leave")} />
            <Stat
              value={a.lateCount}
              label={t("payslip.att.late")}
              tone={a.lateCount ? "text-app-warning" : undefined}
            />
            <Stat
              value={a.absentDays}
              label={t("payslip.att.absent")}
              tone={a.absentDays ? "text-app-danger" : undefined}
            />
          </div>
          {a.overtimeHours > 0 && (
            <AmountLine
              label={t("payslip.att.overtime")}
              amount={t("payslip.hours", { n: f.num(a.overtimeHours, 1) })}
            />
          )}
        </Fold>
      </HistoryGroup>
    </>
  );
}

/** A flat row of the panel that opens onto its lines. */
function Fold({
  art,
  title,
  subtitle,
  value,
  defaultOpen = false,
  children,
}: {
  art: IllustratedKey;
  title: ReactNode;
  subtitle?: ReactNode;
  value?: ReactNode;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="relative">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => {
          haptic();
          setOpen((o) => !o);
        }}
        className="app-press-row flex min-h-[64px] w-full items-center gap-3.5 px-4 py-2.5 text-left outline-none focus-visible:bg-app-sunken"
      >
        <IllustratedTile name={art} size={40} />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-3">
            <span className="min-w-0 flex-1 truncate text-[16px] leading-[22px] font-semibold text-app-ink">
              {title}
            </span>
            {value !== undefined && (
              <span className="shrink-0 text-[15px] leading-[22px] font-semibold text-app-ink tabular-nums">
                {value}
              </span>
            )}
          </span>
          {subtitle && (
            <span className="mt-0.5 block truncate text-app-subhead text-app-ink-2">
              {subtitle}
            </span>
          )}
        </span>
        <ChevronDown
          size={18}
          strokeWidth={2.4}
          className={cn(
            "-mr-1 shrink-0 text-app-ink-3 transition-transform duration-300 ease-app-spring",
            open && "rotate-180",
          )}
        />
      </button>
      <div
        className={cn(
          "grid transition-[grid-template-rows] duration-[380ms] ease-app-spring",
          open ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
        )}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="mx-4 mb-3 rounded-[16px] bg-app-sunken px-4 py-1.5">{children}</div>
        </div>
      </div>
    </div>
  );
}

function Foot({ children }: { children: ReactNode }) {
  return (
    <p className="border-t border-app-line pt-2.5 pb-1.5 text-app-footnote text-app-ink-3">
      {children}
    </p>
  );
}
