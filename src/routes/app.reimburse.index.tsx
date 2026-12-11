import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { ReceiptText } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useApi, invalidate } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { reimburseOverview, type ReimbursementRow } from "@/lib/api/app-requests";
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
  HistoryFilters,
  ReimburseBalanceCard,
  HistoryGroup,
  HistoryPanel,
  LoadError,
  RowStatus,
  benefitArt,
  inPeriod,
  type Period,
} from "@/components/mobile/requests";

export const Route = createFileRoute("/app/reimburse/")({ component: ReimburseOverview });

type Status = "Pending" | "Approved" | "Paid" | "Rejected" | "Cancelled";

/**
 * Reimburse, laid out like Cuti and Talenta's Benefit reimbursement: one card
 * with the balance and a way into each benefit, then my requests with a
 * period and a filter.
 */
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
            <Skeleton className="h-[210px] rounded-app-card" />
            <Skeleton className="h-11 rounded-full" />
            <SkeletonList rows={3} />
          </>
        ) : (
          <>
            <ReimburseBalanceCard balances={q.data.balances} />
            <HistoryPanel>
              <MyRequests requests={q.data.requests} />
            </HistoryPanel>
          </>
        )}
      </ScreenBody>
    </Screen>
  );
}

// ── My requests ───────────────────────────────────────────────────────────

function MyRequests({ requests }: { requests: ReimbursementRow[] }) {
  const { t } = useT();
  const f = useFmt();
  const months = useMemo(() => new Set(requests.map((r) => r.submittedAt.slice(0, 7))), [requests]);
  const types = useMemo(() => [...new Set(requests.map((r) => r.policyId))], [requests]);
  const [period, setPeriod] = useState<Period>(null);
  const [type, setType] = useState<string | "all">("all");
  const [status, setStatus] = useState<Status | "all">("all");

  if (!requests.length)
    return (
      <EmptyState
        icon={ReceiptText}
        tone="green"
        title={t("re.emptyTitle")}
        body={t("re.emptyBody")}
        className="py-8"
      />
    );

  const shown = requests.filter(
    (r) =>
      inPeriod(period, r.submittedAt) &&
      (type === "all" || r.policyId === type) &&
      (status === "all" || r.status === status),
  );
  const groups = new Map<string, ReimbursementRow[]>();
  for (const r of shown) {
    const k = r.submittedAt.slice(0, 7);
    groups.set(k, [...(groups.get(k) ?? []), r]);
  }

  return (
    <>
      <HistoryFilters
        months={months}
        period={period}
        onPeriod={setPeriod}
        typeTitle={t("re.filterType")}
        types={types.map((p) => ({ value: p, label: t(`policy.${p}`), art: benefitArt(p) }))}
        type={type}
        onType={setType}
        statuses={(["Pending", "Approved", "Paid", "Rejected", "Cancelled"] as const).map((v) => ({
          value: v,
          label: v === "Paid" ? t("req.st.paid") : t(`status.${v.toLowerCase()}`),
        }))}
        status={status}
        onStatus={setStatus}
      />

      {!shown.length ? (
        <p className="px-1 py-8 text-center text-app-callout text-app-ink-2">
          {t("req.filter.none")}
        </p>
      ) : (
        [...groups].map(([month, rows]) => (
          <HistoryGroup key={month} title={f.month(month)}>
            {rows.map((r) => (
              <ListRow
                key={r.id}
                leading={<IllustratedTile name={benefitArt(r.policyId)} size={40} />}
                title={t(`policy.${r.policyId}`)}
                subtitle={`${f.money(r.amount)}, ${f.dayMonth(r.expenseDate)}`}
                meta={<RowStatus pill status={r.status} steps={r.steps} />}
                to={`/app/reimburse/${r.id}`}
                className={cn(r.status === "Cancelled" && "opacity-70")}
              />
            ))}
          </HistoryGroup>
        ))
      )}
    </>
  );
}
