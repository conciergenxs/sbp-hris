import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import {
  CalendarCheck2,
  Eye,
  EyeOff,
  FileDown,
  HandCoins,
  HeartPulse,
  Landmark,
  MinusCircle,
  ReceiptText,
  ShieldPlus,
} from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useT, type TFn } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { useApi } from "@/lib/use-api";
import { getPayslipDetail, type PayslipDetail, type PayslipLine } from "@/lib/api/app-account";
import {
  Header,
  IconButton,
  PillButton,
  Screen,
  ScreenBody,
  Skeleton,
  SkeletonList,
  haptic,
} from "@/components/mobile";
import { PayslipGate } from "@/components/mobile/account/payslip-lock";
import { DocViewerProvider } from "@/components/mobile/account/doc-viewer";
import { useDocViewer } from "@/components/mobile/account/doc-context";
import { AmountLine, Collapsible, LoadError, Stat } from "@/components/mobile/account/bits";
import { maskTail, tOr } from "@/components/mobile/account/text";

export const Route = createFileRoute("/app/slip-gaji/$runId")({
  component: () => (
    <PayslipGate backTo="/app/slip-gaji">
      <DocViewerProvider>
        <PayslipScreen />
      </DocViewerProvider>
    </PayslipGate>
  ),
});

/** Payslip component label, by payroll component code. */
function lineLabel(l: PayslipLine, t: TFn) {
  return tOr(t, `payslip.code.${l.code}`, l.label);
}

function PayslipScreen() {
  const { runId } = Route.useParams();
  const me = useMe();
  const { t } = useT();
  const f = useFmt();
  const open = useDocViewer();
  const q = useApi(() => getPayslipDetail(runId, me.id), [runId, me.id]);
  const [hidden, setHidden] = useState(false);
  const p = q.data;
  const title = p
    ? t("payslip.pdfTitle", { month: f.month(p.month) })
    : t("screen.slip-gaji.runId");
  return (
    <Screen
      header={
        <Header
          title={p ? f.month(p.month) : t("screen.slip-gaji.runId")}
          backTo="/app/slip-gaji"
          action={
            <IconButton
              icon={hidden ? Eye : EyeOff}
              label={hidden ? t("payslip.showAmounts") : t("payslip.hideAmounts")}
              onClick={() => {
                haptic();
                setHidden((h) => !h);
              }}
            />
          }
        />
      }
      footer={
        p && (
          <PillButton
            block
            icon={FileDown}
            onClick={() =>
              open({
                path: p.pdfPath,
                title,
                meta: p.company.legalName,
                fileName: `Slip-gaji-${p.month}-${p.employee.code}.pdf`,
              })
            }
          >
            {t("payslip.download")}
          </PillButton>
        )
      }
    >
      <ScreenBody className="gap-4 pt-3">
        {q.error ? (
          <LoadError onRetry={q.reload} />
        ) : !p ? (
          <>
            <Skeleton className="h-[380px] rounded-app-card" />
            <SkeletonList rows={4} />
          </>
        ) : (
          <Body p={p} hidden={hidden} />
        )}
      </ScreenBody>
    </Screen>
  );
}

