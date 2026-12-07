import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { HandCoins, ReceiptText } from "lucide-react";
import { useApi, invalidate } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { myCashAdvances, todayYmd, type CashAdvanceRow } from "@/lib/api/app-requests";
import { parseYmd } from "@/mocks/dates";
import {
  EmptyState,
  Header,
  HeroCard,
  ListGroup,
  ListRow,
  PillButton,
  Screen,
  ScreenBody,
  Skeleton,
  SkeletonList,
} from "@/components/mobile";
import { CA_CATEGORY_ICON, LoadError, RowStatus } from "@/components/mobile/requests";

export const Route = createFileRoute("/app/kasbon/")({ component: CashAdvances });

function daysUntil(date: string) {
  return Math.round((parseYmd(date).getTime() - parseYmd(todayYmd()).getTime()) / 86_400_000);
}

function CashAdvances() {
  const me = useMe();
  const { t } = useT();
  const navigate = useNavigate();
  const q = useApi(() => myCashAdvances(me.id), [me.id]);
  const open = q.data?.filter((c) => ["Pending", "Approved", "Disbursed"].includes(c.status)) ?? [];
  const closed =
    q.data?.filter((c) => !["Pending", "Approved", "Disbursed"].includes(c.status)) ?? [];
  const toSettle = q.data
    ?.filter((c) => c.status === "Disbursed")
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];

  return (
    <Screen
      header={<Header large title={t("screen.kasbon")} backTo="/app" />}
      onRefresh={async () => {
        invalidate();
        await q.reload();
      }}
      footer={
        <PillButton block icon={HandCoins} onClick={() => navigate({ to: "/app/kasbon/baru" })}>
          {t("ca.request")}
        </PillButton>
      }
    >
      <ScreenBody>
        {q.error && !q.data ? (
          <LoadError onRetry={q.reload} />
        ) : !q.data ? (
          <>
            <Skeleton className="h-[200px] rounded-app-hero" />
            <SkeletonList rows={3} />
          </>
        ) : !q.data.length ? (
          <EmptyState
            icon={HandCoins}
            tone="amber"
            title={t("ca.emptyTitle")}
            body={t("ca.emptyBody")}
          />
        ) : (
          <>
            {toSettle && <SettleHero c={toSettle} />}
            {open.length > 0 && <Group title={t("ca.open")} rows={open} />}
            {closed.length > 0 && <Group title={t("ca.closed")} rows={closed} />}
          </>
        )}
      </ScreenBody>
    </Screen>
  );
}

function SettleHero({ c }: { c: CashAdvanceRow }) {
  const { t } = useT();
  const f = useFmt();
  const navigate = useNavigate();
  const n = daysUntil(c.dueDate);
  return (
    <HeroCard>
      <p className="text-[15px] font-semibold text-white/75">{t("ca.heroTitle")}</p>
      <p className="mt-2 text-[34px] leading-[40px] font-[750] tracking-[-0.04em] text-white tabular-nums">
        {f.money(c.amount)}
      </p>
      <p className="mt-1 line-clamp-1 text-app-callout text-white/80">{c.purpose}</p>
      <div className="mt-4 flex items-center gap-2 border-t border-white/12 pt-4">
        <span
          className={
            n < 0
              ? "rounded-full bg-[#ff8a80]/20 px-3 py-1 text-[13px] font-bold text-[#ffb4ab]"
              : n <= 2
                ? "rounded-full bg-app-amber/20 px-3 py-1 text-[13px] font-bold text-app-amber"
                : "rounded-full bg-white/12 px-3 py-1 text-[13px] font-bold text-white"
          }
        >
          {n < 0 ? t("ca.overdueBy", { n: -n }) : n === 0 ? t("ca.dueToday") : t("ca.dueIn", { n })}
        </span>
        <span className="text-app-footnote text-white/65">
          {t("ca.dueOn", { date: f.dayMonth(c.dueDate) })}
        </span>
      </div>
      <PillButton
        block
        size="md"
        variant="light"
        icon={ReceiptText}
        className="mt-4"
        onClick={() => navigate({ to: "/app/kasbon/$id/pertanggungjawaban", params: { id: c.id } })}
      >
        {t("ca.settle")}
      </PillButton>
    </HeroCard>
  );
}

function Group({ title, rows }: { title: string; rows: CashAdvanceRow[] }) {
  const { t } = useT();
  const f = useFmt();
  return (
    <ListGroup title={<span className="text-[15px]">{title}</span>}>
      {rows.map((c) => (
        <ListRow
          key={c.id}
          icon={CA_CATEGORY_ICON[c.category] ?? HandCoins}
          tone="amber"
          title={c.purpose}
          subtitle={`${f.money(c.amount)}, ${f.dayMonth(c.useDate)}`}
          meta={
            c.status === "Disbursed" ? (
              <span className={c.overdue ? "text-app-danger" : "text-app-info"}>
                {c.overdue
                  ? t("ca.rowOverdue", { date: f.dayMonth(c.dueDate) })
                  : t("ca.rowDue", { date: f.dayMonth(c.dueDate) })}
              </span>
            ) : (
              <RowStatus
                status={c.status}
                steps={c.steps}
                label={
                  c.status === "Approved"
                    ? t("ca.rowApproved")
                    : c.status === "Settled"
                      ? t("req.st.settled")
                      : undefined
                }
              />
            )
          }
          to={`/app/kasbon/${c.id}`}
        />
      ))}
    </ListGroup>
  );
}
