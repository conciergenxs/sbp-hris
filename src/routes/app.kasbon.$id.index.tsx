import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import {
  AlertTriangle,
  Banknote,
  Check,
  CircleCheckBig,
  HandCoins,
  ReceiptText,
  SearchX,
  X,
} from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useApi, useMutation } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import {
  cancelCashAdvance,
  getCashAdvance,
  requestError,
  todayYmd,
  type CashAdvanceRow,
} from "@/lib/api/app-requests";
import { parseYmd } from "@/mocks/dates";
import { employeeById } from "@/mocks/data/employees";
import {
  DetailRow,
  EmptyState,
  Header,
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
import {
  ApprovalTimeline,
  CA_CATEGORY_ICON,
  ConfirmSheet,
  EXPENSE_ICON,
  FinanceStatusPill,
  LoadError,
  Note,
  PhotoSheet,
  SummaryCard,
  inboxStatusOf,
  slug,
  type TimelineExtra,
} from "@/components/mobile/requests";
import { IconTile } from "@/components/mobile";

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
  const days = Math.round(
    (parseYmd(c.dueDate).getTime() - parseYmd(todayYmd()).getTime()) / 86_400_000,
  );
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

  return (
    <Screen
      header={header}
      footer={
        c.status === "Disbursed" && c.employeeId === me.id ? (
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
          icon={CA_CATEGORY_ICON[c.category] ?? HandCoins}
          tone="amber"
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
          <Tracker c={c} />
        </SummaryCard>

        {c.status === "Disbursed" && (
          <Note icon={AlertTriangle} tone={days < 0 ? "danger" : days <= 2 ? "warning" : "info"}>
            {days < 0
              ? t("ca.noteOverdue", { date: f.weekdayDate(c.dueDate), n: -days })
              : t("ca.noteDue", { date: f.weekdayDate(c.dueDate), n: days })}
          </Note>
        )}

        {s && (
          <section>
            <SectionTitle title={t("ca.settlement")} />
            <div className="rounded-app-card bg-app-surface p-5 shadow-app-card">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <p className="text-app-footnote text-app-ink-2">{t("ca.disbursed")}</p>
                  <p className="text-[17px] font-bold text-app-ink tabular-nums">
                    {f.money(c.amount)}
                  </p>
                </div>
                <div>
                  <p className="text-app-footnote text-app-ink-2">{t("ca.spent")}</p>
                  <p className="text-[17px] font-bold text-app-ink tabular-nums">
                    {f.money(s.actual)}
                  </p>
                </div>
              </div>
              <div className="mt-4 flex items-center gap-3 rounded-[16px] bg-app-sunken px-4 py-3">
                <CircleCheckBig size={20} className="shrink-0 text-app-success" />
                <p className="text-app-subhead font-medium text-app-ink">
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
            </div>
          </section>
        )}

        <ListGroup title={s ? t("ca.actualLines") : t("ca.lines")}>
          {(s ? s.lines : c.lines).map((l, i) => {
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
        </ListGroup>
        {s && (
          <ListGroup>
            <ListRow
              icon={ReceiptText}
              tone="amber"
              title={t("ca.settlementDoc")}
              subtitle={t("ca.settlementDocSub")}
              onClick={() => openDoc({ path: s.receiptPath, title: t("ca.settlementDoc") })}
            />
          </ListGroup>
        )}

        <ListGroup>
          <DetailRow label={t("req.code")} value={c.code} />
          <DetailRow label={t("ca.dueDate")} value={f.date(c.dueDate)} />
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

/** Menunggu → Disetujui → Dicairkan → Selesai, as four dots on a rail. */
function Tracker({ c }: { c: CashAdvanceRow }) {
  const { t } = useT();
  const stopped = c.status === "Rejected" || c.status === "Cancelled";
  const reached = { Pending: 0, Approved: 1, Disbursed: 2, Settled: 3, Rejected: 0, Cancelled: 0 }[
    c.status
  ];
  const steps = [t("ca.tr.sent"), t("ca.tr.approved"), t("ca.tr.disbursed"), t("ca.tr.settled")];
  return (
    <div className="mt-5 border-t border-app-line pt-5">
      <div className="relative grid grid-cols-4">
        <span className="absolute top-[13px] right-[12.5%] left-[12.5%] h-[3px] rounded-full bg-app-sunken" />
        <span
          className={cn(
            "absolute top-[13px] left-[12.5%] h-[3px] rounded-full transition-[width] duration-700 ease-app-out",
            stopped ? "bg-app-ink-3" : "bg-app-success",
          )}
          style={{ width: `${(reached / 3) * 75}%` }}
        />
        {steps.map((label, i) => {
          const done = i < reached || (i === reached && c.status === "Settled");
          const current = i === reached && !done;
          return (
            <div key={label} className="relative flex flex-col items-center text-center">
              <span
                className={cn(
                  "flex h-7 w-7 items-center justify-center rounded-full ring-4 ring-app-surface",
                  stopped && i === reached
                    ? "bg-app-sunken text-app-ink-2"
                    : done
                      ? "bg-app-success text-white"
                      : current
                        ? "bg-app-warning-tint text-app-warning"
                        : "bg-app-sunken text-app-ink-3",
                )}
              >
                {stopped && i === reached ? (
                  <X size={14} strokeWidth={3} />
                ) : done ? (
                  <Check size={14} strokeWidth={3} />
                ) : (
                  <span
                    className={cn(
                      "h-2 w-2 rounded-full",
                      current ? "bg-app-warning" : "bg-app-ink-3/50",
                    )}
                  />
                )}
              </span>
              <span
                className={cn(
                  "mt-2 text-[13px] leading-4 font-semibold",
                  done || current ? "text-app-ink" : "text-app-ink-3",
                )}
              >
                {stopped && i === reached ? t(`status.${c.status.toLowerCase()}`) : label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
