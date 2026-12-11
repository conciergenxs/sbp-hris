import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { FileText, SearchX, TimerReset } from "lucide-react";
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
  HistoryPanel,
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

  const { request: r, calc } = q.data;
  // Pay only means something while the request can still be paid.
  const paid = r.status === "pending" || r.status === "approved";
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
          plum
          art="overtime"
          status={<RequestStatusPill status={r.status} />}
          title={f.weekdayDate(r.date)}
          value={f.duration(r.minutes)}
          caption={[
            `${r.startTime}–${r.endTime}`,
            t(`ot.day.${r.dayType}`).toLowerCase(),
            r.breakMinutes ? t("ot.breakOf", { n: r.breakMinutes }) : "",
          ]
            .filter(Boolean)
            .join(", ")}
        >
          {paid && (
            <div className="-mx-2 mt-4 flex items-center justify-between gap-3 rounded-[18px] bg-white/12 px-4 py-3">
              <span className="text-[14px] font-semibold text-white/80">
                {r.status === "approved" ? t("ot.pay") : t("ot.estimatePay")}
              </span>
              <span className="text-[18px] font-[750] tracking-[-0.02em] text-white tabular-nums">
                {f.money(calc.total)}
              </span>
            </div>
          )}
          {paid && (
            <p className="mt-2.5 px-2 text-[13px] leading-[18px] text-white/65">
              {r.status === "approved" ? t("ot.paidVia") : t("ot.estNote")}
            </p>
          )}
        </SummaryCard>
        <HistoryPanel noFooter>
          <section>
            <SectionTitle title={t("ot.requestInfo")} />
            <div className="flex flex-col gap-3">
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
            </div>
          </section>

          <section>
            <SectionTitle title={t("req.status")} />
            <ApprovalTimeline
              submittedAt={r.submittedAt}
              submitterId={r.filedBy ?? r.employeeId}
              steps={r.steps}
              status={r.status}
            />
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
        </HistoryPanel>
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
