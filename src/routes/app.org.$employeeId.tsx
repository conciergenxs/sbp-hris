import { createFileRoute } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { Mail, MessageCircle, Phone, UserRound } from "lucide-react";
import { useT } from "@/lib/app/i18n";
import { useMe } from "@/lib/app/session";
import { useApi } from "@/lib/use-api";
import { positionOf } from "@/lib/api/app";
import { colleague, workEmailOf } from "@/lib/api/app-account";
import { departmentById } from "@/mocks/data/company";
import {
  Avatar,
  EmptyState,
  Header,
  Screen,
  ScreenBody,
  Skeleton,
  SkeletonList,
} from "@/components/mobile";
import { FieldRow } from "@/components/mobile/account/profile";
import { HistoryPanel, PlumCard } from "@/components/mobile/requests";

/**
 * A colleague's profile, as Talenta keeps it: who they are, call / email /
 * WhatsApp, and the five facts needed to reach and place them. No site or
 * other personal details.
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
  const wa = p ? p.phone.replace(/\D/g, "").replace(/^0/, "62") : "";
  return (
    <Screen header={<Header title={t("screen.org.employeeId")} backTo="/app/org/rekan-kerja" />}>
      <ScreenBody>
        {q.error ? (
          <EmptyState icon={UserRound} title={t("dir.notFound")} body={t("dir.notFoundBody")} />
        ) : !p ? (
          <>
            <Skeleton className="h-[260px] rounded-app-card" />
            <SkeletonList rows={5} />
          </>
        ) : (
          <>
            <PlumCard>
              <div className="flex flex-col items-center px-5 pt-6 pb-5 text-center">
                <Avatar employee={p} size={88} className="ring-4 ring-white/20" />
                <h1 className="mt-3.5 text-app-title2 text-white">{p.fullName}</h1>
                <p className="mt-0.5 text-app-callout text-white/75">
                  {positionOf(p)}
                  {p.id === me.id && ` · ${t("org.you")}`}
                </p>
                <div className="mt-5 flex gap-5">
                  <Action href={`tel:${p.phone}`} label={t("dir.call")}>
                    <Phone size={21} strokeWidth={2} />
                  </Action>
                  <Action href={`mailto:${workEmailOf(p)}`} label={t("org.email")}>
                    <Mail size={21} strokeWidth={2} />
                  </Action>
                  <Action href={`https://wa.me/${wa}`} label="WhatsApp" external>
                    <MessageCircle size={21} strokeWidth={2} />
                  </Action>
                </div>
              </div>
            </PlumCard>

            <HistoryPanel noFooter>
              <div className="-mx-1 divide-y divide-app-line rounded-[18px] bg-app-sunken">
                <FieldRow
                  label={t("profile.email")}
                  value={
                    <a href={`mailto:${workEmailOf(p)}`} className="break-all text-app-magenta">
                      {workEmailOf(p)}
                    </a>
                  }
                />
                <FieldRow label={t("profile.phone")} value={p.phone} />
                <FieldRow label={t("dir.employeeId")} value={p.employeeId} />
                <FieldRow label={t("job.position")} value={positionOf(p)} />
                <FieldRow
                  label={t("dir.organization")}
                  value={departmentById(p.departmentId)?.name}
                />
              </div>
            </HistoryPanel>
          </>
        )}
      </ScreenBody>
    </Screen>
  );
}

function Action({
  href,
  label,
  external,
  children,
}: {
  href: string;
  label: string;
  external?: boolean;
  children: ReactNode;
}) {
  return (
    <a
      href={href}
      aria-label={label}
      {...(external ? { target: "_blank", rel: "noreferrer" } : {})}
      className="app-press flex h-12 w-12 items-center justify-center rounded-full bg-white text-app-plum outline-none"
    >
      {children}
    </a>
  );
}
