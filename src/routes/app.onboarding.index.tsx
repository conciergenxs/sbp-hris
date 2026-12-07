import { createFileRoute } from "@tanstack/react-router";
import { useMemo } from "react";
import {
  BookOpen,
  Check,
  ChevronRight,
  Clock3,
  ExternalLink,
  MapPin,
  PartyPopper,
  QrCode,
  Rocket,
  ScrollText,
  ShieldCheck,
} from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { useApi } from "@/lib/use-api";
import { isNewJoiner, myDocuments, myOnboarding, type MyOnboarding } from "@/lib/api/app-account";
import { employeeById } from "@/mocks/data/employees";
import { day, parseYmd, today } from "@/mocks/dates";
import {
  AppLink,
  Avatar,
  AvatarStack,
  Header,
  HeroCard,
  IconTile,
  ListGroup,
  ListRow,
  Screen,
  ScreenBody,
  SectionTitle,
  Skeleton,
  SkeletonList,
  LiveStatus,
  EmptyState,
  pillButtonClass,
} from "@/components/mobile";
import { useDocViewer } from "@/components/mobile/doc-context";
import { LoadError } from "@/components/mobile/account/bits";
import { JOINER_TASK, taskTitle } from "@/components/mobile/account/onboarding";

export const Route = createFileRoute("/app/onboarding/")({
  component: () => <Onboarding />,
});

function Onboarding() {
  const me = useMe();
  const { t } = useT();
  const f = useFmt();
  const q = useApi(() => myOnboarding(me.id), [me.id]);
  const joiner = useMemo(() => isNewJoiner(me), [me]);
  return (
    <Screen
      onRefresh={q.reload}
      header={<Header title={t("screen.onboarding")} backTo="/app/akun" />}
    >
      <ScreenBody className="pt-2">
        {!joiner ? (
          <EmptyState
            icon={Rocket}
            title={t("onb.pastTitle")}
            body={t("onb.pastBody", { date: f.dateLong(me.joinDate) })}
            action={
              <AppLink to="/app/akun" className={pillButtonClass({ variant: "secondary" })}>
                {t("onb.pastAction")}
              </AppLink>
            }
          />
        ) : q.error ? (
          <LoadError onRetry={q.reload} />
        ) : !q.data ? (
          <>
            <Skeleton className="h-[208px] rounded-app-hero" />
            <SkeletonList rows={5} />
          </>
        ) : (
          <Body o={q.data} />
        )}
      </ScreenBody>
    </Screen>
  );
}

