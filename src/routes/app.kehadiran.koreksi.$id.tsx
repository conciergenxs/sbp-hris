import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { CalendarCheck, FileText, SearchX, XCircle } from "lucide-react";
import { useApi, useMutation } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { cancelCorrection, getCorrection } from "@/lib/api/app-attendance";
import type { CorrectionRequest } from "@/lib/api/time";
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
import { IllustratedTile } from "@/components/mobile/illustrated-icons";
import {
  ApprovalTimeline,
  ConfirmSheet,
  HistoryPanel,
  LoadError,
  SummaryCard,
  type TimelineExtra,
} from "@/components/mobile/requests";
import { correctionArt } from "@/components/mobile/attendance/correction-meta";

/**
 * T10 Koreksi detail, like the other request details: the day and the times
 * asked for (against what was recorded) on the plum card, then where it
 * stands, the request itself, and cancel while it waits.
 */
export const Route = createFileRoute("/app/kehadiran/koreksi/$id")({
  component: CorrectionDetail,
});

function CorrectionDetail() {
  const { id } = Route.useParams();
  const me = useMe();
  const { t } = useT();
  const f = useFmt();
  const q = useApi(() => getCorrection(id), [id]);
  const [confirm, setConfirm] = useState(false);
  const cancel = useMutation(cancelCorrection);
  // Corrections live under their day in the attendance log.
  const header = (
    <Header
      title={t("screen.kehadiran.koreksi.id")}
      backTo={q.data ? `/app/kehadiran/riwayat/${q.data.date}` : "/app/kehadiran/riwayat"}
    />
  );

  if (q.error && !q.data)
    return (
      <Screen header={header}>
        <ScreenBody>
          {/not found/i.test(q.error.message) ? (
            <EmptyState icon={SearchX} tone="slate" title={t("cor.notFound")} />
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
          <SkeletonCard className="h-[250px]" />
          <Skeleton className="h-[300px] rounded-app-card" />
        </ScreenBody>
      </Screen>
    );

  const c = q.data;
  const doCancel = async () => {
    try {
      await cancel.run(c.id, me.id);
      setConfirm(false);
      appToast.success(t("cor.cancelled"));
      q.reload();
    } catch {
      appToast.error(t("common.loadFailed"));
    }
  };

  return (
    <Screen header={header}>
      <ScreenBody>
        <SummaryCard
          plum
          art={correctionArt(c.category)}
          status={<RequestStatusPill status={c.status} />}
          eyebrow={t(`cor.cat.${c.category}`)}
          title={f.weekdayDate(c.date)}
        >
          <Times c={c} />
        </SummaryCard>

        <HistoryPanel noFooter>
          <Progress c={c} />

          <section>
            <SectionTitle title={t("cor.details")} />
            <div className="flex flex-col gap-3">
              <ListGroup>
                <DetailRow
                  label={t("cor.reason")}
                  value={<span className="font-medium">{c.reason}</span>}
                />
                {c.attachmentName && (
                  <DetailRow
                    label={t("cor.attach")}
                    value={
                      <span className="inline-flex items-center gap-1.5">
                        <FileText size={16} className="shrink-0 text-app-plum" />
                        {c.attachmentName}
                      </span>
                    }
                  />
                )}
                <DetailRow
                  label={t("cor.submitted")}
                  value={`${f.date(c.submittedAt)}, ${f.time(c.submittedAt)}`}
                />
              </ListGroup>
              <ListGroup>
                <ListRow
                  leading={<IllustratedTile name="history" size={40} />}
                  title={t("day.seeDay")}
                  subtitle={f.weekdayDate(c.date)}
                  to={`/app/kehadiran/riwayat/${c.date}`}
                />
              </ListGroup>
            </div>
          </section>

          {c.status === "pending" && c.employeeId === me.id && (
            <ListGroup>
              <ListRow
                icon={XCircle}
                destructive
                title={t("cor.cancel")}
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
        icon={XCircle}
        title={t("cor.cancelTitle", { date: f.dayMonth(c.date) })}
        description={t("cor.cancelLine")}
        confirmLabel={t("cor.cancelYes")}
        loading={cancel.pending}
        onConfirm={doCancel}
      />
    </Screen>
  );
}

/**
 * The asked-for times on the frosted strip, with what was recorded under
 * each one when it differs.
 */
function Times({ c }: { c: CorrectionRequest }) {
  const { t } = useT();
  const cell = (label: string, asked: string | null, was: string | null) => (
    <div className="min-w-0 flex-1 px-4 py-3">
      <p className="truncate text-[12.5px] font-semibold text-white/65">{label}</p>
      <p className="mt-0.5 text-[22px] leading-7 font-[750] tracking-[-0.03em] text-white tabular-nums">
        {asked ?? "--:--"}
      </p>
      <p className="truncate text-[13px] leading-[18px] text-white/60">
        {asked === was ? t("cor.unchanged") : was ? t("cor.was", { time: was }) : t("cor.wasNone")}
      </p>
    </div>
  );
  return (
    <div className="-mx-2 mt-4 flex rounded-[18px] bg-white/12">
      {cell(t("cor.in"), c.clockIn, c.originalIn)}
      <span aria-hidden className="my-3.5 w-px shrink-0 bg-white/18" />
      {cell(t("cor.out"), c.clockOut, c.originalOut)}
    </div>
  );
}

/** Approvals, then the day's record being updated. */
function Progress({ c }: { c: CorrectionRequest }) {
  const { t } = useT();
  const stopped = c.status === "rejected" || c.status === "cancelled";
  const extra: TimelineExtra[] = stopped
    ? []
    : [
        {
          key: "apply",
          icon: CalendarCheck,
          title: t("cor.tl.apply"),
          subtitle: c.status === "pending" ? t("cor.tl.applySub") : undefined,
          state: c.status === "approved" ? "done" : "upcoming",
        },
      ];
  return (
    <section>
      <SectionTitle title={t("cor.status")} />
      <ApprovalTimeline
        submittedAt={c.submittedAt}
        submitterId={c.filedBy ?? c.employeeId}
        steps={c.steps}
        status={c.status}
        extra={extra}
      />
    </section>
  );
}
