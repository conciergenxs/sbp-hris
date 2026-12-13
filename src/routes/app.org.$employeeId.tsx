import { createFileRoute } from "@tanstack/react-router";
import { UserRound } from "lucide-react";
import { useT } from "@/lib/app/i18n";
import { useMe } from "@/lib/app/session";
import { useApi } from "@/lib/use-api";
import { companyOf, positionOf } from "@/lib/api/app";
import { colleague, workEmailOf } from "@/lib/api/app-account";
import {
  Avatar,
  EmptyState,
  Header,
  ListGroup,
  Screen,
  ScreenBody,
  Skeleton,
  SkeletonList,
} from "@/components/mobile";
import { FieldRow } from "@/components/mobile/account/profile";
import { PlumCard } from "@/components/mobile/requests";

/**
 * A colleague's profile: name, job, company and work email, nothing more.
 * Their mobile number shows only to people in the same company, and there
 * are no call or chat buttons, so nobody can be reached privately from here
 * (directors included).
 */
export const Route = createFileRoute("/app/org/$employeeId")({
  component: Colleague,
});

function Colleague() {
  const { employeeId } = Route.useParams();
  const me = useMe();
  const { t } = useT();
  const q = useApi(() => colleague(employeeId), [employeeId]);
  const p = q.data?.employee;
  const sameCompany = !!p && p.entityId === me.entityId;
  return (
    <Screen header={<Header title={t("screen.org.employeeId")} backTo="/app/org/rekan-kerja" />}>
      <ScreenBody>
        {q.error ? (
          <EmptyState icon={UserRound} title={t("dir.notFound")} body={t("dir.notFoundBody")} />
        ) : !p ? (
          <>
            <Skeleton className="h-[220px] rounded-app-card" />
            <SkeletonList rows={3} />
          </>
        ) : (
          <>
            <PlumCard>
              <div className="flex flex-col items-center px-5 pt-6 pb-6 text-center">
                <Avatar employee={p} size={84} className="ring-2 ring-white/40" />
                <h1 className="mt-3.5 text-app-title2 text-white">{p.fullName}</h1>
                <p className="mt-0.5 text-app-callout text-white/75">
                  {positionOf(p)}
                  {p.id === me.id && ` · ${t("org.you")}`}
                </p>
              </div>
            </PlumCard>

            <ListGroup divider="edge">
              <FieldRow label={t("dir.company")} value={companyOf(p)} />
              <FieldRow
                label={t("profile.email")}
                value={<span className="break-all">{workEmailOf(p)}</span>}
              />
              {sameCompany && <FieldRow label={t("profile.phone")} value={p.phone} />}
            </ListGroup>
          </>
        )}
      </ScreenBody>
    </Screen>
  );
}