function Body({ o }: { o: MyOnboarding }) {
  const me = useMe();
  const { t } = useT();
  const f = useFmt();
  const mine = [
    ...o.myTasks.map((x) => ({ done: x.done })),
    ...o.assigned.map((x) => ({ done: x.status === "Done" })),
  ];
  const done = mine.filter((x) => x.done).length;
  const total = mine.length;
  const companyDone = o.company.filter((x) => x.status === "Done").length;
  const dayN = Math.max(
    1,
    Math.round((today().getTime() - parseYmd(o.joinDate).getTime()) / 86_400_000) + 1,
  );
  const allDone = done === total;

  const tasks = useMemo(
    () =>
      [...o.myTasks].sort(
        (a, b) => Number(a.done) - Number(b.done) || a.dueDate.localeCompare(b.dueDate),
      ),
    [o.myTasks],
  );

  return (
    <>
      <HeroCard>
        <div className="flex items-start gap-4">
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-semibold text-white/65">{t("onb.day", { n: dayN })}</p>
            <h1 className="mt-1 text-app-title2 text-white">
              {allDone ? t("onb.doneTitle") : t("onb.welcome", { name: me.firstName })}
            </h1>
            <p className="mt-1.5 text-[15px] leading-[21px] text-white/70">
              {allDone ? t("onb.doneBody") : t("onb.welcomeBody")}
            </p>
          </div>
          <ProgressRing value={done / Math.max(1, total)} label={`${done}/${total}`} />
        </div>
        <div className="mt-5 flex items-center gap-3 rounded-[18px] bg-white/[0.08] px-3.5 py-3">
          <Clock3 size={18} className="shrink-0 text-app-amber" />
          <p className="min-w-0 flex-1 text-[14px] font-medium text-white/80">
            {t("onb.joined", { date: f.dateLong(o.joinDate) })}
          </p>
        </div>
      </HeroCard>

      <section>
        <SectionTitle title={t("onb.myTasks")} count={total - done} />
        <ListGroup>
          {o.assigned.map((x) => (
            <ListRow
              key={x.id}
              icon={ScrollText}
              tone="plum"
              title={taskTitle(x.title, t)}
              subtitle={
                x.status === "Done"
                  ? t("onb.doneOn", { date: f.dayMonth(x.doneAt ?? x.dueDate) })
                  : dueLine(x.dueDate, t, f)
              }
              to={`/app/onboarding/${x.id}`}
              trailing={<Tick done={x.status === "Done"} />}
              chevron={false}
            />
          ))}
          {tasks.map((x) => {
            const m = JOINER_TASK[x.kind];
            return (
              <ListRow
                key={x.id}
                icon={m.icon}
                tone={m.tone}
                title={t(`onb.task.${x.kind}`)}
                subtitle={
                  x.done
                    ? t("onb.doneOn", { date: f.dayMonth(x.doneAt!) })
                    : dueLine(x.dueDate, t, f)
                }
                to={
                  x.kind === "form" && !x.done
                    ? "/app/onboarding/formulir"
                    : `/app/onboarding/${x.kind}`
                }
                trailing={<Tick done={x.done} />}
                chevron={false}
              />
            );
          })}
        </ListGroup>
      </section>

      {o.company.length > 0 && (
        <section>
          <SectionTitle title={t("onb.company")} count={undefined} />
          <p className="-mt-1 mb-3 px-1 text-app-subhead text-app-ink-2">
            {t("onb.companyLine", { done: companyDone, total: o.company.length })}
          </p>
          <ListGroup>
            {o.company.map((x) => {
              const who = employeeById(x.assigneeId);
              return (
                <ListRow
                  key={x.id}
                  leading={who ? <Avatar employee={who} size={40} /> : undefined}
                  title={taskTitle(x.title, t)}
                  subtitle={who ? who.fullName : undefined}
                  to={`/app/onboarding/${x.id}`}
                  meta={
                    <LiveStatus
                      tone={
                        x.status === "Done"
                          ? "success"
                          : x.status === "In progress"
                            ? "pending"
                            : "neutral"
                      }
                    >
                      {t(`onb.status.${x.status}`)}
                    </LiveStatus>
                  }
                />
              );
            })}
          </ListGroup>
        </section>
      )}

      <Docs />

      <Site o={o} />

      {(o.manager || o.teammates.length > 0) && (
        <section>
          <SectionTitle title={t("onb.team")} action={t("onb.seeOrg")} to="/app/org" />
          <AppLink
            to="/app/org"
            className="app-press flex items-center gap-3.5 rounded-app-card bg-app-surface p-4 shadow-app-card"
          >
            <AvatarStack
              people={[...(o.manager ? [o.manager] : []), ...o.teammates]}
              max={3}
              size={38}
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-semibold text-app-ink">
                {o.manager ? o.manager.fullName : t("onb.teamCount", { n: o.teammates.length })}
              </p>
              <p className="truncate text-app-subhead text-app-ink-2">
                {o.manager ? t("onb.managerLine", { n: o.teammates.length }) : t("onb.seeOrg")}
              </p>
            </div>
            <ChevronRight size={18} className="shrink-0 text-app-ink-3" />
          </AppLink>
        </section>
      )}
    </>
  );
}

function dueLine(due: string, t: ReturnType<typeof useT>["t"], f: ReturnType<typeof useFmt>) {
  if (due < day(0)) return t("onb.overdue", { date: f.dayMonth(due) });
  if (due === day(0)) return t("onb.dueToday");
  return t("onb.due", { date: f.dayMonth(due) });
}

function Tick({ done }: { done: boolean }) {
  return (
    <span
      className={cn(
        "flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition-colors",
        done ? "bg-app-success text-white" : "border-2 border-app-line",
      )}
    >
      {done && <Check size={16} strokeWidth={3} />}
    </span>
  );
}

