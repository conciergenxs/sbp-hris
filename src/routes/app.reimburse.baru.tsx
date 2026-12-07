import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { ReceiptText, Store, UserRound, UsersRound } from "lucide-react";
import { useApi, useMutation } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import {
  addDaysYmd,
  benefitBalances,
  claimableFamily,
  myApprovers,
  requestError,
  submitReimbursement,
  todayYmd,
} from "@/lib/api/app-requests";
import {
  DateField,
  Header,
  PillButton,
  Screen,
  ScreenBody,
  SelectField,
  Skeleton,
  SuccessScreen,
  TextAreaField,
  TextField,
  appToast,
  type Attachment,
} from "@/components/mobile";
import {
  AmountInput,
  BENEFIT_ICON,
  ChoicePills,
  ReceiptCapture,
  ReviewCard,
} from "@/components/mobile/requests";

export const Route = createFileRoute("/app/reimburse/baru")({
  validateSearch: (s: Record<string, unknown>): { policy?: string } => ({
    policy: typeof s.policy === "string" ? s.policy : undefined,
  }),
  component: ReimburseForm,
});

function ReimburseForm() {
  const me = useMe();
  const { t, lang } = useT();
  const f = useFmt();
  const navigate = useNavigate();
  const search = Route.useSearch();
  const today = todayYmd();
  const balances = useApi(() => benefitBalances(me.id), [me.id]);
  const family = useApi(() => claimableFamily(me.id), [me.id]);

  const [photos, setPhotos] = useState<Attachment[]>([]);
  const [policyId, setPolicyId] = useState<string | null>(search.policy ?? null);
  const [amount, setAmount] = useState<number | null>(null);
  const [date, setDate] = useState<string | null>(today);
  const [merchant, setMerchant] = useState("");
  const [desc, setDesc] = useState("");
  const [forWhom, setForWhom] = useState<string>("me");
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [done, setDone] = useState<{ id: string } | null>(null);
  const send = useMutation(submitReimbursement);

  const bal = balances.data?.find((b) => b.policyId === policyId) ?? null;
  const familyOk = !!bal?.family && (family.data?.length ?? 0) > 0;
  const approvers = myApprovers(me.id);
  const relation = (r: string) => t(`re.rel.${r}`);

  const amountProblem = (): string | null => {
    if (!amount) return t("req.err.re.amount");
    if (bal?.maxPerRequest && amount > bal.maxPerRequest)
      return t("req.err.re.max", { max: bal.maxPerRequest });
    if (bal?.remaining !== null && bal?.remaining !== undefined && amount > bal.remaining)
      return t("req.err.re.balance", { left: bal.remaining });
    return null;
  };

  const submit = async () => {
    const e: Record<string, string | null> = {
      photos: photos.length ? null : t("req.err.re.receipt"),
      policy: policyId ? null : t("req.err.re.policy"),
      amount: amountProblem(),
      date: date ? null : t("req.err.re.date"),
      merchant: merchant.trim() ? null : t("req.err.re.merchant"),
      desc: desc.trim() ? null : t("req.err.re.description"),
    };
    setErrors(e);
    if (Object.values(e).some(Boolean)) {
      appToast.error(t("re.fixErrors"));
      return;
    }
    try {
      const r = await send.run({
        employeeId: me.id,
        policyId: policyId!,
        expenseDate: date!,
        amount: amount!,
        merchant,
        description: desc,
        beneficiaryId: familyOk && forWhom !== "me" ? forWhom : null,
        photos: photos.map((p) => ({ name: p.name, type: p.type, url: p.url })),
      });
      setDone({ id: r.id });
    } catch (err) {
      appToast.error(requestError(err, t, lang));
    }
  };

  if (done)
    return (
      <SuccessScreen
        title={t("re.successTitle")}
        message={t("re.successBody", { name: approvers[0]?.fullName ?? "HR" })}
        primary={{
          label: t("common.done"),
          onClick: () => navigate({ to: "/app/reimburse", replace: true }),
        }}
        secondary={{
          label: t("req.viewRequest"),
          onClick: () =>
            navigate({ to: "/app/reimburse/$id", params: { id: done.id }, replace: true }),
        }}
      >
        <ReviewCard
          rows={[
            { label: t("re.benefit"), value: t(`policy.${policyId}`) },
            { label: t("re.amount"), value: f.money(amount ?? 0) },
            { label: t("re.merchant"), value: merchant },
          ]}
        />
      </SuccessScreen>
    );

  const after =
    bal?.remaining !== null && bal?.remaining !== undefined && amount
      ? bal.remaining - amount
      : null;

  return (
    <Screen
      header={<Header title={t("screen.reimburse.baru")} backTo="/app/reimburse" />}
      footer={
        <PillButton block icon={ReceiptText} loading={send.pending} onClick={submit}>
          {t("re.submit")}
        </PillButton>
      }
    >
      <ScreenBody>
        <ReceiptCapture value={photos} onChange={setPhotos} error={errors.photos} />

        {!balances.data ? (
          <Skeleton className="h-[86px] rounded-app-field" />
        ) : (
          <SelectField
            label={t("re.benefit")}
            placeholder={t("re.pickBenefit")}
            sheetTitle={t("re.pickBenefit")}
            value={policyId}
            onChange={(v) => {
              setPolicyId(v);
              setErrors((e) => ({ ...e, policy: null, amount: null }));
              setForWhom("me");
            }}
            error={errors.policy}
            hint={
              bal
                ? bal.remaining === null
                  ? bal.maxPerRequest
                    ? t("re.maxPer", { max: f.money(bal.maxPerRequest) })
                    : t("re.noLimitHint")
                  : t("re.leftHint", { left: f.money(bal.remaining) })
                : undefined
            }
            options={balances.data.map((b) => ({
              value: b.policyId,
              label: t(`policy.${b.policyId}`),
              icon: BENEFIT_ICON[b.policyId],
              tone: "green" as const,
              hint:
                b.remaining === null
                  ? t("re.noLimit")
                  : t("re.leftHint", { left: f.money(b.remaining) }),
            }))}
          />
        )}

        <AmountInput
          label={t("re.amount")}
          value={amount}
          onChange={(n) => {
            setAmount(n);
            setErrors((e) => ({ ...e, amount: null }));
          }}
          error={errors.amount}
          hint={
            after !== null
              ? after >= 0
                ? t("re.leftAfter", { left: f.money(after) })
                : t("req.err.re.balance", { left: bal?.remaining ?? 0 })
              : null
          }
        />

        {familyOk && (
          <div className="flex flex-col gap-2">
            <p className="px-1 text-[15px] font-semibold text-app-ink">{t("re.forWhom")}</p>
            <ChoicePills
              wrap
              value={forWhom}
              onChange={setForWhom}
              options={[
                { value: "me", label: t("re.me"), icon: UserRound },
                ...(family.data ?? []).map((m) => ({
                  value: m.id,
                  label: `${m.name.split(" ")[0]} (${relation(m.relation).toLowerCase()})`,
                  icon: UsersRound,
                })),
              ]}
            />
            <p className="px-1 text-app-footnote text-app-ink-2">{t("re.familyHint")}</p>
          </div>
        )}

        <DateField
          label={t("re.date")}
          value={date}
          onChange={(d) => {
            setDate(d);
            setErrors((e) => ({ ...e, date: null }));
          }}
          min={addDaysYmd(today, -90)}
          max={today}
          error={errors.date}
        />
        <TextField
          label={t("re.merchant")}
          icon={Store}
          placeholder={t("re.merchantPh")}
          value={merchant}
          onChange={(e) => setMerchant(e.target.value)}
          error={errors.merchant}
          autoComplete="off"
        />
        <TextAreaField
          label={t("re.description")}
          placeholder={t("re.descriptionPh")}
          value={desc}
          onChange={(e) => setDesc(e.target.value)}
          error={errors.desc}
        />
      </ScreenBody>
    </Screen>
  );
}
