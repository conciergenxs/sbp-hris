import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import { Banknote, Check, ChevronDown, SearchX, Wallet } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useApi } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { getLoan, type LoanRow } from "@/lib/api/app-requests";
import type { Installment } from "@/mocks/finance/store";
import {
  DetailRow,
  EmptyState,
  Header,
  ListGroup,
  ListRow,
  Screen,
  ScreenBody,
  SectionTitle,
  Skeleton,
  SkeletonCard,
  useDocViewer,
} from "@/components/mobile";
import { IllustratedTile } from "@/components/mobile/illustrated-icons";
import { useSlipMonths } from "@/components/mobile/account/slip-link";
import {
  ApprovalTimeline,
  FinanceStatusPill,
  HistoryPanel,
  LoadError,
  Meter,
  SummaryCard,
  inboxStatusOf,
  loanArt,
  type TimelineExtra,
} from "@/components/mobile/requests";

export const Route = createFileRoute("/app/pinjaman/$id")({ component: LoanDetail });

type Loan = LoanRow & { schedule: Installment[] };

function LoanDetail() {
  const { id } = Route.useParams();
  const { t } = useT();
  const q = useApi(() => getLoan(id), [id]);
  const header = <Header title={t("screen.pinjaman.id")} backTo="/app/pinjaman" />;

  if (q.error && !q.data)
    return (
      <Screen header={header}>
        <ScreenBody>
          {/not found/i.test(q.error.message) ? (
            <EmptyState
              icon={SearchX}
              tone="slate"
              title={t("req.notFound")}
              body={t("req.notFoundBody")}
            />
          ) : (
            <LoadError onRetry={q.reload} />
          )}
        </ScreenBody>
      </Screen>
    );
  if (!q.data)
    return (
      <Screen header={header}>
        <ScreenBody>
          <SkeletonCard className="h-[260px]" />
          <Skeleton className="h-[320px] rounded-app-card" />
        </ScreenBody>
      </Screen>
    );

  const l = q.data;
  return (
    <Screen header={header}>
      <ScreenBody>
        <Summary l={l} />
        <HistoryPanel noFooter>
          {l.status === "Pending" || l.status === "Rejected" ? (
            <>
              <Progress l={l} />
              {l.status === "Pending" && <Schedule l={l} plan />}
              <Info l={l} />
            </>
          ) : (
            <>
              <Schedule l={l} />
              <Info l={l} />
              <Progress l={l} />
            </>
          )}
        </HistoryPanel>
      </ScreenBody>
    </Screen>
  );
}

// ── Summary ───────────────────────────────────────────────────────────────

function Summary({ l }: { l: Loan }) {
  const { t } = useT();
  const f = useFmt();
  const active = l.status === "Active";
  return (
    <SummaryCard
      plum
      art={loanArt(l.policyId)}
      status={<FinanceStatusPill status={l.status} />}
      eyebrow={t(`policy.${l.policyId}`)}
      title={l.purpose}
      value={f.money(active ? l.remaining : l.principal)}
      caption={
        active ? t("ln.remainingOf", { principal: f.money(l.principal) }) : t("ln.principal")
      }
    >
      {active && (
        <>
          <Meter onDark className="mt-4" used={l.paidPrincipal} total={l.principal} />
          <p className="mt-2 text-[13.5px] text-white/70">
            {t("ln.progressShort", { paid: l.paidCount, total: l.tenor })}
          </p>
        </>
      )}
      <div className="-mx-2 mt-4 grid grid-cols-[1.25fr_0.9fr_1fr] gap-2 rounded-[18px] bg-white/12 px-4 py-3">
        {[
          [t("ln.monthly"), f.money(l.monthlyInstallment)],
          [t("ln.tenor"), t("ln.months", { n: l.tenor })],
          [
            t("ln.interest"),
            l.interestType === "None"
              ? t("ln.noInterest")
              : t("ln.flat", { r: f.num(l.annualRate, 1) }),
          ],
        ].map(([k, v]) => (
          <div key={k} className="min-w-0">
            <p className="truncate text-[12.5px] font-semibold text-white/65">{k}</p>
            <p className="mt-0.5 text-[14.5px] leading-5 font-bold whitespace-nowrap text-white tabular-nums">
              {v}
            </p>
          </div>
        ))}
      </div>
    </SummaryCard>
  );
}

