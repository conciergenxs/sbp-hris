import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { CalendarClock, SearchX, Timer, XCircle } from "lucide-react";
import { useApi, useMutation } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import {
  claimOfPlan,
  claimPlanOvertime,
  declinePlanOvertime,
  getAssignedOvertime,
  myApprovers,
  previewOvertime,
  requestError,
} from "@/lib/api/app-requests";
import { fromMin, toMin } from "@/lib/api/time";
import {
  AttachField,
  Avatar,
  DetailRow,
  EmptyState,
  Header,
  ListGroup,
  ListRow,
  NumberStepper,
  PillButton,
  Screen,
  ScreenBody,
  SkeletonCard,
  SuccessScreen,
  TextAreaField,
  appToast,
  type Attachment,
} from "@/components/mobile";
import { IllustratedTile } from "@/components/mobile/illustrated-icons";
import {
  ClaimPill,
  ConfirmSheet,
  HistoryPanel,
  LoadError,
  Note,
  PlumCard,
  ReviewCard,
  SummaryCard,
} from "@/components/mobile/requests";
import { FormSection } from "@/components/mobile/requests/form-section";

export const Route = createFileRoute("/app/lembur/ditugaskan/$planId")({ component: ClaimForm });

function ClaimForm() {
  const { planId } = Route.useParams();
  const me = useMe();
  const { t, lang } = useT();
  const f = useFmt();
  const navigate = useNavigate();
  const q = useApi(() => getAssignedOvertime(planId, me.id), [planId, me.id]);
  const [minutes, setMinutes] = useState<number | null>(null);
  const [brk, setBrk] = useState(0);
  const [note, setNote] = useState("");
  const [files, setFiles] = useState<Attachment[]>([]);
  const [decline, setDecline] = useState(false);
  const [declineNote, setDeclineNote] = useState("");
  const [done, setDone] = useState<{ id: string } | null>(null);
  const claim = useMutation(claimPlanOvertime);
  const dec = useMutation(declinePlanOvertime);

  useEffect(() => {
    if (q.data && minutes === null) setMinutes(q.data.plan.minutes);
  }, [q.data, minutes]);

  const header = (
    <Header title={t("screen.lembur.ditugaskan.planId")} backTo="/app/lembur/ditugaskan" />
  );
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
        </ScreenBody>
      </Screen>
    );

  const a = q.data;
  const mins = minutes ?? a.plan.minutes;
  const end = fromMin((toMin(a.plan.startTime) + mins + brk) % 1440);
  const pv = previewOvertime(me.id, a.plan.date, a.plan.startTime, end, brk);
  const approvers = myApprovers(me.id);
  const claimed = a.requestId ? claimOfPlan(a.plan.id, me.id) : null;

  const submit = async () => {
    try {
      const r = await claim.run({
        planId: a.plan.id,
        employeeId: me.id,
        minutes: mins,
        breakMinutes: brk,
        note,
        attachmentName: files[0]?.name ?? null,
      });
      setDone({ id: r.id });
    } catch (e) {
      appToast.error(requestError(e, t, lang));
    }
  };

  const doDecline = async () => {
    try {
      await dec.run(a.plan.id, me.id, declineNote);
      setDecline(false);
      appToast.success(t("ot.declined"));
      navigate({ to: "/app/lembur/ditugaskan", replace: true });
    } catch (e) {
      appToast.error(requestError(e, t, lang));
    }
  };

  if (done)
    return (
      <SuccessScreen
        title={t("ot.claimSuccessTitle")}
        message={t("ot.successBody", { name: approvers[0]?.fullName ?? "HR" })}
        primary={{
          label: t("common.done"),
          onClick: () => navigate({ to: "/app/lembur", replace: true }),
        }}
        secondary={{
          label: t("req.viewRequest"),
          onClick: () =>
            navigate({ to: "/app/lembur/$id", params: { id: done.id }, replace: true }),
        }}
      >
        <ReviewCard
          rows={[
            { label: t("ot.date"), value: f.weekdayDate(a.plan.date) },
            { label: t("ot.time"), value: `${a.plan.startTime}–${end}` },
            { label: t("ot.duration"), value: f.duration(mins) },
          ]}
        />
      </SuccessScreen>
    );

  const canClaim = a.state === "unclaimed";
  const canDecline = a.state === "unclaimed" || a.state === "upcoming";

  return (
    <Screen
      header={header}
      footer={
        canClaim ? (
          <>
            <PillButton block icon={Timer} loading={claim.pending} onClick={submit}>
              {t("ot.claimAction")}
            </PillButton>
            <PillButton block variant="secondary" onClick={() => setDecline(true)}>
              {t("ot.declineAction")}
            </PillButton>
          </>
        ) : a.state === "upcoming" ? (
          <PillButton block variant="secondary" onClick={() => setDecline(true)}>
            {t("ot.declineAction")}
          </PillButton>
        ) : undefined
      }
    >
      <ScreenBody>
        <SummaryCard
          plum
          art="assigned"
          status={<ClaimPill state={a.state} />}
          eyebrow={f.weekdayDate(a.plan.date)}
          title={a.plan.name}
          value={f.duration(a.plan.minutes)}
          caption={t("ot.planned", { time: `${a.plan.startTime}–${a.endTime}` })}
        >
          {a.manager && (
            <div className="mt-4 flex gap-3 border-t border-white/15 pt-4">
              <Avatar employee={a.manager} size={36} />
              <div className="min-w-0 flex-1 pt-px">
                <p className="text-app-subhead text-white/75">
                  {t("ot.assignedBy")}{" "}
                  <span className="font-semibold text-white">{a.manager.fullName}</span>
                </p>
                {a.plan.reason && (
                  <p className="mt-0.5 text-[14px] leading-5 text-white/65">“{a.plan.reason}”</p>
                )}
              </div>
            </div>
          )}
        </SummaryCard>
        <HistoryPanel noFooter={!canDecline}>
          {!a.manager && a.plan.reason && (
            <ListGroup>
              <DetailRow
                label={t("req.reason")}
                value={<span className="font-medium">{a.plan.reason}</span>}
              />
            </ListGroup>
          )}

          {a.state === "upcoming" && (
            <Note icon={CalendarClock} tone="info">
              {t("ot.upcomingNote", { date: f.weekdayDate(a.plan.date) })}
            </Note>
          )}
          {(a.state === "claimed" || a.state === "approved") && a.requestId && (
            <ListGroup>
              <ListRow
                leading={<IllustratedTile name="overtime" size={40} />}
                title={t("ot.viewClaim")}
                subtitle={
                  claimed
                    ? t("ot.claim.worked", {
                        dur: f.duration(claimed.minutes),
                        time: `${claimed.startTime}–${claimed.endTime}`,
                      })
                    : undefined
                }
                to={`/app/lembur/${a.requestId}`}
              />
            </ListGroup>
          )}
          {a.state === "declined" && (
            <Note icon={XCircle} tone="plum">
              {t("ot.declinedNote")}
            </Note>
          )}

          {canClaim && (
            <>
              {/* The hours actually worked, with the time range they make */}
              <FormSection
                label={t("ot.actual")}
                aside={pv ? t("ot.form.total", { dur: f.duration(pv.minutes) }) : undefined}
              >
                <NumberStepper
                  hint={t("ot.actualHint")}
                  value={mins}
                  onChange={setMinutes}
                  min={30}
                  max={240}
                  step={15}
                  unit={t("ot.minutes")}
                />
                <NumberStepper
                  label={
                    <>
                      {t("ot.break")}{" "}
                      <span className="font-medium text-app-ink-3">({t("common.optional")})</span>
                    </>
                  }
                  value={brk}
                  onChange={setBrk}
                  min={0}
                  max={120}
                  step={15}
                  unit={t("ot.minutes")}
                />
                <p className="px-1 text-app-footnote text-app-ink-2">
                  {t("ot.claim.range", { time: `${a.plan.startTime}–${end}` })}
                </p>
              </FormSection>
              <TextAreaField
                label={t("ot.workNote")}
                optional
                placeholder={t("ot.workNotePh")}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
              <AttachField label={t("req.attachment")} optional value={files} onChange={setFiles} />

              {/* What it would pay */}
              {pv && pv.minutes > 0 && (
                <FormSection label={t("req.summary")}>
                  <PlumCard>
                    <div className="flex items-center gap-3.5 px-5 pt-5 pb-3">
                      <IllustratedTile name="overtime" size={50} />
                      <div className="min-w-0 flex-1">
                        <p className="text-[14px] leading-[18px] font-semibold text-white/75">
                          {t("ot.estTitle")}
                        </p>
                        <p className="truncate text-[28px] leading-8 font-[750] tracking-[-0.04em] tabular-nums">
                          {f.money(pv.calc.total)}
                        </p>
                      </div>
                    </div>
                    <p className="px-5 pb-4 text-[13px] leading-[18px] text-white/65">
                      {t("ot.form.estFoot")}
                    </p>
                  </PlumCard>
                </FormSection>
              )}
            </>
          )}
        </HistoryPanel>
      </ScreenBody>

      <ConfirmSheet
        open={decline}
        onOpenChange={setDecline}
        icon={XCircle}
        title={t("ot.declineTitle", { name: a.plan.name })}
        description={t("ot.declineBody", { name: a.manager?.fullName ?? "" })}
        confirmLabel={t("ot.declineAction")}
        loading={dec.pending}
        onConfirm={doDecline}
      >
        <TextAreaField
          label={t("ot.declineReason")}
          optional
          placeholder={t("ot.declineReasonPh")}
          value={declineNote}
          onChange={(e) => setDeclineNote(e.target.value)}
        />
      </ConfirmSheet>
    </Screen>
  );
}
