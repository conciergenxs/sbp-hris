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
  myThrSlips,
  type PayslipDetail,
  type PayslipLine,
  type ThrSlip,
} from "@/lib/api/app-account";
import { employeePayslips, type EmployeePayslip } from "@/lib/api/payroll";
import {
  BottomSheet,
  EmptyState,
  Header,
  PillButton,
  Screen,
  ScreenBody,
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
 * Slip gaji on one screen: the month is picked on the plum card (the latest
 * by default), with that month's net pay and account on the card and its
 * breakdown on the panel below.
 */

const DOTS = "Rp ••••••";

/**
 * Payslip component label, by payroll component code. Custom components and
 * one-off adjustments keep the name HR gave them.
 */
function lineLabel(l: PayslipLine, t: TFn) {
  // An apprentice's BASIC line is their allowance (uang saku), not a wage.
  if (l.code === "BASIC" && l.label.startsWith("Apprentice"))
    return tOr(t, "payslip.code.BASIC_APPRENTICE", l.label);
  if (l.code === "ADJ") return l.label || t("payslip.code.ADJ");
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
  const list = useApi(() => employeePayslips(me.id), [me.id]);
  const thr = useApi(() => myThrSlips(me.id), [me.id]);
  const slips = useMemo(() => (list.data ?? []).filter((s) => s.published), [list.data]);
  const [picked, setPicked] = useState(runId);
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
        thr.reload();
        q.reload();
      }}
      footer={
        shown && (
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
            <NetCard
              p={shown}
              slips={slips}
              onPick={(id) => setPicked(id)}
              hidden={hidden}
              onToggle={() => {
                haptic();
                setHidden((h) => !h);
              }}
            />
            <HistoryPanel className={cn("transition-opacity", !p && "opacity-60")}>
              <Breakdown
                key={shown.runId}
                p={shown}
                hidden={hidden}
                thr={
                  thr.data && thr.data.length > 0 ? (
                    <ThrGroup
                      slips={thr.data}
                      month={shown.month}
                      hidden={hidden}
                      onOpenSlip={(id) => setPicked(id)}
                    />
                  ) : null
                }
              />
            </HistoryPanel>
          </>
        )}
      </ScreenBody>
    </Screen>
  );
}

// ── Take-home pay ─────────────────────────────────────────────────────────

/** The month picker, then net pay, when it was paid and the account it went to. */
function NetCard({
  p,
  slips,
  onPick,
  hidden,
  onToggle,
}: {
  p: PayslipDetail;
  slips: EmployeePayslip[];
  onPick: (runId: string) => void;
  hidden: boolean;
  onToggle: () => void;
}) {
  const { t } = useT();
  const f = useFmt();
  const [showAcct, setShowAcct] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [nonce, setNonce] = useState(0);
  const prev = slips[slips.findIndex((s) => s.runId === p.runId) + 1];
  const delta = prev ? p.totals.net - prev.net : 0;
  return (
    <PlumCard>
      <div className="px-5 pt-5">
        <button
          type="button"
          onClick={() => {
            setNonce((n) => n + 1);
            setSheet(true);
          }}
          className="app-press flex h-11 w-full items-center gap-2.5 rounded-full bg-white/14 px-4 text-[15px] font-semibold text-white outline-none"
        >
          <CalendarDays size={18} className="shrink-0 text-white/80" />
          <span className="flex-1 truncate text-left">{f.month(p.month)}</span>
          <ChevronDown size={18} className="shrink-0 text-white/70" />
        </button>
        <div className="mt-4 flex items-center gap-3.5">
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
      <MonthSheet
        key={nonce}
        open={sheet}
        onClose={() => setSheet(false)}
        slips={slips}
        current={p.month}
        onPick={(id) => {
          setSheet(false);
          onPick(id);
        }}
      />
    </PlumCard>
  );
}