// ── Schedule ──────────────────────────────────────────────────────────────

/**
 * The installments, paid ones folded into one line so the next deductions
 * lead. `plan` is the preview for a request still in review.
 */
function Schedule({ l, plan }: { l: Loan; plan?: boolean }) {
  const { t } = useT();
  const f = useFmt();
  const [all, setAll] = useState(false);
  const slips = useSlipMonths();
  if (!l.schedule.length) return null;
  const done = l.schedule.filter((s) => s.status === "Deducted");
  const rest = l.schedule.filter((s) => s.status !== "Deducted");
  const shownRest = all ? rest : rest.slice(0, 4);
  const nextNo = l.nextInstallment?.no;
  return (
    <section>
      <SectionTitle title={plan ? t("ln.plan") : t("ln.schedule")} count={l.schedule.length} />
      <div className="-mx-4 [&>*+*]:before:absolute [&>*+*]:before:top-0 [&>*+*]:before:right-4 [&>*+*]:before:left-[62px] [&>*+*]:before:h-px [&>*+*]:before:bg-app-line [&>*+*]:before:content-['']">
        {done.length > 0 && !all && (
          <Row
            lead={
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-app-success text-white">
                <Check size={15} strokeWidth={3} />
              </span>
            }
            title={t("ln.paidRows", { n: done.length })}
            sub={`${f.month(done[0]!.month)} – ${f.month(done[done.length - 1]!.month)}`}
            amount={f.money(done.reduce((s, r) => s + r.total, 0))}
            muted
          />
        )}
        {(all ? l.schedule : shownRest).map((s) => (
          <InstallmentRow
            key={s.no}
            s={s}
            next={s.no === nextNo}
            slipRunId={s.status === "Deducted" ? slips[s.month] : undefined}
          />
        ))}
      </div>
      {(rest.length > 4 || done.length > 0) && (
        <button
          type="button"
          onClick={() => setAll((a) => !a)}
          className="app-press mt-1 flex h-10 items-center gap-1 px-1 text-[15px] font-semibold text-app-magenta outline-none"
        >
          {all ? t("ln.less") : t("ln.all", { n: l.schedule.length })}
          <ChevronDown
            size={18}
            className={cn("transition-transform duration-300", all && "rotate-180")}
          />
        </button>
      )}
    </section>
  );
}

/** A deducted installment opens the payslip it was taken from. */
function InstallmentRow({
  s,
  next,
  slipRunId,
}: {
  s: Installment;
  next: boolean;
  slipRunId?: string;
}) {
  const { t } = useT();
  const f = useFmt();
  const paid = s.status === "Deducted" || s.status === "Settled early";
  const now = s.status === "In current run" || next;
  const off = s.status === "Cancelled";
  const row = (
    <Row
      lead={
        <span
          className={cn(
            "flex h-8 w-8 items-center justify-center rounded-full text-[13px] font-bold tabular-nums",
            paid
              ? "bg-app-success text-white"
              : now
                ? "bg-app-magenta text-white"
                : "bg-app-sunken text-app-ink-2",
          )}
        >
          {paid ? <Check size={15} strokeWidth={3} /> : s.no}
        </span>
      }
      title={<span className={cn(off && "text-app-ink-3 line-through")}>{f.month(s.month)}</span>}
      sub={
        (s.status === "Deducted"
          ? slipRunId
            ? t("ln.st.deductedIn", { month: f.month(s.month) })
            : t("ln.st.deducted")
          : s.status === "Settled early"
            ? t("ln.st.early")
            : off
              ? t("ln.st.cancelled")
              : now
                ? t("ln.st.thisRun")
                : t("ln.st.scheduled")) +
        (s.interest > 0 ? `, ${t("ln.inclInterest", { n: f.money(s.interest) })}` : "")
      }
      amount={f.money(s.total)}
      muted={paid}
    />
  );
  return slipRunId ? (
    <Link
      to="/app/slip-gaji/$runId"
      params={{ runId: slipRunId }}
      className="app-press-row relative block outline-none"
    >
      {row}
    </Link>
  ) : (
    row
  );
}

