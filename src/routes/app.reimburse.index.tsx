import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { ReceiptText } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { appNow } from "@/lib/app/clock";
import { useApi, invalidate } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import {
  reimburseOverview,
  type BenefitBalance,
  type ReimbursementRow,
} from "@/lib/api/app-requests";
import {
  AppLink,
  Card,
  EmptyState,
  Header,
  HeroCard,
  IconTile,
  ListGroup,
  ListRow,
  PillButton,
  Screen,
  ScreenBody,
  SectionTitle,
  Skeleton,
  SkeletonList,
} from "@/components/mobile";
import {
  BENEFIT_ICON,
  FilterChips,
  LoadError,
  Meter,
  RowStatus,
} from "@/components/mobile/requests";

export const Route = createFileRoute("/app/reimburse/")({ component: ReimburseOverview });

type Filter = "all" | "Pending" | "Approved" | "Paid" | "Rejected" | "Cancelled";

function ReimburseOverview() {
  const me = useMe();
  const { t } = useT();
  const navigate = useNavigate();
  const q = useApi(() => reimburseOverview(me.id), [me.id]);
  return (
    <Screen
      header={<Header large title={t("screen.reimburse")} backTo="/app" />}
      onRefresh={async () => {
        invalidate();
        await q.reload();
      }}
      footer={
        <PillButton
          block
          icon={ReceiptText}
          onClick={() => navigate({ to: "/app/reimburse/baru" })}
        >
          {t("re.request")}
        </PillButton>
      }
    >
      <ScreenBody>
        {q.error && !q.data ? (
          <LoadError onRetry={q.reload} />
        ) : !q.data ? (
          <>
            <Skeleton className="h-[188px] rounded-app-hero" />
            <SkeletonList rows={3} />
          </>
        ) : (
          <>
            <Totals balances={q.data.balances} requests={q.data.requests} />
            <Balances balances={q.data.balances} />
            <History requests={q.data.requests} />
          </>
        )}
      </ScreenBody>
    </Screen>
  );
}

function Totals({
  balances,
  requests,
}: {
  balances: BenefitBalance[];
  requests: ReimbursementRow[];
}) {
  const { t } = useT();
  const f = useFmt();
  const capped = balances.filter((b) => b.remaining !== null);
  const left = capped.reduce((s, b) => s + (b.remaining ?? 0), 0);
  const limit = capped.reduce((s, b) => s + (b.limit ?? 0), 0);
  const used = capped.reduce((s, b) => s + b.used, 0);
  const pending = balances.reduce((s, b) => s + b.pending, 0);
  const year = appNow().getFullYear();
  const paid = requests
    .filter((r) => r.status === "Paid" && r.expenseDate.startsWith(String(year)))
    .reduce((s, r) => s + r.amount, 0);
  return (
    <HeroCard>
      <p className="text-[15px] font-semibold text-white/75">{t("re.totalLeft", { year })}</p>
      <p className="mt-2 text-[36px] leading-[44px] font-[750] tracking-[-0.04em] text-white tabular-nums">
        {f.money(left)}
      </p>
      <p className="mt-0.5 text-app-footnote text-white/65">
        {t("re.ofLimit", { limit: f.money(limit) })}
      </p>
      <Meter onDark className="mt-4" used={used} pending={pending} total={limit} />
      <div className="mt-4 grid grid-cols-2 gap-2">
        <div>
          <p className="text-[13px] font-medium text-white/65">{t("re.pendingTotal")}</p>
          <p className="mt-0.5 text-[17px] font-bold text-white tabular-nums">{f.money(pending)}</p>
        </div>
        <div>
          <p className="text-[13px] font-medium text-white/65">{t("re.paidTotal")}</p>
          <p className="mt-0.5 text-[17px] font-bold text-white tabular-nums">{f.money(paid)}</p>
        </div>
      </div>
    </HeroCard>
  );
}