/** A year of months; only the ones with a payslip can be picked. */
function MonthSheet({
  open,
  onClose,
  slips,
  current,
  onPick,
}: {
  open: boolean;
  onClose: () => void;
  slips: EmployeePayslip[];
  current: string;
  onPick: (runId: string) => void;
}) {
  const { t } = useT();
  const f = useFmt();
  const byMonth = new Map(slips.map((s) => [s.month, s]));
  const years = slips.map((s) => Number(s.month.slice(0, 4)));
  const [year, setYear] = useState(Number(current.slice(0, 4)));
  return (
    <BottomSheet open={open} onOpenChange={(o) => !o && onClose()} title={t("payslip.pickMonth")}>
      <div className="flex items-center justify-between">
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
          const on = k === current;
          return (
            <button
              key={k}
              type="button"
              aria-pressed={on}
              disabled={!slip}
              onClick={() => slip && onPick(slip.runId)}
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

// ── Breakdown ─────────────────────────────────────────────────────────────

/**
 * Earnings and deductions; then what the
 * company paid on top and the month's attendance, which do not change it.
 */
function Breakdown({
  p,
  hidden,
  thr,
}: {
  p: PayslipDetail;
  hidden: boolean;
  /** THR slips: paid on their own, so listed between this pay and its extras. */
  thr?: ReactNode;
}) {
  const { t } = useT();
  const f = useFmt();
  const m = (n: number) => (hidden ? DOTS : f.money(n));
  const neg = (n: number) => (hidden ? DOTS : `−${f.money(n)}`);
  const otherDed = p.deductions.reduce((s, l) => s + l.amount, 0);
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
            subtitle={t(otherDed ? "payslip.deductionsHintOther" : "payslip.deductionsHint")}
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
            {!refund && (
              <AmountLine
                label={t("payslip.tax")}
                hint={`${
                  p.tax.method === "TER"
                    ? t("payslip.taxTer", { cat: p.tax.category, rate: f.num(p.tax.terRate, 2) })
                    : t("payslip.taxAnnual")
                }, PTKP ${p.ptkp}`}
                amount={neg(p.tax.pph21)}
                negative
              />
            )}
            {p.deductions.map((l, i) => (
              <AmountLine
                key={`${l.code}-${i}`}
                label={lineLabel(l, t)}
                hint={lineHint(l, t)}
                amount={neg(l.amount)}
                negative
              />
            ))}
            <Foot>
              {refund
                ? t("payslip.refundDedNote")
                : p.tax.method === "TER"
                  ? t("payslip.taxTerNote")
                  : t("payslip.taxAnnualNote")}
              {p.tax.thrTaxed > 0 && (
                <> {t("payslip.thrTaxNote", { amount: hidden ? DOTS : f.money(p.tax.thrTaxed) })}</>
              )}
            </Foot>
          </Fold>
        </HistoryGroup>
      </div>

      {thr}

      <HistoryGroup
        title={t("payslip.moreInfo")}
        footer={
          <span className="mt-3 block text-center text-app-ink-3">
            {t("payslip.footer", { company: p.company.legalName })}
          </span>
        }
      >
        <Fold
          art="medical"
          title={t("payslip.benefits")}
          subtitle={t("payslip.benefitsHint")}
          value={m(p.totals.benefits)}
        >
          {p.benefits.map((l, i) => (
            <AmountLine key={`${l.code}-${i}`} label={lineLabel(l, t)} amount={m(l.amount)} />
          ))}
          <Foot>{t("payslip.benefitsNote")}</Foot>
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

// ── THR ───────────────────────────────────────────────────────────────────

/**
 * THR is paid on its own transfer before Idul Fitri, so it isn't part of the
 * month's take-home pay; its tax is, and the row says which slip that is.
 */
function ThrGroup({
  slips,
  month,
  hidden,
  onOpenSlip,
}: {
  slips: ThrSlip[];
  /** The payslip month on screen; its THR opens by itself. */
  month: string;
  hidden: boolean;
  onOpenSlip: (runId: string) => void;
}) {
  const { t } = useT();
  const f = useFmt();
  const m = (n: number) => (hidden ? DOTS : f.money(n));
  return (
    <HistoryGroup title={t("payslip.thr.title")}>
      {slips.map((s) => (
        <Fold
          key={s.runId}
          art="celebrate"
          title={s.name}
          subtitle={t("payslip.thr.paidOn", { date: f.date(s.paymentDate) })}
          value={m(s.amount)}
          defaultOpen={s.taxedInMonth === month}
        >
          <AmountLine label={t("payslip.thr.wage")} amount={m(s.wage)} />
          <AmountLine
            label={t("payslip.thr.service")}
            amount={t("payslip.thr.serviceValue", { n: s.serviceMonths })}
          />
          <AmountLine
            label={t("payslip.thr.factor")}
            amount={
              s.factor >= 1
                ? t("payslip.thr.full")
                : t("payslip.thr.prorated", { n: Math.round(s.factor * 12) })
            }
          />
          <AmountLine label={t("payslip.thr.amount")} amount={m(s.amount)} strong />
          <AmountLine
            label={t("payslip.thr.transferTo")}
            amount={`${s.bank.name} ${maskTail(s.bank.accountNumber)}`}
          />
          <Foot>
            {t("payslip.thr.taxNote", { month: f.month(s.taxedInMonth) })}
            {s.taxedInRunId && s.taxedInMonth !== month && (
              <button
                type="button"
                onClick={() => onOpenSlip(s.taxedInRunId!)}
                className="app-press mt-1.5 block font-semibold text-app-magenta outline-none"
              >
                {t("payslip.thr.openSlip", { month: f.month(s.taxedInMonth) })}
              </button>
            )}
          </Foot>
        </Fold>
      ))}
    </HistoryGroup>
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
