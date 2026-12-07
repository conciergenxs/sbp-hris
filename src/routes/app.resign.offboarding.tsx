import { createFileRoute } from "@tanstack/react-router";
import {
  Check,
  ClipboardCheck,
  FileBadge,
  HandCoins,
  Landmark,
  PartyPopper,
  Wallet,
} from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useApi, invalidate } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { myCashAdvances, myLoans, resignationInfo, todayYmd } from "@/lib/api/app-requests";
import { employeeById } from "@/mocks/data/employees";
import { parseYmd } from "@/mocks/dates";
import {
  EmptyState,
  Header,
  HeroCard,
  ListGroup,
  ListRow,
  Screen,
  ScreenBody,
  SectionTitle,
  Skeleton,
  SkeletonList,
  StatusPill,
  useDocViewer,
} from "@/components/mobile";
import { LoadError, Meter, Note } from "@/components/mobile/requests";

export const Route = createFileRoute("/app/resign/offboarding")({ component: Offboarding });

function taskKey(category: string, title: string) {
  if (category === "Assets") return /laptop/i.test(title) ? "AssetsOffice" : "AssetsFloor";
  return category;
}

function Offboarding() {
  const openDoc = useDocViewer();
  const me = useMe();
  const { t } = useT();
  const f = useFmt();
  const q = useApi(() => resignationInfo(me.id), [me.id]);
  const loans = useApi(() => myLoans(me.id), [me.id]);
  const advances = useApi(() => myCashAdvances(me.id), [me.id]);
  const header = <Header large title={t("rs.off.title")} backTo="/app/resign/status" />;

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
          <Skeleton className="h-[180px] rounded-app-hero" />
          <SkeletonList rows={5} />
        </ScreenBody>
      </Screen>
    );

  const r = q.data.current?.resignation;
  const ob = r?.offboarding;
  if (!r || !ob)
    return (
      <Screen header={header}>
        <ScreenBody>
          <EmptyState
            icon={ClipboardCheck}
            tone="rose"
            title={t("rs.off.emptyTitle")}
            body={t("rs.off.emptyBody")}
          />
        </ScreenBody>
      </Screen>
    );

  const done = ob.tasks.filter((x) => x.status === "Done").length;
  const days = Math.round(
    (parseYmd(r.lastDay).getTime() - parseYmd(todayYmd()).getTime()) / 86_400_000,
  );
  const activeLoans = (loans.data ?? []).filter((l) => l.status === "Active");
  const openCa = (advances.data ?? []).filter(
    (c) => c.status === "Disbursed" || c.status === "Approved",
  );
  const paklaring = ob.tasks.find(
    (x) => x.category === "Documents" && x.status === "Done" && x.documentPath,
  );

  return (
    <Screen
      header={header}
      onRefresh={async () => {
        invalidate();
        await q.reload();
      }}
    >
      <ScreenBody>
        <HeroCard>
          <p className="text-[15px] font-semibold text-white/75">{t("rs.lastDay")}</p>
          <p className="mt-1 text-[32px] leading-[40px] font-[750] tracking-[-0.03em] text-white">
            {f.weekdayDate(r.lastDay)}
          </p>
          <p className="mt-1 text-app-footnote text-white/70">
            {t("rs.off.countdown", { n: days })}
          </p>
          <Meter onDark className="mt-5" used={done} total={ob.tasks.length} />
          <p className="mt-2 text-app-footnote font-semibold text-white/80">
            {t("rs.off.progress", { done, total: ob.tasks.length })}
          </p>
        </HeroCard>

        {ob.status === "Completed" && (
          <Note icon={PartyPopper} tone="success">
            {t("rs.off.completed")}
          </Note>
        )}

        <section>
          <SectionTitle title={t("rs.off.tasks")} />
          <ol className="overflow-hidden rounded-app-card bg-app-surface shadow-app-card [&>li+li]:border-t [&>li+li]:border-app-line">
            {ob.tasks.map((x) => {
              const who = employeeById(x.assigneeId);
              const ok = x.status === "Done";
              return (
                <li key={x.id} className="flex min-h-[68px] items-center gap-3.5 px-4 py-3">
                  <span
                    className={cn(
                      "flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2",
                      ok ? "border-app-success bg-app-success text-white" : "border-app-line",
                    )}
                  >
                    {ok && <Check size={15} strokeWidth={3} />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p
                      className={cn(
                        "text-[15px] font-semibold",
                        ok ? "text-app-ink-2" : "text-app-ink",
                      )}
                    >
                      {t(`rs.task.${taskKey(x.category, x.title)}`)}
                    </p>
                    <p className="text-app-footnote text-app-ink-2">
                      {t("rs.off.by", { name: who?.fullName ?? "", date: f.dayMonth(x.dueDate) })}
                    </p>
                  </div>
                  {!ok && (
                    <StatusPill tone={x.status === "In progress" ? "info" : "neutral"}>
                      {x.status === "In progress" ? t("rs.off.doing") : t("rs.off.todo")}
                    </StatusPill>
                  )}
                </li>
              );
            })}
          </ol>
        </section>

        {(activeLoans.length > 0 || openCa.length > 0) && (
          <ListGroup title={t("rs.off.settle")}>
            {activeLoans.map((l) => (
              <ListRow
                key={l.id}
                icon={Landmark}
                tone="slate"
                title={t("rs.off.loan", { amount: f.money(l.remaining) })}
                subtitle={t("rs.off.loanSub")}
                to={`/app/pinjaman/${l.id}`}
              />
            ))}
            {openCa.map((c) => (
              <ListRow
                key={c.id}
                icon={HandCoins}
                tone="amber"
                title={t("rs.off.ca")}
                subtitle={t("rs.off.caSub", {
                  amount: f.money(c.amount),
                  date: f.dayMonth(c.dueDate),
                })}
                to={`/app/kasbon/${c.id}`}
              />
            ))}
          </ListGroup>
        )}

        {paklaring?.documentPath && (
          <ListGroup>
            <ListRow
              icon={FileBadge}
              tone="rose"
              title={t("rs.off.paklaring")}
              subtitle={t("rs.off.paklaringSub")}
              onClick={() =>
                openDoc({ path: paklaring.documentPath!, title: t("rs.off.paklaring") })
              }
            />
          </ListGroup>
        )}
        <Note icon={Wallet} tone="plum">
          {t("rs.off.payslip")}
        </Note>
      </ScreenBody>
    </Screen>
  );
}
