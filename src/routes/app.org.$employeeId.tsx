import { createFileRoute } from "@tanstack/react-router";
import { Cake, Mail, Network, UserRound } from "lucide-react";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { useApi } from "@/lib/use-api";
import { positionOf, siteOf } from "@/lib/api/app";
import { colleague, workEmailOf } from "@/lib/api/app-account";
import { departmentById } from "@/mocks/data/company";
import { parseYmd, today } from "@/mocks/dates";
import {
  AppLink,
  Avatar,
  AvatarStack,
  EmptyState,
  Header,
  ListGroup,
  ListRow,
  Screen,
  ScreenBody,
  Skeleton,
  SkeletonList,
} from "@/components/mobile";
import { FieldRow } from "@/components/mobile/account/profile";

export const Route = createFileRoute("/app/org/$employeeId")({
  component: Colleague,
});

function Colleague() {
  const { employeeId } = Route.useParams();
  const me = useMe();
  const { t } = useT();
  const f = useFmt();
  const q = useApi(() => colleague(employeeId), [employeeId]);
  const p = q.data?.employee;
  const birthdaySoon =
    p &&
    (() => {
      const b = parseYmd(p.birthDate);
      const d = new Date(today().getFullYear(), b.getMonth(), b.getDate());
      const diff = Math.round((d.getTime() - today().getTime()) / 86_400_000);
      return diff >= 0 && diff <= 7 ? diff : null;
    })();
  return (
    <Screen
      header={
        <Header title={p?.firstName ?? t("screen.org.employeeId")} backTo="/app/org/rekan-kerja" />
      }
    >
      <ScreenBody className="pt-3">
        {q.error ? (
          <EmptyState icon={UserRound} title={t("dir.notFound")} body={t("dir.notFoundBody")} />
        ) : !p ? (
          <>
            <Skeleton className="mx-auto h-[104px] w-[104px] rounded-full" />
            <SkeletonList rows={4} />
          </>
        ) : (
          <>
            <section className="flex flex-col items-center text-center">
              <Avatar
                employee={p}
                size={104}
                className="shadow-app-raised ring-4 ring-app-surface"
              />
              <h1 className="mt-4 text-app-title2 text-app-ink">{p.fullName}</h1>
              <p className="mt-0.5 text-app-callout text-app-ink-2">{positionOf(p)}</p>
              {p.id === me.id && (
                <span className="mt-2 rounded-full bg-app-plum-tint px-2.5 py-0.5 text-[13px] font-bold text-app-plum">
                  {t("org.you")}
                </span>
              )}
              {birthdaySoon !== null && birthdaySoon !== undefined && (
                <span className="mt-3 flex items-center gap-1.5 rounded-full bg-app-magenta-tint px-3 py-1 text-[13px] font-bold text-app-magenta">
                  <Cake size={14} />
                  {birthdaySoon === 0
                    ? t("dir.birthdayToday")
                    : t("dir.birthdayIn", { n: birthdaySoon })}
                </span>
              )}
              <div className="mt-6 grid w-full grid-cols-2 gap-2.5">
                <a
                  href={`mailto:${workEmailOf(p)}`}
                  className="app-press flex flex-col items-center gap-1.5 rounded-[20px] bg-app-surface py-3.5 text-[14px] font-semibold text-app-ink shadow-app-card"
                >
                  <Mail size={20} className="text-app-plum" />
                  {t("org.email")}
                </a>
                <AppLink
                  to={`/app/org?fokus=${p.id}`}
                  className="app-press flex flex-col items-center gap-1.5 rounded-[20px] bg-app-surface py-3.5 text-[14px] font-semibold text-app-ink shadow-app-card"
                >
                  <Network size={20} className="text-app-plum" />
                  {t("org.centre")}
                </AppLink>
              </div>
            </section>

            <ListGroup title={t("dir.work")}>
              <FieldRow label={t("dir.department")} value={departmentById(p.departmentId)?.name} />
              <FieldRow label={t("dir.site")} value={siteOf(p)} />
              <FieldRow
                label={t("account.joined")}
                value={f.date(p.joinDate).replace(/^\d+ /, "")}
              />
              <FieldRow
                label={t("profile.email")}
                value={<span className="break-all">{workEmailOf(p)}</span>}
              />
            </ListGroup>

            {q.data!.manager && (
              <ListGroup title={t("job.manager")}>
                <ListRow
                  leading={<Avatar employee={q.data!.manager} size={44} />}
                  title={q.data!.manager.fullName}
                  subtitle={positionOf(q.data!.manager)}
                  to={`/app/org/${q.data!.manager.id}`}
                />
              </ListGroup>
            )}

            {q.data!.reports.length > 0 && (
              <ListGroup title={t("dir.leads", { n: q.data!.reports.length })}>
                <ListRow
                  leading={<AvatarStack people={q.data!.reports} size={34} max={4} />}
                  title={t("dir.team")}
                  subtitle={q
                    .data!.reports.slice(0, 3)
                    .map((r) => r.firstName)
                    .join(", ")}
                  to={`/app/org?fokus=${p.id}`}
                />
              </ListGroup>
            )}
          </>
        )}
      </ScreenBody>
    </Screen>
  );
}
