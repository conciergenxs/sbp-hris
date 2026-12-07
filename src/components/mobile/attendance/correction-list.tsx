/**
 * T10 My corrections: waiting first, then the finished ones by month. Used by
 * /app/kehadiran/koreksi and by /app/kehadiran/koreksi/baru (the same list
 * with the form sheet open, so the Ajukan sheet can deep-link to it).
 */
import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { CalendarClock } from "lucide-react";
import { useApi, invalidate } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { waitingOn } from "@/lib/api/app";
import { myCorrections, type CorrectionCategory } from "@/lib/api/app-attendance";
import type { CorrectionRequest } from "@/lib/api/time";
import {
  EmptyState,
  Header,
  ListGroup,
  ListRow,
  LiveStatus,
  PillButton,
  Screen,
  ScreenBody,
  SkeletonList,
} from "@/components/mobile";
import { CorrectionSheet } from "@/components/mobile/attendance/correction-sheet";

export function CorrectionList({
  openForm = false,
  initialDate,
  initialCategory,
}: {
  openForm?: boolean;
  initialDate?: string;
  initialCategory?: CorrectionCategory;
}) {
  const me = useMe();
  const { t } = useT();
  const f = useFmt();
  const navigate = useNavigate();
  const q = useApi(() => myCorrections(me.id), [me.id]);
  const [sheet, setSheet] = useState(openForm);

  const close = (o: boolean, sent?: boolean) => {
    setSheet(o);
    // Dismissed from the deep link: settle on the list.
    if (!o && !sent && openForm) navigate({ to: "/app/kehadiran/koreksi", replace: true });
  };

  const pending = q.data?.filter((c) => c.status === "pending") ?? [];
  const done = q.data?.filter((c) => c.status !== "pending") ?? [];
  const byMonth = new Map<string, CorrectionRequest[]>();
  for (const c of done) {
    const k = c.date.slice(0, 7);
    byMonth.set(k, [...(byMonth.get(k) ?? []), c]);
  }

  const row = (c: CorrectionRequest) => {
    const who = waitingOn(c);
    return (
      <ListRow
        key={c.id}
        icon={CalendarClock}
        tone="orange"
        title={t(`cor.cat.${c.category}`)}
        subtitle={`${f.weekdayShort(c.date)} ${f.dayMonth(c.date)}, ${c.clockIn ?? "--:--"}–${c.clockOut ?? "--:--"}`}
        meta={
          c.status === "pending" ? (
            <LiveStatus>
              {who ? t("status.waitingFor", { name: who.fullName }) : t("status.pending")}
            </LiveStatus>
          ) : (
            <LiveStatus
              tone={
                c.status === "approved" ? "success" : c.status === "rejected" ? "danger" : "neutral"
              }
            >
              {t(`status.${c.status}`)}
            </LiveStatus>
          )
        }
        to={`/app/kehadiran/koreksi/${c.id}`}
      />
    );
  };

  return (
    <Screen
      header={<Header large title={t("screen.kehadiran.koreksi")} backTo="/app/kehadiran" />}
      footer={
        <PillButton block onClick={() => setSheet(true)}>
          {t("cor.new")}
        </PillButton>
      }
      onRefresh={async () => {
        invalidate();
        await q.reload();
      }}
    >
      <ScreenBody className="pt-0">
        {!q.data ? (
          <SkeletonList rows={4} />
        ) : !q.data.length ? (
          <EmptyState
            icon={CalendarClock}
            tone="orange"
            title={t("cor.empty")}
            body={t("cor.emptyLine")}
          />
        ) : (
          <>
            {pending.length > 0 && (
              <ListGroup title={t("cor.pendingGroup")}>{pending.map(row)}</ListGroup>
            )}
            {[...byMonth].map(([k, list]) => (
              <ListGroup key={k} title={f.month(k)}>
                {list.map(row)}
              </ListGroup>
            ))}
          </>
        )}
      </ScreenBody>
      <CorrectionSheet
        open={sheet}
        onOpenChange={close}
        initialDate={initialDate}
        initialCategory={initialCategory}
        onFinished={() => navigate({ to: "/app/kehadiran/koreksi", replace: true })}
      />
    </Screen>
  );
}
