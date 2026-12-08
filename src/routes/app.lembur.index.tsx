import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { ClipboardList, Eye, EyeOff, Timer, TimerOff } from "lucide-react";
import { useApi, invalidate } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import {
  assignedOvertime,
  canRequestOvertime,
  overtimeMonth,
  recentMonths,
} from "@/lib/api/app-requests";
import {
  Card,
  EmptyState,
  Header,
  HeroCard,
  ListGroup,
  ListRow,
  PillButton,
  Screen,
  ScreenBody,
  Skeleton,
  SkeletonList,
} from "@/components/mobile";
import { FilterChips, LoadError, RowStatus } from "@/components/mobile/requests";

export const Route = createFileRoute("/app/lembur/")({ component: OvertimeOverview });

function OvertimeOverview() {
  const me = useMe();
  const { t } = useT();
  const f = useFmt();
  const navigate = useNavigate();
  const eligible = canRequestOvertime(me.id);
  const months = recentMonths(3);
  const [month, setMonth] = useState(months[0]!);
  const q = useApi(() => overtimeMonth(me.id, month), [me.id, month]);
  const plans = useApi(() => assignedOvertime(me.id), [me.id]);

  if (!eligible)
    return (
      <Screen header={<Header large title={t("screen.lembur")} backTo="/app" />}>
        <ScreenBody>
          <EmptyState
            icon={TimerOff}
            tone="violet"
            title={t("ot.notEligibleTitle")}
            body={t("ot.notEligibleBody")}
          />
        </ScreenBody>
      </Screen>
    );

  const unclaimed = plans.data?.filter((p) => p.state === "unclaimed").length ?? 0;
  const upcoming = plans.data?.filter((p) => p.state === "upcoming").length ?? 0;

  return (
    <Screen
      header={<Header large title={t("screen.lembur")} backTo="/app" />}
      onRefresh={async () => {
        invalidate();
        await q.reload();
      }}
      footer={
        <PillButton block icon={Timer} onClick={() => navigate({ to: "/app/lembur/baru" })}>
          {t("ot.request")}
        </PillButton>
      }
    >
      <ScreenBody>
        <FilterChips
          value={month}
          onChange={setMonth}
          options={months.map((m) => ({
            value: m,
            label: f.monthsLong[Number(m.slice(5, 7)) - 1]!,
          }))}
          className="-mt-1"
        />
        {q.error && !q.data ? (
          <LoadError onRetry={q.reload} />
        ) : !q.data ? (
          <>
            <Skeleton className="h-[212px] rounded-app-hero" />
            <SkeletonList rows={3} />
          </>
        ) : (
          <>
            <Summary data={q.data} />
            {plans.data && plans.data.length > 0 && (
              <ListGroup>
                <ListRow
                  icon={ClipboardList}
                  tone="violet"
                  title={t("ot.assigned")}
                  subtitle={
                    unclaimed
                      ? t("ot.assignedUnclaimed", { n: unclaimed })
                      : upcoming
                        ? t("ot.assignedUpcoming", { n: upcoming })
                        : t("ot.assignedNone")
                  }
                  trailing={
                    unclaimed ? (
                      <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-app-magenta px-1.5 text-[13px] font-bold text-white">
                        {unclaimed}
                      </span>
                    ) : undefined
                  }
                  to="/app/lembur/ditugaskan"
                />
              </ListGroup>
            )}
            <List items={q.data.items} />
          </>
        )}
      </ScreenBody>
    </Screen>
  );
}

function Summary({ data }: { data: Awaited<ReturnType<typeof overtimeMonth>> }) {
  const { t } = useT();
  const f = useFmt();
  const [shown, setShown] = useState(false);
  const pending = data.requestedMinutes - data.approvedMinutes;
  return (
    <HeroCard>
      <div className="flex items-center justify-between">
        <p className="text-[15px] font-semibold text-white/75">{t("ot.estimate")}</p>
        <button
          type="button"
          aria-label={shown ? t("ot.hidePay") : t("ot.showPay")}
          onClick={() => setShown((s) => !s)}
          className="app-press -mr-1.5 flex h-9 w-9 items-center justify-center rounded-full bg-white/12 text-white backdrop-blur-md"
        >
          {shown ? <EyeOff size={17} /> : <Eye size={17} />}
        </button>
      </div>
      <button
        type="button"
        onClick={() => setShown((s) => !s)}
        className="mt-2 block text-left text-[36px] leading-[44px] font-[750] tracking-[-0.04em] text-white tabular-nums outline-none"
      >
        {shown ? f.money(data.approvedPay) : "Rp ••••••"}
      </button>
      {data.pendingPay > 0 && shown && (
        <p className="mt-1 text-app-footnote text-white/65">
          {t("ot.estimatePending", { amount: f.money(data.pendingPay) })}
        </p>
      )}
      <div className="mt-5 grid grid-cols-3 gap-2 border-t border-white/12 pt-4">
        {[
          [t("ot.requested"), data.requestedMinutes],
          [t("ot.approved"), data.approvedMinutes],
          [t("ot.waiting"), pending],
        ].map(([k, v]) => (
          <div key={k as string}>
            <p className="text-[13px] font-medium text-white/65">{k}</p>
            <p className="mt-0.5 text-[18px] font-bold tracking-[-0.02em] text-white tabular-nums">
              {f.duration(v as number)}
            </p>
          </div>
        ))}
      </div>
    </HeroCard>
  );
}

function List({ items }: { items: Awaited<ReturnType<typeof overtimeMonth>>["items"] }) {
  const { t } = useT();
  const f = useFmt();
  const navigate = useNavigate();
  if (!items.length)
    return (
      <Card>
        <EmptyState
          icon={Timer}
          tone="violet"
          title={t("ot.emptyTitle")}
          body={t("ot.emptyBody")}
          className="py-4"
          action={
            <PillButton
              size="md"
              variant="secondary"
              onClick={() => navigate({ to: "/app/lembur/baru" })}
            >
              {t("ot.request")}
            </PillButton>
          }
        />
      </Card>
    );
  return (
    <ListGroup title={t("ot.history")}>
      {items.map((r) => (
        <ListRow
          key={r.id}
          icon={Timer}
          tone="violet"
          title={f.weekdayDate(r.date)}
          // Day type only when it is not an ordinary workday.
          subtitle={`${r.startTime}–${r.endTime}, ${f.duration(r.minutes)}${r.dayType === "Workday" ? "" : `, ${t(`ot.day.${r.dayType}`).toLowerCase()}`}`}
          meta={<RowStatus status={r.status} steps={r.steps} />}
          to={`/app/lembur/${r.id}`}
        />
      ))}
    </ListGroup>
  );
}