function ProgressRing({ value, label }: { value: number; label: string }) {
  const r = 30;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative h-[76px] w-[76px] shrink-0">
      <svg viewBox="0 0 76 76" className="h-full w-full" aria-hidden>
        <circle
          cx="38"
          cy="38"
          r={r}
          fill="none"
          stroke="rgb(255 255 255 / 0.14)"
          strokeWidth="8"
        />
        <circle
          cx="38"
          cy="38"
          r={r}
          fill="none"
          stroke="var(--color-app-amber)"
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - Math.max(0.02, Math.min(1, value)))}
          transform="rotate(-90 38 38)"
          className="transition-[stroke-dashoffset] duration-700 ease-app-out"
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-[17px] font-[750] text-white tabular-nums">
        {value >= 1 ? <PartyPopper size={24} className="text-app-amber" /> : label}
      </span>
    </div>
  );
}

function Docs() {
  const me = useMe();
  const { t, lang } = useT();
  const open = useDocViewer();
  const q = useApi(() => myDocuments(me.id), [me.id]);
  const files = (q.data?.company ?? []).filter((x) =>
    ["pp-2025", "handbook", "k3-ppe", "code-of-conduct"].includes(x.id),
  );
  const contract = q.data?.mine.find((d) => d.category === "Contract");
  if (!q.data) return null;
  return (
    <ListGroup title={t("onb.docs")}>
      {contract && (
        <ListRow
          icon={ScrollText}
          tone="plum"
          title={t("onb.contract")}
          subtitle={contract.fileName}
          onClick={() =>
            open({ path: contract.path, title: t("onb.contract"), fileName: contract.fileName })
          }
        />
      )}
      {files.map((x) => (
        <ListRow
          key={x.id}
          icon={x.kind === "handbook" ? BookOpen : x.kind === "sop" ? ShieldCheck : ScrollText}
          tone={x.kind === "handbook" ? "amber" : x.kind === "sop" ? "teal" : "plum"}
          title={x.title[lang]}
          subtitle={x.summary[lang]}
          onClick={() => open({ path: x.path, title: x.title[lang], fileName: `${x.id}.pdf` })}
        />
      ))}
    </ListGroup>
  );
}

function Site({ o }: { o: MyOnboarding }) {
  const { t } = useT();
  const maps =
    o.site.lat && o.site.lng
      ? `https://www.google.com/maps/search/?api=1&query=${o.site.lat},${o.site.lng}`
      : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${o.site.name} ${o.site.address}`)}`;
  return (
    <section>
      <SectionTitle title={t("onb.site")} />
      <div className="rounded-app-card bg-app-surface p-4 shadow-app-card">
        <div className="flex items-start gap-3.5">
          <IconTile icon={MapPin} tone="rose" size="md" />
          <div className="min-w-0 flex-1">
            <p className="text-app-headline text-app-ink">{o.site.name}</p>
            <p className="mt-0.5 text-app-subhead text-app-ink-2">
              {o.site.address}, {o.site.city}
            </p>
            <a
              href={maps}
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-flex items-center gap-1 text-[15px] font-semibold text-app-magenta"
            >
              {t("onb.maps")}
              <ExternalLink size={14} />
            </a>
          </div>
        </div>
      </div>
      {o.site.stations.length > 0 && (
        <>
          <p className="mt-5 mb-3 flex items-center gap-2 px-1 text-[15px] font-semibold text-app-ink">
            <QrCode size={17} className="text-app-plum" />
            {t("onb.stations")}
          </p>
          <div className="app-no-scrollbar -mx-5 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-5 px-5 pb-1">
            {o.site.stations.map((s) => (
              <div
                key={s.id}
                className="w-[200px] shrink-0 snap-start overflow-hidden rounded-[22px] bg-app-surface shadow-app-card"
              >
                <img src={s.photo} alt="" className="h-[120px] w-full object-cover" />
                <div className="px-3.5 py-3">
                  <p className="truncate text-[15px] font-semibold text-app-ink">{s.name}</p>
                  <p className="text-app-footnote text-app-ink-3 tabular-nums">{s.code}</p>
                </div>
              </div>
            ))}
          </div>
          <p className="mt-2 px-1 text-app-footnote text-app-ink-2">{t("onb.stationsNote")}</p>
        </>
      )}
    </section>
  );
}