function Body({ p, hidden }: { p: PayslipDetail; hidden: boolean }) {
  const { t } = useT();
  const f = useFmt();
  const m = (n: number) => (hidden ? "Rp ••••••" : f.money(n));
  const neg = (n: number) => (hidden ? "Rp ••••••" : `−${f.money(n)}`);
  const otherDed = p.deductions.reduce((s, l) => s + l.amount, 0);
  const a = p.attendance;
  return (
    <>
      <Receipt p={p} hidden={hidden} />
      <Composition p={p} hidden={hidden} />

      <div className="mt-3 flex flex-col gap-3">
        <Collapsible
          icon={ReceiptText}
          tone="green"
          title={t("payslip.earnings")}
          subtitle={t("payslip.items", { n: p.earnings.length })}
          value={m(p.totals.earnings)}
          defaultOpen
        >
          {p.earnings.map((l) => (
            <AmountLine key={l.code} label={lineLabel(l, t)} amount={m(l.amount)} />
          ))}
          {p.proration && (
            <p className="pt-1 pb-1 text-app-footnote text-app-ink-3">
              {t("payslip.prorated", {
                days: p.proration.daysEmployed,
                of: p.proration.daysInMonth,
              })}
            </p>
          )}
        </Collapsible>

        <Collapsible
          icon={HeartPulse}
          tone="blue"
          title={t("payslip.bpjs")}
          subtitle={t("payslip.bpjsHint")}
          value={neg(p.totals.bpjs)}
        >
          {p.bpjs.map((l) => (
            <AmountLine key={l.code} label={lineLabel(l, t)} amount={neg(l.amount)} negative />
          ))}
        </Collapsible>

        <Collapsible
          icon={Landmark}
          tone="amber"
          title={t("payslip.tax")}
          subtitle={
            p.tax.method === "TER"
              ? t("payslip.taxTer", { cat: p.tax.category, rate: f.num(p.tax.terRate, 2) })
              : t("payslip.taxAnnual")
          }
          value={neg(p.tax.pph21)}
        >
          <AmountLine label={t("payslip.taxGross")} amount={m(p.tax.monthlyGross)} />
          <AmountLine
            label={t("payslip.taxRate")}
            amount={p.tax.method === "TER" ? `${f.num(p.tax.terRate, 2)}%` : "Pasal 17"}
          />
          <AmountLine label={t("payslip.taxPtkp")} amount={p.ptkp} />
          <AmountLine label={t("payslip.tax")} amount={neg(p.tax.pph21)} strong />
          <p className="pt-1 pb-1 text-app-footnote text-app-ink-3">
            {p.tax.method === "TER" ? t("payslip.taxTerNote") : t("payslip.taxAnnualNote")}
          </p>
        </Collapsible>

        {p.deductions.length > 0 && (
          <Collapsible
            icon={MinusCircle}
            tone="rose"
            title={t("payslip.otherDeductions")}
            subtitle={t("payslip.items", { n: p.deductions.length })}
            value={neg(otherDed)}
          >
            {p.deductions.map((l) => (
              <AmountLine key={l.code} label={lineLabel(l, t)} amount={neg(l.amount)} negative />
            ))}
          </Collapsible>
        )}

        <Collapsible
          icon={ShieldPlus}
          tone="teal"
          title={t("payslip.benefits")}
          subtitle={t("payslip.benefitsHint")}
          value={m(p.totals.benefits)}
        >
          {p.benefits.map((l) => (
            <AmountLine key={l.code} label={lineLabel(l, t)} amount={m(l.amount)} />
          ))}
          <p className="pt-1 pb-1 text-app-footnote text-app-ink-3">{t("payslip.benefitsNote")}</p>
        </Collapsible>

        <Collapsible
          icon={CalendarCheck2}
          tone="violet"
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
        </Collapsible>
      </div>
      <p className="px-2 pt-1 text-center text-app-footnote text-app-ink-3">
        {t("payslip.footer", { company: p.company.legalName })}
      </p>
    </>
  );
}

// ── The receipt ─────────────────────────────────────────────────────────────

