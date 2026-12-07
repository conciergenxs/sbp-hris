import { createFileRoute } from "@tanstack/react-router";
import { useMemo } from "react";
import { BriefcaseBusiness, Building2, MapPin } from "lucide-react";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { positionOf, siteOf, todayCardSync } from "@/lib/api/app";
import { approvalLineOf, tenureOf } from "@/lib/api/app-account";
import { departmentById, entityById, levelById } from "@/mocks/data/company";
import { employeeById } from "@/mocks/data/employees";
import {
  Avatar,
  Header,
  IconTile,
  ListGroup,
  ListRow,
  Screen,
  ScreenBody,
} from "@/components/mobile";
import { FieldRow } from "@/components/mobile/account/profile";
import { valueT } from "@/components/mobile/account/text";

export const Route = createFileRoute("/app/profil/pekerjaan")({
  component: Employment,
});

function Employment() {
  const me = useMe();
  const { t } = useT();
  const f = useFmt();
  const ten = tenureOf(me);
  const manager = employeeById(me.managerId);
  const line = useMemo(() => approvalLineOf(me.id), [me.id]);
  const shift = useMemo(() => {
    const c = todayCardSync(me.id);
    return c.shift.kind === "work" ? c.shift : c.nextShift;
  }, [me.id]);
  const end = me.status === "Probation" ? me.probationEnd : me.contractEnd;
  return (
    <Screen header={<Header title={t("screen.profil.pekerjaan")} backTo="/app/akun" />}>
      <ScreenBody className="pt-3">
        <section className="rounded-app-card bg-app-surface p-5 shadow-app-card">
          <div className="flex items-start gap-3.5">
            <IconTile icon={BriefcaseBusiness} tone="blue" size="lg" />
            <div className="min-w-0 flex-1 pt-0.5">
              <p className="text-app-headline text-app-ink">{positionOf(me)}</p>
              <p className="mt-0.5 text-app-subhead text-app-ink-2">
                {departmentById(me.departmentId)?.name}
              </p>
            </div>
          </div>
          <div className="mt-4 flex flex-col gap-2 border-t border-app-line pt-4 text-[15px]">
            <p className="flex items-center gap-2.5 text-app-ink">
              <Building2 size={17} className="shrink-0 text-app-ink-3" />
              <span className="truncate">{entityById(me.entityId)?.legalName}</span>
            </p>
            <p className="flex items-center gap-2.5 text-app-ink">
              <MapPin size={17} className="shrink-0 text-app-ink-3" />
              <span className="truncate">{siteOf(me)}</span>
            </p>
          </div>
        </section>

        <ListGroup title={t("job.position")}>
          <FieldRow label={t("account.id")} value={me.employeeId} />
          <FieldRow label={t("job.level")} value={levelById(me.levelId)?.name ?? "-"} />
          <FieldRow label={t("job.grade")} value={me.grade} />
        </ListGroup>

        <ListGroup title={t("job.status")}>
          <FieldRow label={t("job.statusLabel")} value={valueT(t, "status", me.status)} />
          <FieldRow label={t("job.joined")} value={f.dateLong(me.joinDate)} />
          {end && (
            <FieldRow
              label={me.status === "Probation" ? t("job.probationEnd") : t("job.contractEnd")}
              value={f.dateLong(end)}
            />
          )}
          <FieldRow
            label={t("account.tenure")}
            value={
              ten.years
                ? t("account.tenureYm", { y: ten.years, m: ten.months })
                : t("account.tenureM", { m: ten.months })
            }
          />
        </ListGroup>

        <ListGroup title={t("job.schedule")}>
          <FieldRow label={t("job.pattern")} value={t(`val.schedule.${me.scheduleId}`)} />
          {shift && <FieldRow label={t("job.shift")} value={`${shift.start}–${shift.end}`} />}
        </ListGroup>

        {manager && (
          <ListGroup title={t("job.manager")}>
            <ListRow
              leading={<Avatar employee={manager} size={44} />}
              title={manager.fullName}
              subtitle={positionOf(manager)}
              to={`/app/org/${manager.id}`}
            />
          </ListGroup>
        )}

        {line.length > 0 && (
          <ListGroup title={t("job.approvalLine")} footer={t("job.approvalNote")}>
            {line.map((p, i) => (
              <ListRow
                key={p.id}
                leading={
                  <span className="relative">
                    <Avatar employee={p} size={44} />
                    <span className="absolute -right-1 -bottom-1 flex h-5 w-5 items-center justify-center rounded-full bg-app-plum text-[11px] font-bold text-white ring-2 ring-app-surface">
                      {i + 1}
                    </span>
                  </span>
                }
                title={p.fullName}
                subtitle={positionOf(p)}
                to={`/app/org/${p.id}`}
              />
            ))}
          </ListGroup>
        )}
      </ScreenBody>
    </Screen>
  );
}
