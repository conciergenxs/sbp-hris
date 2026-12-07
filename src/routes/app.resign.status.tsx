import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { ClipboardCheck, DoorOpen, FileText, Undo2, XCircle } from "lucide-react";
import { useApi, useMutation } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import {
  requestError,
  resignationInfo,
  todayYmd,
  withdrawResignation,
} from "@/lib/api/app-requests";
import { parseYmd } from "@/mocks/dates";
import {
  DetailRow,
  EmptyState,
  Header,
  ListGroup,
  ListRow,
  PillButton,
  RequestStatusPill,
  Screen,
  ScreenBody,
  SectionTitle,
  Skeleton,
  SkeletonCard,
  TextAreaField,
  appToast,
} from "@/components/mobile";
import {
  ApprovalTimeline,
  ConfirmSheet,
  LoadError,
  Note,
  SummaryCard,
  type TimelineExtra,
} from "@/components/mobile/requests";

export const Route = createFileRoute("/app/resign/status")({ component: ResignStatus });

function ResignStatus() {
  const me = useMe();
  const { t, lang } = useT();
  const f = useFmt();
  const navigate = useNavigate();
  const q = useApi(() => resignationInfo(me.id), [me.id]);
  const [confirm, setConfirm] = useState(false);
  const [why, setWhy] = useState("");
  const withdraw = useMutation(withdrawResignation);
  const header = <Header title={t("screen.resign.status")} backTo="/app/akun" />;

  if (q.error && !q.data)
    return (
      <Screen header={header}>
        <ScreenBody>
          <LoadError onRetry={q.reload} />
        </ScreenBody>
      </Screen>
    );
  if (!q.data)
    return (
      <Screen header={header}>
        <ScreenBody>
          <SkeletonCard className="h-[220px]" />
          <Skeleton className="h-[220px] rounded-app-card" />
        </ScreenBody>
      </Screen>
    );

  const cur = q.data.current;
  const past = q.data.past;
  if (!cur)
    return (
      <Screen header={header}>
        <ScreenBody>
          <EmptyState
            icon={DoorOpen}
            tone="rose"
            title={t("rs.status.emptyTitle")}
            body={t("rs.status.emptyBody")}
          />
          {past.length > 0 && <Past past={past} />}
        </ScreenBody>
      </Screen>
    );

  const r = cur.resignation;
  const days = Math.round(
    (parseYmd(r.lastDay).getTime() - parseYmd(todayYmd()).getTime()) / 86_400_000,
  );
  const ob = r.offboarding;
  const extra: TimelineExtra[] =
    r.status === "rejected"
      ? []
      : [
          {
            key: "offboarding",
            icon: ClipboardCheck,
            title: t("rs.tl.offboarding"),
            subtitle: ob ? t("rs.tl.offboardingNow") : t("rs.tl.offboardingSub"),
            state: ob?.status === "Completed" ? "done" : ob ? "current" : "upcoming",
          },
        ];

  const doWithdraw = async () => {
    try {
      await withdraw.run(r.id, why);
      setConfirm(false);
      appToast.success(t("rs.status.withdrawn"));
      navigate({ to: "/app/akun", replace: true });
    } catch (e) {
      appToast.error(requestError(e, t, lang));
    }
  };

  return (
    <Screen
      header={header}
      footer={
        ob ? (
          <PillButton
            block
            icon={ClipboardCheck}
            onClick={() => navigate({ to: "/app/resign/offboarding" })}
          >
            {t("rs.status.offboarding")}
          </PillButton>
        ) : undefined
      }
    >
      <ScreenBody>
        <SummaryCard
          icon={DoorOpen}
          tone="rose"
          status={<RequestStatusPill status={r.status} />}
          eyebrow={t("rs.status.eyebrow")}
          title={t("rs.status.title")}
          value={f.dayMonth(r.lastDay)}
          unit={String(parseYmd(r.lastDay).getFullYear())}
          caption={`${f.weekday(r.lastDay)}, ${t("rs.status.caption", { n: days })}`}
        />
        {r.status === "rejected" && (
          <Note icon={XCircle} tone="danger">
            {t("rs.status.rejectedNote")}
          </Note>
        )}

        <ListGroup>
          {cur.reason && (
            <DetailRow label={t("rs.status.reason")} value={t(`rs.r.${cur.reason}`)} />
          )}
          {cur.note && (
            <DetailRow
              label={t("rs.status.note")}
              value={<span className="font-medium">{cur.note}</span>}
            />
          )}
          {cur.earlyReason && (
            <DetailRow
              label={t("rs.status.early")}
              value={<span className="font-medium">{cur.earlyReason}</span>}
            />
          )}
          {cur.letter && (
            <DetailRow
              label={t("rs.status.letter")}
              value={
                <span className="inline-flex items-center gap-1.5">
                  <FileText size={16} className="text-app-plum" />
                  {cur.letter}
                </span>
              }
            />
          )}
          <DetailRow label={t("req.code")} value={r.number} />
          <DetailRow
            label={t("req.sentAt")}
            value={`${f.date(r.submittedAt)}, ${f.time(r.submittedAt)}`}
          />
        </ListGroup>

        <section>
          <SectionTitle title={t("req.status")} />
          <ApprovalTimeline
            submittedAt={r.submittedAt}
            submitterId={r.employeeId}
            steps={r.steps}
            status={r.status}
            extra={extra}
          />
        </section>

        {r.status === "pending" && (
          <ListGroup>
            <ListRow
              icon={Undo2}
              destructive
              title={t("rs.status.withdraw")}
              onClick={() => setConfirm(true)}
              chevron={false}
            />
          </ListGroup>
        )}
        {past.length > 0 && <Past past={past} />}
      </ScreenBody>

      <ConfirmSheet
        open={confirm}
        onOpenChange={setConfirm}
        icon={Undo2}
        tone="plum"
        title={t("rs.status.withdrawTitle")}
        description={t("rs.status.withdrawBody")}
        confirmLabel={t("rs.status.withdraw")}
        loading={withdraw.pending}
        onConfirm={doWithdraw}
      >
        <TextAreaField
          label={t("rs.status.withdrawReason")}
          optional
          placeholder={t("rs.status.withdrawReasonPh")}
          value={why}
          onChange={(e) => setWhy(e.target.value)}
        />
      </ConfirmSheet>
    </Screen>
  );
}

function Past({ past }: { past: Awaited<ReturnType<typeof resignationInfo>>["past"] }) {
  const { t } = useT();
  const f = useFmt();
  return (
    <ListGroup title={t("rs.status.past")}>
      {past.map((p) => (
        <ListRow
          key={p.resignation.id}
          icon={DoorOpen}
          tone="rose"
          title={f.date(p.resignation.lastDay)}
          subtitle={t("rs.status.pastLine", {
            date: f.date(p.resignation.submittedAt),
            status: t(
              p.resignation.offboarding?.status === "Cancelled"
                ? "status.cancelled"
                : `status.${p.resignation.status}`,
            ).toLowerCase(),
          })}
        />
      ))}
    </ListGroup>
  );
}
