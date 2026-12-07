import { createFileRoute } from "@tanstack/react-router";
import { ChevronRight, Info, Landmark } from "lucide-react";
import { useApi, invalidate } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { myLoans, type LoanRow } from "@/lib/api/app-requests";
import {
  AppLink,
  Card,
  EmptyState,
  Header,
  HeroCard,
  IconTile,
  ListGroup,
  ListRow,
  Screen,
  ScreenBody,
  Skeleton,
  SkeletonList,
} from "@/components/mobile";
import { LOAN_ICON, LoadError, Meter, Note } from "@/components/mobile/requests";

export const Route = createFileRoute("/app/pinjaman/")({ component: Loans });

function Loans() {
  const me = useMe();
  const { t } = useT();
  const q = useApi(() => myLoans(me.id), [me.id]);
  const active = q.data?.filter((l) => l.status === "Active") ?? [];
  const pending = q.data?.filter((l) => l.status === "Pending") ?? [];
  const past = q.data?.filter((l) => !["Active", "Pending"].includes(l.status)) ?? [];
  const [first, ...more] = active;
  return (
    <Screen
      header={<Header large title={t("screen.pinjaman")} backTo="/app" />}
      onRefresh={async () => {
        invalidate();
        await q.reload();
      }}
    >
      <ScreenBody>
        {q.error && !q.data ? (
          <LoadError onRetry={q.reload} />
        ) : !q.data ? (
          <>
            <Skeleton className="h-[260px] rounded-app-hero" />
            <SkeletonList rows={2} />
          </>
        ) : !q.data.length ? (
          <>
            <EmptyState
              icon={Landmark}
              tone="slate"
              title={t("ln.emptyTitle")}
              body={t("ln.emptyBody")}
            />
          </>
        ) : (
          <>
            {first && <ActiveHero l={first} />}
            {more.map((l) => (
              <ActiveCard key={l.id} l={l} />
            ))}
            {pending.length > 0 && <Rows title={t("ln.pending")} rows={pending} />}
            {past.length > 0 && <Rows title={t("ln.history")} rows={past} />}
            <Note icon={Info} tone="plum">
              {t("ln.viewOnly")}
            </Note>
          </>
        )}
      </ScreenBody>
    </Screen>
  );
}

function ActiveHero({ l }: { l: LoanRow }) {
  const { t } = useT();
  const f = useFmt();
  return (
    <AppLink to={`/app/pinjaman/${l.id}`} className="app-press block rounded-app-hero outline-none">
      <HeroCard>
        <div className="flex items-center justify-between">
          <p className="text-[15px] font-semibold text-white/75">{t(`policy.${l.policyId}`)}</p>
          <span className="inline-flex items-center gap-0.5 text-[14px] font-semibold text-white/80">
            {t("ln.schedule")}
            <ChevronRight size={16} strokeWidth={2.4} />
          </span>
        </div>
        <p className="mt-3 text-[13px] font-medium text-white/65">{t("ln.remaining")}</p>
        <p className="text-[38px] leading-[46px] font-[750] tracking-[-0.04em] text-white tabular-nums">
          {f.money(l.remaining)}
        </p>
        <Meter onDark className="mt-4" used={l.paidPrincipal} total={l.principal} />
        <p className="mt-2 text-app-footnote text-white/70">
          {t("ln.progress", { paid: l.paidCount, total: l.tenor, principal: f.money(l.principal) })}
        </p>
        {l.nextInstallment && (
          <div className="mt-4 flex items-center justify-between rounded-[18px] bg-white/10 px-4 py-3">
            <div>
              <p className="text-[13px] font-medium text-white/65">{t("ln.next")}</p>
              <p className="text-[15px] font-semibold text-white">
                {f.month(l.nextInstallment.month)}
              </p>
            </div>
            <p className="text-[18px] font-bold text-white tabular-nums">
              {f.money(l.nextInstallment.total)}
            </p>
          </div>
        )}
      </HeroCard>
    </AppLink>
  );
}

function ActiveCard({ l }: { l: LoanRow }) {
  const { t } = useT();
  const f = useFmt();
  return (
    <Card to={`/app/pinjaman/${l.id}`}>
      <div className="flex items-center gap-3">
        <IconTile icon={LOAN_ICON[l.policyId] ?? Landmark} tone="slate" />
        <p className="min-w-0 flex-1 truncate text-app-headline text-app-ink">
          {t(`policy.${l.policyId}`)}
        </p>
        <ChevronRight size={18} className="text-app-ink-3" />
      </div>
      <p className="mt-4 text-app-footnote text-app-ink-2">{t("ln.remaining")}</p>
      <p className="text-[26px] leading-8 font-[750] tracking-[-0.03em] text-app-ink tabular-nums">
        {f.money(l.remaining)}
      </p>
      <Meter className="mt-3" used={l.paidPrincipal} total={l.principal} tone="slate" />
      <p className="mt-2 text-app-footnote text-app-ink-2">
        {t("ln.progress", { paid: l.paidCount, total: l.tenor, principal: f.money(l.principal) })}
      </p>
    </Card>
  );
}

function Rows({ title, rows }: { title: string; rows: LoanRow[] }) {
  const { t } = useT();
  const f = useFmt();
  return (
    <ListGroup title={<span className="text-[15px]">{title}</span>}>
      {rows.map((l) => (
        <ListRow
          key={l.id}
          icon={LOAN_ICON[l.policyId] ?? Landmark}
          tone="slate"
          title={t(`policy.${l.policyId}`)}
          subtitle={`${f.money(l.principal)}, ${t("ln.months", { n: l.tenor })}`}
          meta={
            <span
              className={
                l.status === "Rejected"
                  ? "text-app-danger"
                  : l.status === "Pending"
                    ? "text-app-warning"
                    : "text-app-ink-2"
              }
            >
              {l.status === "Paid off" && l.endMonth
                ? t("ln.paidOffIn", { month: f.month(l.endMonth) })
                : t(
                    {
                      Pending: "status.pending",
                      Rejected: "status.rejected",
                      Terminated: "req.st.terminated",
                      "Paid off": "req.st.paidOff",
                      Active: "req.st.active",
                    }[l.status],
                  )}
            </span>
          }
          to={`/app/pinjaman/${l.id}`}
        />
      ))}
    </ListGroup>
  );
}
