import { createFileRoute } from "@tanstack/react-router";
import {
  BookOpenCheck,
  CircleCheck,
  FileText,
  FileWarning,
  Hourglass,
  Send,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { EFFECT_ICON } from "@/components/employees/reprimand-effects";
import { cn } from "@/lib/app/cn";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { useApi, useMutation } from "@/lib/use-api";
import { acknowledgeReprimand, getMyReprimand, type MyReprimand } from "@/lib/api/app-account";
import { employeeById } from "@/mocks/data/employees";
import { parseYmd, today } from "@/mocks/dates";
import {
  Avatar,
  DetailRow,
  Header,
  IconTile,
  ListGroup,
  ListRow,
  PillButton,
  Screen,
  ScreenBody,
  SkeletonCard,
  SkeletonList,
  appToast,
} from "@/components/mobile";
import { useDocViewer } from "@/components/mobile/doc-context";
import { LoadError, Note, SpStatus } from "@/components/mobile/account/bits";
import { tOr } from "@/components/mobile/account/text";

const SEEDED_TYPES = ["Verbal warning", "SP1", "SP2", "SP3"];

export const Route = createFileRoute("/app/akun/surat-peringatan/$id")({
  component: () => <ReprimandDetail />,
});

function ReprimandDetail() {
  const { id } = Route.useParams();
  const me = useMe();
  const { t } = useT();
  const q = useApi(() => getMyReprimand(me.id, id), [me.id, id]);
  const ack = useMutation(acknowledgeReprimand);
  const r = q.data;
  const canAck = r && r.status === "Active" && !r.acknowledgedAt;
  return (
    <Screen
      header={
        <Header title={t("screen.akun.surat-peringatan.id")} backTo="/app/akun/surat-peringatan" />
      }
      footer={
        canAck && (
          <PillButton
            block
            icon={BookOpenCheck}
            loading={ack.pending}
            onClick={async () => {
              try {
                await ack.run(me.id, r.id);
                appToast.success(t("sp.ackDone"));
              } catch {
                appToast.error(t("common.loadFailed"));
              }
            }}
          >
            {t("sp.ack")}
          </PillButton>
        )
      }
    >
      <ScreenBody className="pt-3">
        {q.error ? (
          <LoadError onRetry={q.reload} />
        ) : !r ? (
          <>
            <SkeletonCard className="h-[220px]" />
            <SkeletonList rows={4} />
          </>
        ) : (
          <Body r={r} />
        )}
      </ScreenBody>
    </Screen>
  );
}

function Body({ r }: { r: MyReprimand }) {
  const { t } = useT();
  const f = useFmt();
  const open = useDocViewer();
  const issuer = employeeById(r.issuedById);
  const total = Math.max(
    1,
    (parseYmd(r.endDate).getTime() - parseYmd(r.effectiveDate).getTime()) / 86_400_000,
  );
  const left = Math.max(
    0,
    Math.round((parseYmd(r.endDate).getTime() - today().getTime()) / 86_400_000),
  );
  const pct = r.status === "Active" ? Math.min(1, 1 - left / total) : 1;
  return (
    <>
      <section className="rounded-app-card bg-app-surface p-5 text-center shadow-app-card">
        <IconTile
          icon={FileWarning}
          tone={r.status === "Active" ? "rose" : "slate"}
          size="xl"
          className="mx-auto"
        />
        <h1 className="mt-4 text-app-title2 text-app-ink">
          {SEEDED_TYPES.includes(r.type) ? t(`sp.type.${r.type}`) : r.type}
        </h1>
        <p className="mt-1 text-app-subhead text-app-ink-2 tabular-nums">{r.number}</p>
        <div className="mt-3 flex justify-center">
          <SpStatus status={r.status} />
        </div>
        {r.status !== "Cancelled" && (
          <div className="mt-5 text-left">
            <div className="h-2 overflow-hidden rounded-full bg-app-sunken">
              <span
                className={cn(
                  "block h-full rounded-full",
                  r.status === "Active" ? "bg-app-danger" : "bg-app-ink-3",
                )}
                style={{ width: `${pct * 100}%` }}
              />
            </div>
            <div className="mt-2 flex justify-between text-app-footnote text-app-ink-2 tabular-nums">
              <span>{f.date(r.effectiveDate)}</span>
              <span className="font-semibold text-app-ink">
                {r.status === "Active" ? t("sp.daysLeft", { n: left }) : t("sp.ended")}
              </span>
              <span>{f.date(r.endDate)}</span>
            </div>
          </div>
        )}
      </section>

      {r.status === "Cancelled" && r.cancelledReason && (
        <Note tone="info">
          {t("sp.cancelledNote")} <span className="text-app-ink-2">{r.cancelledReason}</span>
        </Note>
      )}

      <section>
        <h2 className="mb-3 px-1 text-app-title3 text-app-ink">{t("sp.reason")}</h2>
        <div className="rounded-app-card bg-app-surface p-5 shadow-app-card">
          <p className="text-app-body font-semibold text-app-ink">
            {tOr(t, `sp.text.${r.reason}`, r.reason)}
          </p>
          {r.notes && (
            <p className="mt-2 text-app-callout text-app-ink-2">
              {tOr(t, `sp.text.${r.notes}`, r.notes)}
            </p>
          )}
        </div>
      </section>

      {r.status !== "Cancelled" && (
        <section>
          <h2 className="mb-3 px-1 text-app-title3 text-app-ink">{t("sp.effects")}</h2>
          <div className="flex flex-col gap-3.5 rounded-app-card bg-app-surface p-5 shadow-app-card">
            {r.effects.length ? (
              r.effects.map((k) => {
                const Icon = EFFECT_ICON[k];
                return (
                  <div key={k} className="flex gap-3">
                    <Icon className="mt-0.5 h-[18px] w-[18px] shrink-0 text-app-danger" />
                    <p className="text-app-callout text-app-ink">{t(`sp.effect.${k}`)}</p>
                  </div>
                );
              })
            ) : (
              <p className="text-app-callout text-app-ink-2">{t("sp.effectsNone")}</p>
            )}
            {r.next && (
              <div className="flex gap-3">
                <ShieldAlert className="mt-0.5 h-[18px] w-[18px] shrink-0 text-app-warning" />
                <p className="text-app-callout text-app-ink">
                  {r.next === "end"
                    ? t("sp.nextEnd")
                    : t("sp.next", {
                        name: SEEDED_TYPES.includes(r.next) ? t(`sp.type.${r.next}`) : r.next,
                      })}
                </p>
              </div>
            )}
            <div className="flex gap-3 border-t border-app-line pt-3.5">
              <ShieldCheck className="mt-0.5 h-[18px] w-[18px] shrink-0 text-app-success" />
              <p className="text-app-footnote text-app-ink-2">{t("sp.never")}</p>
            </div>
          </div>
        </section>
      )}

      <ListGroup title={t("sp.details")}>
        <DetailRow label={t("sp.number")} value={r.number} />
        <DetailRow label={t("sp.validFrom")} value={f.dateLong(r.effectiveDate)} />
        <DetailRow label={t("sp.validTo")} value={f.dateLong(r.endDate)} />
        <DetailRow label={t("sp.issuedBy")} value={issuer?.fullName ?? "-"} />
      </ListGroup>

      <ListGroup>
        <ListRow
          icon={FileText}
          tone="rose"
          title={t("sp.letter")}
          subtitle="PDF"
          onClick={() =>
            open({
              path: r.letterPath,
              title: SEEDED_TYPES.includes(r.type) ? t(`sp.type.${r.type}`) : r.type,
              meta: r.number,
              fileName: `${r.type.replace(/\s/g, "-")}-${r.number.replace(/\//g, "-")}.pdf`,
            })
          }
        />
      </ListGroup>

      <section>
        <h2 className="mb-3 px-1 text-app-title3 text-app-ink">{t("sp.activity")}</h2>
        <ol className="flex flex-col gap-0 rounded-app-card bg-app-surface p-5 shadow-app-card">
          <Step
            icon={Send}
            done
            title={t("sp.step.issued", { name: issuer?.firstName ?? "HR" })}
            time={f.dateLong(r.issuedAt)}
            person={issuer}
          />
          <Step
            icon={r.acknowledgedAt ? CircleCheck : Hourglass}
            done={!!r.acknowledgedAt}
            live={!r.acknowledgedAt && r.status === "Active"}
            title={r.acknowledgedAt ? t("sp.step.read") : t("sp.step.unread")}
            time={r.acknowledgedAt ? f.dateLong(r.acknowledgedAt) : undefined}
          />
          <Step
            icon={CircleCheck}
            done={r.status !== "Active"}
            last
            title={
              r.status === "Cancelled"
                ? t("sp.step.cancelled")
                : r.status === "Expired"
                  ? t("sp.step.expired")
                  : t("sp.step.expires")
            }
            time={f.dateLong(r.endDate)}
          />
        </ol>
      </section>
    </>
  );
}

function Step({
  icon: Icon,
  title,
  time,
  done,
  live,
  last,
  person,
}: {
  icon: typeof Send;
  title: string;
  time?: string;
  done?: boolean;
  live?: boolean;
  last?: boolean;
  person?: Parameters<typeof Avatar>[0]["employee"] | null;
}) {
  return (
    <li className="relative flex gap-3.5 pb-5 last:pb-0">
      {!last && (
        <span
          aria-hidden
          className="absolute top-10 bottom-1 left-[19px] w-0.5 rounded-full bg-app-line"
        />
      )}
      {person ? (
        <Avatar employee={person} size={40} />
      ) : (
        <span
          className={cn(
            "relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full",
            done ? "bg-app-success-tint text-app-success" : "bg-app-sunken text-app-ink-3",
            live && "bg-app-warning-tint text-app-warning",
          )}
        >
          <Icon size={18} strokeWidth={2.2} />
        </span>
      )}
      <div className="min-w-0 flex-1 pt-1">
        <p className="text-[15px] leading-5 font-semibold text-app-ink">{title}</p>
        {time && <p className="mt-0.5 text-app-footnote text-app-ink-2">{time}</p>}
      </div>
    </li>
  );
}
