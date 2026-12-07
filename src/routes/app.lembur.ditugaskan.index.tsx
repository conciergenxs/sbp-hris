import { createFileRoute } from "@tanstack/react-router";
import { ClipboardList } from "lucide-react";
import { useApi, invalidate } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { assignedOvertime, type AssignedOvertime } from "@/lib/api/app-requests";
import {
  EmptyState,
  Header,
  ListGroup,
  ListRow,
  LiveStatus,
  Screen,
  ScreenBody,
  SkeletonList,
} from "@/components/mobile";
import { LoadError } from "@/components/mobile/requests";

export const Route = createFileRoute("/app/lembur/ditugaskan/")({ component: Assigned });

function Assigned() {
  const me = useMe();
  const { t } = useT();
  const q = useApi(() => assignedOvertime(me.id), [me.id]);
  const open = q.data?.filter((a) => a.state === "unclaimed" || a.state === "upcoming") ?? [];
  const rest = q.data?.filter((a) => a.state !== "unclaimed" && a.state !== "upcoming") ?? [];
  return (
    <Screen
      header={
        <Header
          large
          title={t("screen.lembur.ditugaskan")}
          subtitle={t("ot.assignedSub")}
          backTo="/app/lembur"
        />
      }
      onRefresh={async () => {
        invalidate();
        await q.reload();
      }}
    >
      <ScreenBody>
        {q.error && !q.data ? (
          <LoadError onRetry={q.reload} />
        ) : !q.data ? (
          <SkeletonList rows={3} />
        ) : !q.data.length ? (
          <EmptyState
            icon={ClipboardList}
            tone="violet"
            title={t("ot.assignedEmptyTitle")}
            body={t("ot.assignedEmptyBody")}
          />
        ) : (
          <>
            {open.length > 0 && <Group title={t("ot.toClaim")} items={open} />}
            {rest.length > 0 && <Group title={t("ot.claimedGroup")} items={rest} />}
          </>
        )}
      </ScreenBody>
    </Screen>
  );
}

function Group({ title, items }: { title: string; items: AssignedOvertime[] }) {
  const { t } = useT();
  const f = useFmt();
  return (
    <ListGroup title={<span className="text-[15px]">{title}</span>}>
      {items.map((a) => (
        <ListRow
          key={a.plan.id}
          icon={ClipboardList}
          tone="violet"
          title={a.plan.name}
          subtitle={`${f.weekdayDate(a.plan.date)}, ${a.plan.startTime}–${a.endTime}`}
          meta={
            a.state === "unclaimed" ? (
              <span className="text-app-magenta">{t("ot.claimNow")}</span>
            ) : a.state === "claimed" ? (
              <LiveStatus>{t("ot.claim.claimed")}</LiveStatus>
            ) : (
              <span className="text-app-ink-2">{t(`ot.claim.${a.state}`)}</span>
            )
          }
          to={`/app/lembur/ditugaskan/${a.plan.id}`}
        />
      ))}
    </ListGroup>
  );
}