function Receipt({ p, hidden }: { p: PayslipDetail; hidden: boolean }) {
  const { t } = useT();
  const f = useFmt();
  const [showAcct, setShowAcct] = useState(false);
  return (
    <section className="relative">
      <div className="relative overflow-hidden rounded-t-app-card bg-app-surface shadow-app-card">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-[radial-gradient(90%_100%_at_50%_0%,rgb(196_0_122/0.08)_0%,transparent_70%)]"
        />
        <div className="relative flex items-center gap-3 px-5 pt-5">
          <img src="/brand/sbp-mark.png" alt="" className="h-9 w-9" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-bold text-app-ink">{p.company.shortName}</p>
            <p className="truncate text-[13px] font-medium text-app-ink-3">{p.company.legalName}</p>
          </div>
        </div>
        <div className="relative px-5 pt-7 pb-6 text-center">
          <p className="text-[15px] font-semibold text-app-ink-2">{t("payslip.net")}</p>
          <p className="mt-1 text-app-display tracking-[-0.045em] text-app-ink tabular-nums">
            {hidden ? "Rp ••••••••" : f.money(p.totals.net)}
          </p>
          <p className="mt-2 text-[15px] font-medium text-app-ink-2">
            {t("payslip.paidOnLong", { date: f.weekdayDate(p.paymentDate) })}
          </p>
          <button
            type="button"
            onClick={() => {
              haptic();
              setShowAcct((s) => !s);
            }}
            className="app-press mx-auto mt-4 flex h-10 items-center gap-2 rounded-full bg-app-sunken pr-3 pl-3.5 text-[14px] font-semibold text-app-ink"
            aria-label={showAcct ? t("payslip.hideAccount") : t("payslip.showAccount")}
          >
            <Landmark size={16} className="text-app-ink-2" />
            <span className="tabular-nums">
              {p.bank.name} {showAcct ? p.bank.accountNumber : maskTail(p.bank.accountNumber)}
            </span>
            {showAcct ? (
              <EyeOff size={15} className="text-app-ink-3" />
            ) : (
              <Eye size={15} className="text-app-ink-3" />
            )}
          </button>
        </div>
      </div>
      {/* Perforation */}
      <div className="relative h-6 bg-app-surface" aria-hidden>
        <span className="absolute top-1/2 -left-3 h-6 w-6 -translate-y-1/2 rounded-full bg-app-canvas" />
        <span className="absolute top-1/2 -right-3 h-6 w-6 -translate-y-1/2 rounded-full bg-app-canvas" />
        <span className="absolute top-1/2 right-5 left-5 border-t-2 border-dashed border-app-line" />
      </div>
      <div className="rounded-b-app-card bg-app-surface px-5 pt-1 pb-4 shadow-app-card">
        <Meta label={t("payslip.name")} value={p.employee.name} />
        <Meta label={t("payslip.position")} value={p.employee.position} />
        <Meta label={t("payslip.employeeId")} value={p.employee.code} />
        <Meta label={t("payslip.period")} value={f.month(p.month)} />
      </div>
    </section>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-1.5">
      <span className="shrink-0 text-[14px] text-app-ink-2">{label}</span>
      <span className="min-w-0 truncate text-right text-[14px] font-semibold text-app-ink">
        {value}
      </span>
    </div>
  );
}

// ── Where the pay went ──────────────────────────────────────────────────────

function Composition({ p, hidden }: { p: PayslipDetail; hidden: boolean }) {
  const { t } = useT();
  const f = useFmt();
  const gross = Math.max(1, p.totals.earnings);
  const other = p.deductions.reduce((s, l) => s + l.amount, 0);
  const parts = [
    { key: "net", value: p.totals.net, color: "bg-app-plum", dot: "bg-app-plum" },
    { key: "bpjs", value: p.totals.bpjs, color: "bg-[#2a5db0]", dot: "bg-[#2a5db0]" },
    { key: "tax", value: p.tax.pph21, color: "bg-app-amber", dot: "bg-app-amber" },
    { key: "other", value: other, color: "bg-[#be2848]", dot: "bg-[#be2848]" },
  ].filter((x) => x.value > 0);
  return (
    <section className="mt-3 rounded-app-card bg-app-surface p-5 shadow-app-card">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-app-headline text-app-ink">{t("payslip.split")}</h2>
        <span className="text-[14px] font-semibold text-app-ink-2 tabular-nums">
          {hidden ? "Rp ••••••" : f.money(p.totals.earnings)}
        </span>
      </div>
      <div className="mt-4 flex h-3 gap-[3px] overflow-hidden rounded-full" aria-hidden>
        {parts.map((x) => (
          <span
            key={x.key}
            className={cn("h-full rounded-[3px] first:rounded-l-full last:rounded-r-full", x.color)}
            style={{ width: `${(x.value / gross) * 100}%` }}
          />
        ))}
      </div>
      <ul className="mt-4 flex flex-col gap-2.5">
        {parts.map((x) => (
          <li key={x.key} className="flex items-center gap-2.5 text-[15px]">
            <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full", x.dot)} />
            <span className="min-w-0 flex-1 truncate text-app-ink-2">
              {t(`payslip.split.${x.key}`)}
            </span>
            <span className="font-semibold text-app-ink tabular-nums">
              {f.num((x.value / gross) * 100, 0)}%
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
