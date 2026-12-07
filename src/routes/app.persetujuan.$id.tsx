import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Check, ClipboardCheck, Eye, X } from "lucide-react";
import { useApi, useMutation } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { CATEGORY_META } from "@/lib/app/requests";
import { positionOf, siteOf } from "@/lib/api/app";
import {
  approvalDetail,
  approvalQueue,
  approveRequest,
  rejectRequest,
  type ApprovalDetail,
} from "@/lib/api/app-inbox";
import { employeeById } from "@/mocks/data/employees";
import {
  Avatar,
  Card,
  EmptyState,
  Header,
  PillButton,
  Screen,
  ScreenBody,
  Skeleton,
  SkeletonCard,
  SuccessScreen,
  appToast,
  haptic,
} from "@/components/mobile";
import { ApprovalTimeline } from "@/components/mobile/inbox/timeline";
import {
  RequestContextBlocks,
  RequestDetailRows,
  WarningLine,
  headlineOf,
  reasonOf,
  warningOf,
} from "@/components/mobile/inbox/context";
import { ago } from "@/components/mobile/inbox/describe";
import { RejectSheet } from "@/components/mobile/inbox/reject-sheet";

export const Route = createFileRoute("/app/persetujuan/$id")({
  component: ApprovalScreen,
});

function ApprovalScreen() {
  const { id } = Route.useParams();
  const itemId = decodeURIComponent(id);
  const me = useMe();
  const { t } = useT();
  const navigate = useNavigate();
  // Keep the loaded request on screen after deciding (the queue refetches).
  const { data, error, reload } = useApi(() => approvalDetail(me.id, itemId), [me.id, itemId]);
  const [rejecting, setRejecting] = useState(false);
  const [done, setDone] = useState<{
    next: string | null;
    left: number;
    nextApprover: string | null;
  } | null>(null);
  const [frozen, setFrozen] = useState<ApprovalDetail | null>(null);
  const view = frozen ?? data;

  const approve = useMutation(async () => {
    const r = await approveRequest(me.id, itemId);
    const q = await approvalQueue(me.id);
    return { r, q };
  });
  const reject = useMutation((note: string) => rejectRequest(me.id, itemId, note));

  const requester = view ? employeeById(view.item.employeeId) : undefined;

  const onApprove = async () => {
    if (!data) return;
    haptic();
    setFrozen(data);
    try {
      const { r, q } = await approve.run();
      setDone({
        next: q.actionable[0]?.id ?? null,
        left: q.actionable.length,
        nextApprover: r.nextApproverId,
      });
    } catch (e) {
      setFrozen(null);
      appToast.error((e as Error).message);
    }
  };

  const onReject = async (note: string) => {
    if (!data || !requester) return;
    setFrozen(data);
    try {
      await reject.run(note);
      setRejecting(false);
      appToast.success(t("appr.rejected", { name: requester.firstName }));
      const q = await approvalQueue(me.id);
      const next = q.actionable[0];
      if (next)
        navigate({
          to: "/app/persetujuan/$id",
          params: { id: encodeURIComponent(next.id) },
          replace: true,
        });
      else navigate({ to: "/app/persetujuan", replace: true });
    } catch (e) {
      setFrozen(null);
      appToast.error((e as Error).message);
    }
  };

  if (error && !view)
    return (
      <Screen header={<Header title={t("screen.persetujuan.id")} backTo="/app/persetujuan" />}>
        <EmptyState
          icon={ClipboardCheck}
          tone="magenta"
          title={t("req.notFound")}
          body={t("req.notFoundBody")}
          action={
            <PillButton variant="secondary" size="md" onClick={reload}>
              {t("common.retry")}
            </PillButton>
          }
        />
      </Screen>
    );

  const act = view?.role === "act" && !done;

  return (
    <Screen
      header={<Header title={t("screen.persetujuan.id")} backTo="/app/persetujuan" />}
      footer={
        act ? (
          <div className="flex gap-3">
            <PillButton
              variant="destructive"
              icon={X}
              className="flex-1"
              disabled={approve.pending}
              onClick={() => {
                haptic();
                setRejecting(true);
              }}
            >
              {t("appr.reject")}
            </PillButton>
            <PillButton
              icon={Check}
              className="flex-[1.5]"
              loading={approve.pending}
              onClick={onApprove}
            >
              {t("appr.approve")}
            </PillButton>
          </div>
        ) : undefined
      }
    >
      {!view || !requester ? (
        <ScreenBody>
          <Skeleton className="h-[330px] rounded-app-card" />
          <SkeletonCard />
          <SkeletonCard />
        </ScreenBody>
      ) : (
        <ApprovalBody detail={view} me={me.id} />
      )}

      {requester && (
        <RejectSheet
          open={rejecting}
          onOpenChange={setRejecting}
          name={requester.firstName}
          pending={reject.pending}
          onReject={onReject}
        />
      )}

      {done && requester && (
        <SuccessScreen
          title={t("appr.done")}
          message={
            done.nextApprover
              ? t("appr.doneNext", {
                  name: requester.firstName,
                  next: employeeById(done.nextApprover)?.fullName ?? "",
                })
              : t("appr.doneFinal", { name: requester.firstName })
          }
          primary={
            done.next
              ? {
                  label: t("appr.nextItem", { n: done.left }),
                  onClick: () => {
                    const next = done.next!;
                    setDone(null);
                    setFrozen(null);
                    navigate({
                      to: "/app/persetujuan/$id",
                      params: { id: encodeURIComponent(next) },
                      replace: true,
                    });
                  },
                }
              : {
                  label: t("common.done"),
                  onClick: () => navigate({ to: "/app/persetujuan", replace: true }),
                }
          }
          secondary={
            done.next
              ? {
                  label: t("appr.backList"),
                  onClick: () => navigate({ to: "/app/persetujuan", replace: true }),
                }
              : undefined
          }
        />
      )}
    </Screen>
  );
}

