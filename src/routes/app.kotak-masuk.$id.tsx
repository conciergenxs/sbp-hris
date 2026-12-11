import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ClipboardList, ExternalLink } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useApi } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { CATEGORY_META, myRequestPath } from "@/lib/app/requests";
import { IllustratedTile } from "@/components/mobile/illustrated-icons";
import { requestDetail, type RequestDetail } from "@/lib/api/app-inbox";
import { employeeById } from "@/mocks/data/employees";
import {
  Avatar,
  Card,
  EmptyState,
  Header,
  PillButton,
  RequestStatusPill,
  Screen,
  ScreenBody,
  Skeleton,
  SkeletonCard,
} from "@/components/mobile";
import { ApprovalTimeline } from "@/components/mobile/inbox/timeline";
import {
  RequestContextBlocks,
  RequestDetailRows,
  headlineOf,
  reasonOf,
} from "@/components/mobile/inbox/context";
import { ago } from "@/components/mobile/inbox/describe";

export const Route = createFileRoute("/app/kotak-masuk/$id")({
  component: RequestDetailScreen,
});

function RequestDetailScreen() {
  const { id } = Route.useParams();
  const itemId = decodeURIComponent(id);
  const me = useMe();
  const { t } = useT();
  const navigate = useNavigate();
  const { data, error } = useApi(() => requestDetail(me.id, itemId), [me.id, itemId]);

  const header = <Header title={t("req.title")} backTo="/app/kotak-masuk?tab=pengajuan" />;

  if (error && !data)
    return (
      <Screen header={header}>
        <EmptyState
          icon={ClipboardList}
          title={t("req.notFound")}
          body={t("req.notFoundBody")}
          action={
            <PillButton
              variant="secondary"
              size="md"
              onClick={() => navigate({ to: "/app/kotak-masuk", replace: true })}
            >
              {t("req.backInbox")}
            </PillButton>
          }
        />
      </Screen>
    );

  const typePath = data && data.mine ? myRequestPath(data.item) : null;
  const ownPage = typePath && !typePath.startsWith("/app/kotak-masuk") ? typePath : null;

  return (
    <Screen
      header={header}
      footer={
        data?.canAct ? (
          <PillButton
            block
            onClick={() =>
              navigate({
                to: "/app/persetujuan/$id",
                params: { id: encodeURIComponent(data.item.id) },
              })
            }
          >
            {t("req.review")}
          </PillButton>
        ) : ownPage ? (
          <PillButton
            block
            variant="secondary"
            icon={ExternalLink}
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            onClick={() => navigate({ to: ownPage as any })}
          >
            {t("req.openType", {
              type: t(CATEGORY_META[data!.item.category].labelKey).toLowerCase(),
            })}
          </PillButton>
        ) : undefined
      }
    >
      {!data ? (
        <ScreenBody>
          <Skeleton className="h-[220px] rounded-app-card" />
          <SkeletonCard />
          <SkeletonCard />
        </ScreenBody>
      ) : (
        <DetailBody d={data} me={me.id} />
      )}
    </Screen>
  );
}

function DetailBody({ d, me }: { d: RequestDetail; me: string }) {
  const { t, lang } = useT();
  const f = useFmt();
  const { item, context: c } = d;
  const meta = CATEGORY_META[item.category];
  const h = headlineOf(item, c, t, f, lang);
  const reason = reasonOf(c);
  const requester = employeeById(item.employeeId);
  const decided = [...item.steps]
    .reverse()
    .find(
      (s) => s.status === "rejected" || (s.status === "approved" && item.status === "approved"),
    );
  const decider = decided ? employeeById(decided.approverId) : undefined;

  return (
    <ScreenBody className="pt-1">
      <Card className="p-5">
        <div className="flex items-start gap-3.5">
          <IllustratedTile name={meta.art} size={52} />
          <div className="min-w-0 flex-1 pt-0.5">
            <p className="text-app-headline text-app-ink">{t(meta.labelKey)}</p>
            <p className="mt-0.5 text-app-subhead text-app-ink-2">
              {t("mine.submitted", { when: ago(item.submittedAt, t, f) })}
            </p>
          </div>
          <RequestStatusPill status={item.status} />
        </div>
        <p className="mt-5 flex items-baseline gap-2">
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
        <p className="mt-1 text-app-callout font-medium text-app-ink-2">{h.line}</p>
        {!d.mine && requester && (
          <div className="mt-4 flex items-center gap-2.5 border-t border-app-line pt-4">
            <Avatar employee={requester} size={32} />
            <p className="truncate text-app-callout font-semibold text-app-ink">
              {requester.fullName}
            </p>
          </div>
        )}
        {reason && (
          <p className="mt-4 rounded-[18px] bg-app-sunken px-4 py-3 text-app-callout text-app-ink">
            “{reason}”
          </p>
        )}
      </Card>

      {decided && decider && (
        <Card
          className={cn(
            "flex gap-3.5 p-4",
            decided.status === "rejected" ? "bg-app-danger-tint" : "bg-app-success-tint",
          )}
        >
          <Avatar employee={decider} size={44} />
          <div className="min-w-0 flex-1">
            <p
              className={cn(
                "text-app-headline",
                decided.status === "rejected" ? "text-app-danger" : "text-app-success",
              )}
            >
              {t(`req.decision.${decided.status}`, { name: decider.fullName })}
            </p>
            {decided.actedAt && (
              <p className="mt-0.5 text-app-footnote text-app-ink-2">
                {f.weekdayDate(decided.actedAt)}, {f.time(decided.actedAt)}
              </p>
            )}
            {decided.note && (
              <p className="mt-2.5 text-app-body leading-6 font-medium text-app-ink">
                {decided.note}
              </p>
            )}
          </div>
        </Card>
      )}

      {!d.mine && <RequestContextBlocks item={item} c={c} />}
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
