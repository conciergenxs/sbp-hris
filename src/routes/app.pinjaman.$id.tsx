import { createFileRoute } from "@tanstack/react-router";
import { Check, FileText, Landmark, SearchX } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useApi } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { getLoan } from "@/lib/api/app-requests";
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
import {
  FinanceStatusPill,
  LOAN_ICON,
  LoadError,
  Meter,
  SummaryCard,
} from "@/components/mobile/requests";

export const Route = createFileRoute("/app/pinjaman/$id")({ component: LoanDetail });

function LoanDetail() {
  const openDoc = useDocViewer();
  const { id } = Route.useParams();
  const { t } = useT();
  const f = useFmt();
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
          <SkeletonCard className="h-[240px]" />
          <Skeleton className="h-[320px] rounded-app-card" />
        </ScreenBody>
      </Screen>
    );

  const l = q.data;
  const active = l.status === "Active";
  const nextNo = l.nextInstallment?.no;

  return (
    <Screen header={header}>
      <ScreenBody>
        <SummaryCard
          icon={LOAN_ICON[l.policyId] ?? Landmark}
          tone="slate"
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
              <Meter className="mt-4" used={l.paidPrincipal} total={l.principal} tone="slate" />
              <p className="mt-2 text-app-footnote text-app-ink-2">
                {t("ln.progressShort", { paid: l.paidCount, total: l.tenor })}
              </p>
            </>
          )}
          <div className="mt-5 grid grid-cols-3 gap-2 border-t border-app-line pt-4">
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
              <div key={k}>
                <p className="text-app-footnote text-app-ink-2">{k}</p>
                <p className="mt-0.5 text-[15px] font-bold text-app-ink tabular-nums">{v}</p>
              </div>
            ))}
          </div>
        </SummaryCard>

        {l.schedule.length > 0 && (
          <section>
            <SectionTitle title={t("ln.schedule")} count={l.schedule.length} />
            <ol className="overflow-hidden rounded-app-card bg-app-surface shadow-app-card [&>li+li]:border-t [&>li+li]:border-app-line">
              {l.schedule.map((s) => {
                const paid = s.status === "Deducted" || s.status === "Settled early";
                const now = s.status === "In current run" || s.no === nextNo;
                const off = s.status === "Cancelled";
                return (
                  <li
                    key={s.no}
                    className={cn(
                      "flex min-h-[60px] items-center gap-3.5 px-4 py-2.5",
                      now && "bg-app-plum-tint/50",
                    )}
                  >
                    <span
                      className={cn(
                        "flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[13px] font-bold tabular-nums",
                        paid
                          ? "bg-app-success text-white"
                          : now
                            ? "bg-app-plum text-white"
                            : "bg-app-sunken text-app-ink-2",
                      )}
                    >
                      {paid ? <Check size={15} strokeWidth={3} /> : s.no}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p
                        className={cn(
                          "text-[15px] font-semibold",
                          off ? "text-app-ink-3 line-through" : "text-app-ink",
                        )}
                      >
                        {f.month(s.month)}
                      </p>
                      <p className="text-app-footnote text-app-ink-2">
                        {s.status === "Deducted"
                          ? t("ln.st.deducted")
                          : s.status === "Settled early"
                            ? t("ln.st.early")
                            : s.status === "Cancelled"
                              ? t("ln.st.cancelled")
                              : now
                                ? t("ln.st.thisRun")
                                : t("ln.st.scheduled")}
                        {s.interest > 0 && `, ${t("ln.inclInterest", { n: f.money(s.interest) })}`}
                      </p>
                    </div>
                    <span
                      className={cn(
                        "text-[15px] font-bold tabular-nums",
                        paid ? "text-app-ink-3" : "text-app-ink",
                      )}
                    >
                      {f.money(s.total)}
                    </span>
                  </li>
                );
              })}
            </ol>
          </section>
        )}

        <ListGroup>
          <DetailRow label={t("req.code")} value={l.code} />
          {l.startMonth && <DetailRow label={t("ln.start")} value={f.month(l.startMonth)} />}
          {l.endMonth && <DetailRow label={t("ln.end")} value={f.month(l.endMonth)} />}
          {l.totalInterest > 0 && (
            <DetailRow label={t("ln.totalInterest")} value={f.money(l.totalInterest)} />
          )}
        </ListGroup>
        {l.status !== "Pending" && l.status !== "Rejected" && (
          <ListGroup>
            <ListRow
              icon={FileText}
              tone="slate"
              title={t("ln.agreement")}
              subtitle={t("ln.agreementSub")}
              onClick={() => openDoc({ path: l.agreementPath, title: t("ln.agreement") })}
            />
          </ListGroup>
        )}
        <p className="-mt-3 px-4 text-app-footnote text-app-ink-2">{t("ln.viewOnly")}</p>
      </ScreenBody>
    </Screen>
  );
}