function Row({
  lead,
  title,
  sub,
  amount,
  muted,
}: {
  lead: ReactNode;
  title: ReactNode;
  sub: string;
  amount: string;
  muted?: boolean;
}) {
  return (
    <div className="relative flex min-h-[58px] items-center gap-3.5 px-4 py-2">
      {lead}
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-semibold text-app-ink">{title}</p>
        <p className="truncate text-app-footnote text-app-ink-2">{sub}</p>
      </div>
      <span
        className={cn(
          "shrink-0 text-[15px] font-bold tabular-nums",
          muted ? "text-app-ink-3" : "text-app-ink",
        )}
      >
        {amount}
      </span>
    </div>
  );
}

// ── Details and progress ──────────────────────────────────────────────────

function Info({ l }: { l: Loan }) {
  const { t } = useT();
  const f = useFmt();
  const openDoc = useDocViewer();
  const signed = l.status !== "Pending" && l.status !== "Rejected";
  return (
    <section>
      <SectionTitle title={t("ln.details")} />
      <div className="flex flex-col gap-3">
        <ListGroup>
          <DetailRow label={t("req.code")} value={l.code} />
          <DetailRow
            label={t("ln.sent")}
            value={`${f.date(l.submittedAt)}, ${f.time(l.submittedAt)}`}
          />
          {l.startMonth && <DetailRow label={t("ln.start")} value={f.month(l.startMonth)} />}
          {l.startMonth && l.endMonth && (
            <DetailRow label={t("ln.end")} value={f.month(l.endMonth)} />
          )}
          {l.totalInterest > 0 && (
            <DetailRow label={t("ln.totalInterest")} value={f.money(l.totalInterest)} />
          )}
        </ListGroup>
        {signed && (
          <ListGroup>
            <ListRow
              leading={<IllustratedTile name="dataChange" size={40} />}
              title={t("ln.agreement")}
              subtitle={t("ln.agreementSub")}
              onClick={() => openDoc({ path: l.agreementPath, title: t("ln.agreement") })}
            />
          </ListGroup>
        )}
      </div>
    </section>
  );
}

/** Approvals, then the transfer and the first deduction from salary. */
function Progress({ l }: { l: Loan }) {
  const { t } = useT();
  const f = useFmt();
  const pending = l.status === "Pending";
  const first = l.startMonth ?? l.schedule[0]?.month;
  const extra: TimelineExtra[] =
    l.status === "Rejected"
      ? []
      : [
          {
            key: "transfer",
            icon: Banknote,
            title: t("ln.tl.transfer"),
            subtitle: pending ? t("ln.tl.transferSub") : undefined,
            state: pending ? "upcoming" : "done",
          },
          {
            key: "deduct",
            icon: Wallet,
            title: first ? t("ln.tl.deduct", { month: f.month(first) }) : t("ln.tl.deductPlain"),
            state: pending ? "upcoming" : "done",
          },
        ];
  return (
    <section>
      <SectionTitle title={pending ? t("req.status") : t("ln.tl.title")} />
      <ApprovalTimeline
        submittedAt={l.submittedAt}
        submitterId={l.employeeId}
        steps={l.steps}
        status={inboxStatusOf(l.status)}
        extra={extra}
      />
    </section>
  );
}
