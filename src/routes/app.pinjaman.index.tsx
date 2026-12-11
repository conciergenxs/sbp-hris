import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { HandCoins, Landmark } from "lucide-react";
import { useApi, invalidate } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { loanOverview, type LoanOverview, type LoanRow } from "@/lib/api/app-requests";
import {
  EmptyState,
  Header,
  ListRow,
  PillButton,
  Screen,
  ScreenBody,
  Skeleton,
  SkeletonList,
} from "@/components/mobile";
import { IllustratedTile } from "@/components/mobile/illustrated-icons";
import {
  HistoryGroup,
  HistoryPanel,
  LoadError,
  Meter,
  PlumCard,
  RowStatus,
  loanArt,
} from "@/components/mobile/requests";

export const Route = createFileRoute("/app/pinjaman/")({ component: Loans });

/**
 * Pinjaman, laid out like Lembur and Reimburse: what is left to repay and
 * how much a month is still free on the plum card, then my loans below.
 */
function Loans() {
  const me = useMe();
  const { t } = useT();
  const navigate = useNavigate();
  const q = useApi(() => loanOverview(me.id), [me.id]);
  return (
    <Screen
      header={<Header large title={t("screen.pinjaman")} backTo="/app" />}
      onRefresh={async () => {
        invalidate();
        await q.reload();
      }}
      footer={
        <PillButton block icon={HandCoins} onClick={() => navigate({ to: "/app/pinjaman/baru" })}>
          {t("ln.request")}
        </PillButton>
      }
    >
      <ScreenBody>
        {q.error && !q.data ? (
          <LoadError onRetry={q.reload} />
        ) : !q.data ? (
          <>
            <Skeleton className="h-[250px] rounded-app-card" />
            <SkeletonList rows={3} />
          </>
        ) : (
          <>
            <LoanCard ov={q.data} />
            <HistoryPanel>
              <MyLoans loans={q.data.loans} />
            </HistoryPanel>
          </>
        )}
      </ScreenBody>
    </Screen>
  );
}

// ── Summary card ──────────────────────────────────────────────────────────

function LoanCard({ ov }: { ov: LoanOverview }) {
  const { t } = useT();
  const f = useFmt();
  const active = ov.loans.filter((l) => l.status === "Active");
  const remaining = active.reduce((s, l) => s + l.remaining, 0);
  const principal = active.reduce((s, l) => s + l.principal, 0);
  const paid = active.reduce((s, l) => s + l.paidPrincipal, 0);
  const next = active.filter((l) => l.nextInstallment);
  const nextTotal = next.reduce((s, l) => s + l.nextInstallment!.total, 0);
  const nextMonth = next.map((l) => l.nextInstallment!.month).sort()[0];
  const free = Math.max(0, ov.maxMonthly - ov.usedMonthly);
  const one = active.length === 1 ? active[0]! : null;

  return (
    <PlumCard>
      <div className="px-5 pt-5 pb-4">
        <div className="flex items-center gap-3.5">
          <IllustratedTile name="loan" size={50} />
          <div className="min-w-0 flex-1">
            <p className="text-[14px] leading-[18px] font-semibold text-white/75">
              {t("ln.remaining")}
            </p>
            <p className="truncate text-[28px] leading-9 font-[750] tracking-[-0.04em] text-white tabular-nums">
              {f.money(remaining)}
            </p>
          </div>
        </div>
        {active.length > 0 ? (
          <>
            <Meter onDark className="mt-4" used={paid} total={principal} />
            <p className="mt-2 text-[13.5px] leading-[18px] text-white/70">
              {one
                ? t("ln.progress", {
                    paid: one.paidCount,
                    total: one.tenor,
                    principal: f.money(one.principal),
                  })
                : t("ln.activeCount", { n: active.length })}
            </p>
          </>
        ) : (
          <p className="mt-3 text-[13.5px] leading-[18px] text-white/70">{t("ln.noneActive")}</p>
        )}
      </div>

      {/* The next deduction, and what is still free under the 30% cap. */}
      <div className="mx-3 mb-3 flex rounded-[18px] bg-white/12">
        {nextMonth && (
          <>
            <Figure
              label={t("ln.nextIn", { month: f.monthsShort[Number(nextMonth.slice(5, 7)) - 1]! })}
              value={f.money(nextTotal)}
              foot={t("ln.fromSalary")}
            />
            <span aria-hidden className="my-4 w-px shrink-0 bg-white/18" />
          </>
        )}
        <Figure
          label={t("ln.free")}
          value={f.money(free)}
          foot={t("ln.freeFoot", { max: f.money(ov.maxMonthly) })}
        />
      </div>
    </PlumCard>
  );
}

function Figure({ label, value, foot }: { label: string; value: string; foot: string }) {
  return (
    <div className="min-w-0 flex-1 px-4 py-3.5">
      <p className="truncate text-[13.5px] font-semibold text-white/80">{label}</p>
      <p className="mt-1 truncate text-[19px] leading-6 font-[750] tracking-[-0.02em] text-white tabular-nums">
        {value}
      </p>
      <p className="truncate text-[12.5px] leading-[17px] text-white/60">{foot}</p>
    </div>
  );
}

// ── My loans ──────────────────────────────────────────────────────────────

function MyLoans({ loans }: { loans: LoanRow[] }) {
  const { t } = useT();
  if (!loans.length)
    return (
      <EmptyState
        icon={Landmark}
        tone="slate"
        title={t("ln.emptyTitle")}
        body={t("ln.emptyBody")}
        className="py-8"
      />
    );
  const groups: [string, LoanRow[]][] = [
    [t("ln.g.review"), loans.filter((l) => l.status === "Pending")],
    [t("ln.g.active"), loans.filter((l) => l.status === "Active")],
    [t("ln.g.done"), loans.filter((l) => l.status !== "Pending" && l.status !== "Active")],
  ];
  return (
    <>
      <p className="text-[16px] font-bold text-app-ink">
        {t("ln.mine")} <span className="font-semibold text-app-ink-3">· {loans.length}</span>
      </p>
      {groups
        .filter(([, rows]) => rows.length)
        .map(([title, rows]) => (
          <HistoryGroup key={title} title={title}>
            {rows.map((l) => (
              <LoanItem key={l.id} l={l} />
            ))}
          </HistoryGroup>
        ))}
    </>
  );
}

function LoanItem({ l }: { l: LoanRow }) {
  const { t } = useT();
  const f = useFmt();
  const subtitle =
    l.status === "Active"
      ? t("ln.row.active", {
          left: f.money(l.remaining),
          n: l.tenor - l.paidCount,
        })
      : l.status === "Paid off" && l.endMonth
        ? t("ln.row.paidOff", { amount: f.money(l.principal), month: f.month(l.endMonth) })
        : `${f.money(l.principal)}, ${t("ln.months", { n: l.tenor })}`;
  return (
    <ListRow
      leading={<IllustratedTile name={loanArt(l.policyId)} size={40} />}
      title={t(`policy.${l.policyId}`)}
      subtitle={subtitle}
      // The group or the subtitle already says where it stands; a pill only for a rejection.
      meta={
        l.status === "Pending" || l.status === "Active" || l.status === "Paid off" ? undefined : (
          <RowStatus pill status={l.status} steps={l.steps} />
        )
      }
      to={`/app/pinjaman/${l.id}`}
    />
  );
}
