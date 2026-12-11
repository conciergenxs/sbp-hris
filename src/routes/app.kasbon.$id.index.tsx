import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Banknote, CircleCheckBig, HandCoins, ReceiptText, SearchX } from "lucide-react";
import { useApi, useMutation } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { cancelCashAdvance, getCashAdvance, requestError, todayYmd } from "@/lib/api/app-requests";
import { employeeById } from "@/mocks/data/employees";
import {
  DetailRow,
  EmptyState,
  Header,
  IconTile,
  ListGroup,
  ListRow,
  PillButton,
  Screen,
  ScreenBody,
  SectionTitle,
  Skeleton,
  SkeletonCard,
  appToast,
  useDocViewer,
} from "@/components/mobile";
import { IllustratedTile } from "@/components/mobile/illustrated-icons";
import {
  ApprovalTimeline,
  ConfirmSheet,
  EXPENSE_ICON,
  FinanceStatusPill,
  HistoryGroup,
  HistoryPanel,
  LoadError,
  PhotoSheet,
  SummaryCard,
  inboxStatusOf,
  slug,
  type TimelineExtra,
} from "@/components/mobile/requests";
import { DueChip } from "@/components/mobile/requests/cash-advance";
import { caArt, daysFromToday } from "@/components/mobile/requests/cash-advance-util";

export const Route = createFileRoute("/app/kasbon/$id/")({ component: CashAdvanceDetail });