function ApprovalBody({ detail, me }: { detail: ApprovalDetail; me: string }) {
  const { t, lang } = useT();
  const f = useFmt();
  const { item, context: c, role } = detail;
  const e = employeeById(item.employeeId)!;
  const meta = CATEGORY_META[item.category];
  const Icon = meta.icon;
  const h = headlineOf(item, c, t, f, lang);
  const reason = reasonOf(c);
  const warn = warningOf(c, t);
  const waitingOn = employeeById(item.steps.find((s) => s.status === "waiting")?.approverId);

  return (
    <ScreenBody className="pt-1">
      <Card className="relative overflow-hidden px-5 pt-6 pb-5">
        <span
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-[radial-gradient(60%_100%_at_50%_0%,rgb(101_39_97/0.08),transparent)]"
        />
        <div className="relative flex flex-col items-center text-center">
          <Avatar employee={e} size={84} className="shadow-app-raised ring-4 ring-app-surface" />
          <h2 className="mt-3.5 text-app-title2 text-app-ink">{e.fullName}</h2>
          <p className="mt-0.5 text-app-subhead text-app-ink-2">
            {positionOf(e)}, {siteOf(e)}
          </p>
          <div className="mt-3 flex items-center gap-2">
            <span className="inline-flex h-8 items-center gap-1.5 rounded-full bg-app-sunken pr-3 pl-2.5 text-[14px] font-semibold text-app-ink">
              <Icon size={15} strokeWidth={2.3} className="text-app-ink-2" />
              {t(meta.labelKey)}
            </span>
            <span className="text-app-footnote text-app-ink-3">{ago(item.submittedAt, t, f)}</span>
          </div>
        </div>
        <div className="relative mt-5 border-t border-app-line pt-5 text-center">
          <p className="flex items-baseline justify-center gap-2">
            <span
              className={
                h.long
                  ? "text-[30px] leading-9 font-[750] tracking-[-0.035em] text-app-ink tabular-nums"
                  : "text-app-display tracking-[-0.045em] text-app-ink tabular-nums"
              }
            >
              {h.value}
            </span>
            {h.unit && <span className="text-[17px] font-semibold text-app-ink-2">{h.unit}</span>}
          </p>
          <p className="mt-1.5 text-app-callout font-medium text-app-ink-2">{h.line}</p>
          {reason && (
            <p className="mx-auto mt-4 max-w-[320px] rounded-[18px] bg-app-sunken px-4 py-3 text-left text-app-callout text-app-ink">
              “{reason}”
            </p>
          )}
        </div>
      </Card>

      {warn && <WarningLine text={warn} />}

      {role === "view" && (
        <p className="-mt-2 flex items-center gap-2 px-1 text-app-subhead text-app-ink-2">
          <Eye size={16} className="shrink-0 text-app-ink-3" />
          {item.status === "pending" && waitingOn
            ? t("appr.viewOnly", { name: waitingOn.fullName })
            : t("appr.viewDone")}
        </p>
      )}

      <RequestContextBlocks item={item} c={c} />
      <RequestDetailRows item={item} c={c} />

      <section>
        <h2 className="mb-3 px-1 text-app-title3 text-app-ink">{t("req.timeline")}</h2>
        <Card>
          <ApprovalTimeline item={item} me={me} />
        </Card>
      </section>
    </ScreenBody>
  );
}
