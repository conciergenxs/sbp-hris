import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Banknote, FileText, ReceiptText, SearchX, Wallet } from "lucide-react";
import { useApi, useMutation } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { cancelReimbursement, getReimbursement, requestError } from "@/lib/api/app-requests";
import {
  DetailRow,
  EmptyState,
  Header,
  ListGroup,
  ListRow,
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
  BENEFIT_ICON,
  ConfirmSheet,
  FinanceStatusPill,
  LoadError,
  PhotoSheet,
  SummaryCard,
  inboxStatusOf,
  type TimelineExtra,
} from "@/components/mobile/requests";

export const Route = createFileRoute("/app/reimburse/$id")({ component: ReimburseDetail });

function ReimburseDetail() {
  const openDoc = useDocViewer();
  const { id } = Route.useParams();
  const me = useMe();
  const { t, lang } = useT();
  const f = useFmt();
  const q = useApi(() => getReimbursement(id), [id]);
  const [confirm, setConfirm] = useState(false);
  const [photo, setPhoto] = useState<{ name: string; url: string; type: string } | null>(null);
  const cancel = useMutation(cancelReimbursement);
  const header = <Header title={t("screen.reimburse.id")} backTo="/app/reimburse" />;

  if (q.error && !q.data)
    return (
      <Screen header={header}>
        <ScreenBody>
          {/not found/i.test(q.error.message) ? (
            <EmptyState
              icon={SearchX}
              tone="green"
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
          <Skeleton className="h-[160px] rounded-app-card" />
        </ScreenBody>
      </Screen>
    );

  const { request: r, photos, beneficiary, description } = q.data;
  const status = inboxStatusOf(r.status);
  const extra: TimelineExtra[] =
    r.status === "Rejected" || r.status === "Cancelled"
      ? []
      : [
          {
            key: "payroll",
            icon: r.status === "Paid" ? Banknote : Wallet,
            title:
              r.status === "Paid"
                ? t("re.tl.paid", { month: f.month(r.payrollMonth ?? "") })
                : r.payrollMonth
                  ? t("re.tl.inPayroll", { month: f.month(r.payrollMonth) })
                  : t("re.tl.payroll"),
            subtitle: r.status === "Paid" ? t("re.tl.paidSub") : t("re.tl.payrollSub"),
            state: r.status === "Paid" ? "done" : r.status === "Approved" ? "current" : "upcoming",
          },
        ];

  const doCancel = async () => {
    try {
      await cancel.run(r.id);
      setConfirm(false);
      appToast.success(t("req.cancelled"));
      q.reload();
    } catch (e) {
      appToast.error(requestError(e, t, lang));
    }
  };

  return (
    <Screen header={header}>
      <ScreenBody>
        <SummaryCard
          icon={BENEFIT_ICON[r.policyId] ?? ReceiptText}
          tone="green"
          status={<FinanceStatusPill status={r.status} />}
          eyebrow={t(`policy.${r.policyId}`)}
          title={r.receipts[0]?.merchant ?? ""}
          value={f.money(r.amount)}
          caption={t("re.expenseOn", { date: f.weekdayDate(r.expenseDate) })}
        />

        <ListGroup>
          <DetailRow
            label={t("re.description")}
            value={<span className="font-medium">{description}</span>}
          />
          {beneficiary && (
            <DetailRow
              label={t("re.forWhom")}
              value={`${beneficiary.name} (${t(`re.rel.${beneficiary.relation}`).toLowerCase()})`}
            />
          )}
          <DetailRow label={t("req.code")} value={r.code} />
          <DetailRow
            label={t("req.sentAt")}
            value={`${f.date(r.submittedAt)}, ${f.time(r.submittedAt)}`}
          />
        </ListGroup>

        <ListGroup title={t("re.receipts")}>
          {photos.length
            ? photos.map((p, i) => (
                <ListRow
                  key={i}
                  leading={
                    p.type.startsWith("image/") ? (
                      <img src={p.url} alt="" className="h-10 w-10 rounded-[12px] object-cover" />
                    ) : undefined
                  }
                  icon={FileText}
                  tone="green"
                  title={t("re.receiptN", { n: i + 1 })}
                  subtitle={p.name}
                  onClick={() => setPhoto(p)}
                />
              ))
            : r.receipts.map((rc, i) => (
                <ListRow
                  key={rc.path}
                  icon={FileText}
                  tone="green"
                  title={t("re.receiptN", { n: i + 1 })}
                  subtitle={`${rc.merchant}, ${f.money(rc.amount)}`}
                  onClick={() => openDoc({ path: rc.path, title: t("re.receiptN", { n: i + 1 }) })}
                />
              ))}
        </ListGroup>

        <section>
          <SectionTitle title={t("req.status")} />
          <ApprovalTimeline
            submittedAt={r.submittedAt}
            submitterId={r.employeeId}
            steps={r.steps}
            status={status}
            extra={extra}
          />
        </section>

        {r.status === "Pending" && r.employeeId === me.id && (
          <ListGroup>
            <ListRow
              icon={ReceiptText}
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
        icon={ReceiptText}
        title={t("re.confirmTitle", { amount: f.money(r.amount) })}
        description={t("re.confirmBody")}
        confirmLabel={t("req.cancelRequest")}
        loading={cancel.pending}
        onConfirm={doCancel}
      />
    </Screen>
  );
}
