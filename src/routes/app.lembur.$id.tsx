import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { ClipboardList, FileText, SearchX, Timer, TimerReset } from "lucide-react";
import { useApi, useMutation } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { cancelOvertime, getOvertimeItem, requestError } from "@/lib/api/app-requests";
import {
  DetailRow,
  EmptyState,
  Header,
  ListGroup,
  ListRow,
  RequestStatusPill,
  Screen,
  ScreenBody,
  SectionTitle,
  Skeleton,
  SkeletonCard,
  appToast,
} from "@/components/mobile";
import {
  ApprovalTimeline,
  ConfirmSheet,
  LoadError,
  SummaryCard,
  tierLabel,
} from "@/components/mobile/requests";

export const Route = createFileRoute("/app/lembur/$id")({ component: OvertimeDetail });

function OvertimeDetail() {
  const { id } = Route.useParams();
  const me = useMe();
  const { t, lang } = useT();
  const f = useFmt();
  const q = useApi(() => getOvertimeItem(id), [id]);
  const [confirm, setConfirm] = useState(false);
  const cancel = useMutation(cancelOvertime);
  const header = <Header title={t("screen.lembur.id")} backTo="/app/lembur" />;

  if (q.error && !q.data)
    return (
      <Screen header={header}>
        <ScreenBody>
          {/not found/i.test(q.error.message) ? (
            <EmptyState
              icon={SearchX}
              tone="violet"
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
          <SkeletonCard className="h-[220px]" />
          <Skeleton className="h-[180px] rounded-app-card" />
        </ScreenBody>
      </Screen>
    );

  const { request: r, calc, plan } = q.data;
  const doCancel = async () => {
    try {
      await cancel.run(r.id);
      setConfirm(false);
      appToast.success(t("ot.cancelled"));
      q.reload();
    } catch (e) {
      appToast.error(requestError(e, t, lang));
    }
  };

  return (
    <Screen header={header}>
      <ScreenBody>
        <SummaryCard
          icon={Timer}
          tone="violet"
          status={<RequestStatusPill status={r.status} />}
          eyebrow={t(`ot.day.${r.dayType}`)}
          title={f.weekdayDate(r.date)}
          value={f.duration(r.minutes)}
          caption={`${r.startTime}–${r.endTime}${r.breakMinutes ? `, ${t("ot.breakOf", { n: r.breakMinutes })}` : ""}`}
        />

        <section>
          <SectionTitle title={t("ot.payTitle")} />
          <div className="overflow-hidden rounded-app-card bg-app-surface shadow-app-card">
            <div className="flex flex-col gap-2.5 px-4 pt-4 pb-3.5">
              {calc.tiers.map((tier) => (
                <div
                  key={tier.label}
                  className="flex items-center justify-between gap-3 text-[15px]"
                >
                  <span className="text-app-ink-2">
                    {tierLabel(tier.label, t)}{" "}
                    <span className="text-app-ink-3 tabular-nums">
                      {f.num(tier.hours, 2)} × {f.num(tier.multiplier, 1)}
                    </span>
                  </span>
                  <span className="font-semibold text-app-ink tabular-nums">
                    {f.money(tier.amount)}
                  </span>
                </div>
              ))}
            </div>
            <div className="flex items-center justify-between border-t border-app-line bg-app-sunken/50 px-4 py-3.5">
              <span className="text-[15px] font-semibold text-app-ink">{t("ot.estimatePay")}</span>
              <span className="text-[20px] font-[750] tracking-[-0.02em] text-app-ink tabular-nums">
                {f.money(calc.total)}
              </span>
            </div>
          </div>
          <p className="mt-2 px-4 text-app-footnote text-app-ink-2">
            {t("ot.payNote", { rate: f.money(calc.hourlyRate) })}
          </p>
        </section>

        <ListGroup>
          <DetailRow
            label={t("req.reason")}
            value={<span className="font-medium">{r.reason}</span>}
          />
          {r.attachmentName && (
            <DetailRow
              label={t("req.attachment")}
              value={
                <span className="inline-flex items-center gap-1.5">
                  <FileText size={16} className="text-app-plum" />
                  {r.attachmentName}
                </span>
              }
            />
          )}
          <DetailRow
            label={t("ot.sent")}
            value={`${f.date(r.submittedAt)}, ${f.time(r.submittedAt)}`}
          />
        </ListGroup>
        {plan && (
          <ListGroup>
            <ListRow
              icon={ClipboardList}
              tone="violet"
              title={plan.name}
              subtitle={t("ot.fromPlan")}
              to={`/app/lembur/ditugaskan/${plan.id}`}
            />
          </ListGroup>
        )}

        <section>
          <SectionTitle title={t("req.status")} />
          <ApprovalTimeline
            submittedAt={r.submittedAt}
            submitterId={r.filedBy ?? r.employeeId}
            steps={r.steps}
            status={r.status}
          />
          {r.status === "approved" && (
            <p className="mt-2 px-4 text-app-footnote text-app-ink-2">{t("ot.paidVia")}</p>
          )}
        </section>

        {r.status === "pending" && r.employeeId === me.id && (
          <ListGroup>
            <ListRow
              icon={TimerReset}
              destructive
              title={t("req.cancelRequest")}
              onClick={() => setConfirm(true)}
              chevron={false}
            />
          </ListGroup>
        )}
      </ScreenBody>
      <ConfirmSheet
        open={confirm}
        onOpenChange={setConfirm}
        icon={TimerReset}
        title={t("ot.confirmTitle", { date: f.dayMonth(r.date) })}
        description={t("ot.confirmBody")}
        confirmLabel={t("req.cancelRequest")}
        loading={cancel.pending}
        onConfirm={doCancel}
      />
    </Screen>
  );
}
