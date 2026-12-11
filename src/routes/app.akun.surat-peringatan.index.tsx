import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { FileWarning, ShieldCheck } from "lucide-react";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { useApi } from "@/lib/use-api";
import { directReports, isManager } from "@/lib/api/app";
import { myReprimands } from "@/lib/api/app-account";
import { listReprimands } from "@/lib/api/employees";
import { employeeById } from "@/mocks/data/employees";
import {
  Avatar,
  EmptyState,
  Header,
  ListGroup,
  ListRow,
  LiveStatus,
  Screen,
  ScreenBody,
  SegmentedPills,
  SkeletonList,
} from "@/components/mobile";
import { LoadError, SpStatus } from "@/components/mobile/account/bits";

const SEEDED_TYPES = ["Verbal warning", "SP1", "SP2", "SP3"];

export const Route = createFileRoute("/app/akun/surat-peringatan/")({
  component: Reprimands,
});

function Reprimands() {
  const me = useMe();
  const { t } = useT();
  const f = useFmt();
  const manager = useMemo(() => isManager(me.id), [me.id]);
  const [tab, setTab] = useState<"mine" | "team">("mine");
  const mine = useApi(() => myReprimands(me.id), [me.id]);
  const team = useApi(
    () =>
      manager
        ? listReprimands().then((all) => {
            const ids = new Set(directReports(me.id).map((e) => e.id));
            return all.filter((r) => ids.has(r.employeeId));
          })
        : Promise.resolve([]),
    [me.id, manager],
  );

  return (
    <Screen header={<Header title={t("screen.akun.surat-peringatan")} large backTo="/app/akun" />}>
      <ScreenBody className="pt-0">
        {manager && (
          <SegmentedPills
            value={tab}
            onChange={setTab}
            options={[
              { value: "mine", label: t("sp.tab.mine") },
              { value: "team", label: t("sp.tab.team") },
            ]}
          />
        )}
        {tab === "mine" ? (
          mine.error ? (
            <LoadError onRetry={mine.reload} />
          ) : !mine.data ? (
            <SkeletonList rows={2} />
          ) : !mine.data.length ? (
            <EmptyState icon={ShieldCheck} tone="green" title={t("sp.emptyTitle")} />
          ) : (
            <ListGroup footer={t("sp.listNote")}>
              {mine.data.map((r) => (
                <ListRow
                  key={r.id}
                  icon={FileWarning}
                  tone={r.status === "Active" ? "rose" : "slate"}
                  title={SEEDED_TYPES.includes(r.type) ? t(`sp.type.${r.type}`) : r.type}
                  subtitle={`${f.date(r.effectiveDate)}–${f.date(r.endDate)}`}
                  to={`/app/akun/surat-peringatan/${r.id}`}
                  meta={
                    r.status === "Active" && !r.acknowledgedAt ? (
                      <LiveStatus>{t("sp.unread")}</LiveStatus>
                    ) : undefined
                  }
                  trailing={<SpStatus status={r.status} />}
                />
              ))}
            </ListGroup>
          )
        ) : !team.data ? (
          <SkeletonList rows={2} />
        ) : !team.data.length ? (
          <EmptyState
            icon={ShieldCheck}
            tone="green"
            title={t("sp.teamEmptyTitle")}
            body={t("sp.teamEmptyBody")}
          />
        ) : (
          <ListGroup footer={t("sp.teamNote")}>
            {team.data.map((r) => {
              const e = employeeById(r.employeeId)!;
              return (
                <ListRow
                  key={r.id}
                  leading={<Avatar employee={e} size={40} />}
                  title={e.fullName}
                  subtitle={`${SEEDED_TYPES.includes(r.type) ? t(`sp.type.${r.type}`) : r.type}, ${f.date(r.effectiveDate)}`}
                  trailing={<SpStatus status={r.status} />}
                />
              );
            })}
          </ListGroup>
        )}
      </ScreenBody>
    </Screen>
  );
}