function CashAdvanceDetail() {
  const openDoc = useDocViewer();
  const { id } = Route.useParams();
  const me = useMe();
  const { t, lang } = useT();
  const f = useFmt();
  const navigate = useNavigate();
  const q = useApi(() => getCashAdvance(id), [id]);
  const [confirm, setConfirm] = useState(false);
  const [photo, setPhoto] = useState<{ name: string; url: string; type: string } | null>(null);
  const cancel = useMutation(cancelCashAdvance);
  const header = <Header title={t("screen.kasbon.id")} backTo="/app/kasbon" />;

  if (q.error && !q.data)
    return (
      <Screen header={header}>
        <ScreenBody>
          {/not found/i.test(q.error.message) ? (
            <EmptyState
              icon={SearchX}
              tone="amber"
              title={t("req.notFound")}
              body={t("req.notFoundBody")}
            />
          ) : (
            <LoadError onRetry={q.reload} />
          )}
        </ScreenBody>
      </Screen>
    );
  if (!q.data)
    return (
      <Screen header={header}>
        <ScreenBody>
          <SkeletonCard className="h-[220px]" />
          <Skeleton className="h-[120px] rounded-app-card" />
        </ScreenBody>
      </Screen>
    );

  const { advance: c, photos } = q.data;
  const days = daysFromToday(c.dueDate, todayYmd());
  const s = c.settlement;
  const extra: TimelineExtra[] =
    c.status === "Rejected" || c.status === "Cancelled"
      ? []
      : [
          {
            key: "disburse",
            icon: Banknote,
            title: c.disbursedAt
              ? t("ca.tl.disbursed", {
                  date: `${f.dayMonth(c.disbursedAt)}, ${f.time(c.disbursedAt)}`,
                })
              : t("ca.tl.disburse"),
            subtitle: c.disbursedBy
              ? employeeById(c.disbursedBy)?.fullName
              : c.status === "Approved"
                ? t("ca.tl.disburseSoon")
                : undefined,
            state: c.disbursedAt ? "done" : c.status === "Approved" ? "current" : "upcoming",
          },
          {
            key: "settle",
            icon: ReceiptText,
            title: s ? t("ca.tl.settled", { date: f.dayMonth(s.submittedAt) }) : t("ca.tl.settle"),
            subtitle: s ? undefined : t("ca.tl.settleBy", { date: f.dayMonth(c.dueDate) }),
            state: s ? "done" : c.status === "Disbursed" ? "current" : "upcoming",
          },
        ];

  const doCancel = async () => {
    try {
      await cancel.run(c.id);
      setConfirm(false);
      appToast.success(t("req.cancelled"));
      q.reload();
    } catch (e) {
      appToast.error(requestError(e, t, lang));
    }
  };

  const canSettle = c.status === "Disbursed" && c.employeeId === me.id;
  const lines = s ? s.lines : c.lines;

  return (
    <Screen
      header={header}
      footer={
        canSettle ? (
          <PillButton
            block
            icon={ReceiptText}
            onClick={() =>
              navigate({ to: "/app/kasbon/$id/pertanggungjawaban", params: { id: c.id } })
            }
          >
            {t("ca.settle")}
          </PillButton>
        ) : undefined
      }
    >
      <ScreenBody>
        <SummaryCard
          plum
          art={caArt(c.category)}
          status={<FinanceStatusPill status={c.status} />}
          eyebrow={t(`ca.cat.${slug(c.category)}`)}
          title={c.purpose}
          value={f.money(c.amount)}
          caption={
            c.destination
              ? t("ca.neededAt", { date: f.weekdayDate(c.useDate), place: c.destination })
              : t("ca.neededOn", { date: f.weekdayDate(c.useDate) })
          }
        >
          {c.status === "Disbursed" && (
            <div className="-mx-2 mt-4 flex items-center gap-3 rounded-[18px] bg-white/12 px-4 py-3">
              <DueChip days={days} />
              <span className="truncate text-[14px] text-white/75">
                {t("ca.dueOn", { date: f.dayMonth(c.dueDate) })}
              </span>
            </div>
          )}
          {s && (
            <div className="-mx-2 mt-4 rounded-[18px] bg-white/12">
              <div className="flex">
                <Figure label={t("ca.disbursed")} value={f.money(c.amount)} />
                <span aria-hidden className="my-3.5 w-px shrink-0 bg-white/18" />
                <Figure label={t("ca.spent")} value={f.money(s.actual)} />
              </div>
              <p className="flex items-start gap-2 border-t border-white/12 px-4 py-3 text-[13.5px] leading-[19px] text-white/80">
                <CircleCheckBig size={16} className="mt-px shrink-0 text-white/70" />
                {s.resolution === "Balanced"
                  ? t("ca.res.balanced")
                  : s.resolution === "Returned to company"
                    ? t("ca.res.returned", { amount: f.money(s.variance) })
                    : s.resolution === "Deduct from payroll"
                      ? t("ca.res.deduct", {
                          amount: f.money(s.variance),
                          month: f.month(s.payrollMonth ?? ""),
                        })
                      : t("ca.res.topup", {
                          amount: f.money(-s.variance),
                          month: f.month(s.payrollMonth ?? ""),
                        })}
              </p>
            </div>
          )}
        </SummaryCard>

        <HistoryPanel noFooter={!canSettle}>
          <section>
            <SectionTitle title={s ? t("ca.actualLines") : t("ca.lines")} count={lines.length} />
            <HistoryGroup>
              {lines.map((l, i) => {
                const shots = photos[i] ?? [];
                return (
                  <ListRow
                    key={i}
                    leading={
                      shots[0]?.type.startsWith("image/") ? (
                        <img
                          src={shots[0].url}
                          alt=""
                          className="h-10 w-10 rounded-[12px] object-cover"
                        />
                      ) : (
                        <IconTile icon={EXPENSE_ICON[l.type] ?? HandCoins} tone="amber" />
                      )
                    }
                    title={l.description}
                    subtitle={t(`ca.type.${slug(l.type)}`)}
                    value={<span className="font-semibold text-app-ink">{f.money(l.amount)}</span>}
                    onClick={shots[0] ? () => setPhoto(shots[0]!) : undefined}
                    chevron={false}
                  />
                );
              })}
            </HistoryGroup>
          </section>

          {s && (
            <ListGroup>
              <ListRow
                leading={<IllustratedTile name="dataChange" size={40} />}
                title={t("ca.settlementDoc")}
                subtitle={t("ca.settlementDocSub")}
                onClick={() => openDoc({ path: s.receiptPath, title: t("ca.settlementDoc") })}
              />
            </ListGroup>
          )}

          <ListGroup>
            <DetailRow label={t("req.code")} value={c.code} />
            {(c.status === "Pending" || c.status === "Approved") && (
              <DetailRow label={t("ca.dueDate")} value={f.date(c.dueDate)} />
            )}
            <DetailRow
              label={t("req.sentAt")}
              value={`${f.date(c.submittedAt)}, ${f.time(c.submittedAt)}`}
            />
          </ListGroup>

          <section>
            <SectionTitle title={t("req.status")} />
            <ApprovalTimeline
              submittedAt={c.submittedAt}
              submitterId={c.employeeId}
              steps={c.steps}
              status={inboxStatusOf(c.status)}
              extra={extra}
            />
          </section>

          {(c.status === "Pending" || c.status === "Approved") && c.employeeId === me.id && (
            <ListGroup>
              <ListRow
                icon={HandCoins}
                destructive
                title={t("req.cancelRequest")}
                onClick={() => setConfirm(true)}
                chevron={false}
              />
            </ListGroup>
          )}
        </HistoryPanel>
      </ScreenBody>
      <PhotoSheet photo={photo} onOpenChange={(o) => !o && setPhoto(null)} />
      <ConfirmSheet
        open={confirm}
        onOpenChange={setConfirm}
        icon={HandCoins}
        title={t("ca.confirmTitle", { amount: f.money(c.amount) })}
        description={t("ca.confirmBody")}
        confirmLabel={t("req.cancelRequest")}
        loading={cancel.pending}
        onConfirm={doCancel}
      />
    </Screen>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 flex-1 px-4 py-3">
      <p className="truncate text-[13px] font-semibold text-white/70">{label}</p>
      <p className="mt-0.5 truncate text-[18px] leading-6 font-[750] tracking-[-0.02em] text-white tabular-nums">
        {value}
      </p>
    </div>
  );
}