function Balances({ balances }: { balances: BenefitBalance[] }) {
  const { t } = useT();
  const f = useFmt();
  return (
    <section>
      <SectionTitle title={t("re.balances")} />
      <div className="overflow-hidden rounded-app-card bg-app-surface shadow-app-card [&>a+a]:border-t [&>a+a]:border-app-line">
        {balances.map((b) => {
          const Icon = BENEFIT_ICON[b.policyId] ?? ReceiptText;
          return (
            <AppLink
              key={b.policyId}
              to={`/app/reimburse/baru?policy=${b.policyId}`}
              className="app-press-row flex items-center gap-3.5 px-4 py-3.5 outline-none"
            >
              <IconTile icon={Icon} tone="green" />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="truncate text-[16px] font-semibold text-app-ink">
                    {t(`policy.${b.policyId}`)}
                  </p>
                  <p className="shrink-0 text-[15px] font-bold text-app-ink tabular-nums">
                    {b.remaining === null ? t("re.noLimit") : f.money(b.remaining)}
                  </p>
                </div>
                {b.limit !== null ? (
                  <>
                    <Meter
                      className="mt-2"
                      used={b.used}
                      pending={b.pending}
                      total={b.limit}
                      tone="green"
                    />
                    <p className="mt-1.5 text-app-footnote text-app-ink-2">
                      {t("re.usedOf", {
                        used: f.moneyShort(b.used + b.pending),
                        limit: f.moneyShort(b.limit),
                      })}
                    </p>
                  </>
                ) : (
                  <p className="mt-0.5 text-app-footnote text-app-ink-2">
                    {b.maxPerRequest
                      ? t("re.maxPer", { max: f.moneyShort(b.maxPerRequest) })
                      : t("re.noLimitHint")}
                  </p>
                )}
              </div>
            </AppLink>
          );
        })}
      </div>
    </section>
  );
}

function History({ requests }: { requests: ReimbursementRow[] }) {
  const { t } = useT();
  const f = useFmt();
  const navigate = useNavigate();
  const [filter, setFilter] = useState<Filter>("all");
  const shown = filter === "all" ? requests : requests.filter((r) => r.status === filter);
  const groups = useMemo(() => {
    const m = new Map<string, ReimbursementRow[]>();
    for (const r of shown) {
      const k = r.submittedAt.slice(0, 7);
      m.set(k, [...(m.get(k) ?? []), r]);
    }
    return [...m];
  }, [shown]);

  return (
    <section className="flex flex-col gap-3">
      <SectionTitle title={t("re.history")} className="mb-0" />
      {!requests.length ? (
        <Card>
          <EmptyState
            icon={ReceiptText}
            tone="green"
            title={t("re.emptyTitle")}
            body={t("re.emptyBody")}
            className="py-4"
            action={
              <PillButton
                size="md"
                variant="secondary"
                onClick={() => navigate({ to: "/app/reimburse/baru" })}
              >
                {t("re.request")}
              </PillButton>
            }
          />
        </Card>
      ) : (
        <>
          <FilterChips
            value={filter}
            onChange={setFilter}
            options={(["all", "Pending", "Approved", "Paid", "Rejected"] as Filter[]).map((v) => ({
              value: v,
              label:
                v === "all"
                  ? t("req.filter.all")
                  : v === "Paid"
                    ? t("req.st.paid")
                    : t(`status.${v.toLowerCase()}`),
              count: v === "all" ? undefined : requests.filter((r) => r.status === v).length,
            }))}
          />
          {!shown.length ? (
            <p className="px-1 py-8 text-center text-app-callout text-app-ink-2">
              {t("req.filter.none")}
            </p>
          ) : (
            groups.map(([month, rows]) => (
              <ListGroup key={month} title={<span className="text-[15px]">{f.month(month)}</span>}>
                {rows.map((r) => (
                  <ListRow
                    key={r.id}
                    icon={BENEFIT_ICON[r.policyId] ?? ReceiptText}
                    tone="green"
                    title={t(`policy.${r.policyId}`)}
                    subtitle={`${f.money(r.amount)}, ${f.dayMonth(r.expenseDate)}`}
                    meta={
                      <RowStatus
                        status={r.status}
                        steps={r.steps}
                        label={
                          r.status === "Paid" && r.payrollMonth
                            ? t("re.paidIn", { month: f.month(r.payrollMonth) })
                            : r.status === "Approved" && r.payrollMonth
                              ? t("re.payIn", { month: f.month(r.payrollMonth) })
                              : undefined
                        }
                      />
                    }
                    to={`/app/reimburse/${r.id}`}
                    className={cn(r.status === "Cancelled" && "opacity-70")}
                  />
                ))}
              </ListGroup>
            ))
          )}
        </>
      )}
    </section>
  );
}
