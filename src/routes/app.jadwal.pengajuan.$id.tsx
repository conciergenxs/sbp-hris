import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowRight, CalendarCheck, SearchX, XCircle } from "lucide-react";
import { useApi, useMutation } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { shiftByCode } from "@/mocks/time/shifts";
import { cancelShiftChange, getShiftChange } from "@/lib/api/app-attendance";
import type { ShiftChangeRequest } from "@/lib/api/time";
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
  HistoryPanel,
  LoadError,
  SummaryCard,
  type TimelineExtra,
} from "@/components/mobile/requests";
import { shiftName } from "@/components/mobile/attendance/status";

/**
 * S4 Tukar shift detail, like the other request details: the day and the
 * shift it changes from and to on the plum card, then where it stands, the
 * request itself, and cancel while it waits.
 */
export const Route = createFileRoute("/app/jadwal/pengajuan/$id")({
  component: ShiftRequestDetail,
});

function ShiftRequestDetail() {
  const { id } = Route.useParams();
  const me = useMe();
  const { t } = useT();
  const f = useFmt();
  const q = useApi(() => getShiftChange(id), [id]);
  const [confirm, setConfirm] = useState(false);
  const cancel = useMutation(cancelShiftChange);
  const header = <Header title={t("screen.jadwal.pengajuan.id")} backTo="/app/jadwal/pengajuan" />;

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

  const r = q.data;
  const doCancel = async () => {
    try {
      await cancel.run(r.id, me.id);
      setConfirm(false);
      appToast.success(t("swap.cancelled"));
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
          art="shift"
          status={<RequestStatusPill status={r.status} />}
          eyebrow={t("swap.detailTitle")}
          title={f.weekdayDate(r.date)}
        >
          <FromTo r={r} />
        </SummaryCard>

        <HistoryPanel noFooter>
          <Progress r={r} />

          <section>
            <SectionTitle title={t("cor.details")} />
            <ListGroup>
              <DetailRow
                label={t("swap.reason")}
                value={<span className="font-medium">{r.reason}</span>}
              />
              <DetailRow
                label={t("cor.submitted")}
                value={`${f.date(r.submittedAt)}, ${f.time(r.submittedAt)}`}
              />
            </ListGroup>
          </section>

          {r.status === "pending" && r.employeeId === me.id && (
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
        title={t("swap.cancelTitle", { date: f.dayMonth(r.date) })}
        description={t("cor.cancelLine")}
        confirmLabel={t("cor.cancelYes")}
        loading={cancel.pending}
        onConfirm={doCancel}
      />
    </Screen>
  );
}

/** From and to on the frosted strip: each shift's name and hours. */
function FromTo({ r }: { r: ShiftChangeRequest }) {
  const { t } = useT();
  const cell = (label: string, code: string, strong?: boolean) => {
    const s = shiftByCode(code);
    return (
      <div className="min-w-0 flex-1 px-4 py-3">
        <p className="truncate text-[12.5px] font-semibold text-white/65">{label}</p>
        <p
          className={
            strong
              ? "mt-0.5 truncate text-[18px] leading-6 font-[750] tracking-[-0.02em] text-white"
              : "mt-0.5 truncate text-[18px] leading-6 font-semibold text-white/75"
          }
        >
          {shiftName(t, code, s?.name)}
        </p>
        <p className="truncate text-[13px] leading-[18px] text-white/60 tabular-nums">
          {s?.kind === "work" ? `${s.start}–${s.end}` : t("swap.offHint")}
        </p>
      </div>
    );
  };
  return (
    <div className="-mx-2 mt-4 flex items-center rounded-[18px] bg-white/12">
      {cell(t("swap.from"), r.fromShift)}
      <ArrowRight size={18} className="shrink-0 text-white/60" />
      {cell(t("swap.to"), r.toShift, true)}
    </div>
  );
}

/** Approvals, then the schedule being updated. */
function Progress({ r }: { r: ShiftChangeRequest }) {
  const { t } = useT();
  const stopped = r.status === "rejected" || r.status === "cancelled";
  const extra: TimelineExtra[] = stopped
    ? []
    : [
        {
          key: "apply",
          icon: CalendarCheck,
          title: t("swap.tl.apply"),
          subtitle: r.status === "pending" ? t("swap.tl.applySub") : undefined,
          state: r.status === "approved" ? "done" : "upcoming",
        },
      ];
  return (
    <section>
      <SectionTitle title={t("cor.status")} />
      <ApprovalTimeline
        submittedAt={r.submittedAt}
        submitterId={r.filedBy ?? r.employeeId}
        steps={r.steps}
        status={r.status}
        extra={extra}
      />
    </section>
  );
}
