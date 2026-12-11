import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Pencil, Plus, ReceiptText, Trash2, UserRound, UsersRound } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useApi, useMutation } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import {
  REIMBURSE_ITEMS,
  addDaysYmd,
  benefitBalances,
  claimableFamily,
  myApprovers,
  requestError,
  submitReimbursement,
  todayYmd,
} from "@/lib/api/app-requests";
import {
  BottomSheet,
  DateField,
  Header,
  PillButton,
  Screen,
  ScreenBody,
  SelectField,
  Skeleton,
  SuccessScreen,
  TextAreaField,
  appToast,
  type Attachment,
} from "@/components/mobile";
import { IllustratedTile } from "@/components/mobile/illustrated-icons";
import {
  AmountInput,
  BENEFIT_ICON,
  ChoicePills,
  ReceiptCapture,
  ReviewCard,
  benefitArt,
} from "@/components/mobile/requests";

export const Route = createFileRoute("/app/reimburse/baru")({
  validateSearch: (s: Record<string, unknown>): { policy?: string } => ({
    policy: typeof s.policy === "string" ? s.policy : undefined,
  }),
  component: ReimburseForm,
});

interface Item {
  benefit: string;
  /** "me" or a family member id. */
  forWhom: string;
  amount: number;
}

/**
 * Request reimbursement, in Talenta's order: the benefit (and what's left
 * of it), the transaction date, the receipts, a description, then one or
 * more items (benefit, who it was for, amount) adding up to the total.
 */
function ReimburseForm() {
  const me = useMe();
  const { t, lang } = useT();
  const f = useFmt();
  const navigate = useNavigate();
  const search = Route.useSearch();
  const today = todayYmd();
  const balances = useApi(() => benefitBalances(me.id), [me.id]);
  const family = useApi(() => claimableFamily(me.id), [me.id]);

  const [policyId, setPolicyId] = useState<string | null>(search.policy ?? null);
  const [date, setDate] = useState<string | null>(today);
  const [photos, setPhotos] = useState<Attachment[]>([]);
  const [desc, setDesc] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  // Which item the sheet edits (null = a new one); `n` remounts it per opening.
  const [sheet, setSheet] = useState<{ index: number | null; n: number }>({ index: null, n: 0 });
  const [sheetOpen, setSheetOpen] = useState(false);
  const openSheet = (index: number | null) => {
    setSheet((s) => ({ index, n: s.n + 1 }));
    setSheetOpen(true);
  };
  const editing = sheet.index;
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [done, setDone] = useState<{ id: string } | null>(null);
  const send = useMutation(submitReimbursement);

  const bal = balances.data?.find((b) => b.policyId === policyId) ?? null;
  const familyOk = !!bal?.family && (family.data?.length ?? 0) > 0;
  const approvers = myApprovers(me.id);
  const total = items.reduce((s, i) => s + i.amount, 0);
  const after = bal?.remaining != null ? bal.remaining - total : null;
  const whoName = (id: string) => {
    if (id === "me") return t("re.me");
    const m = family.data?.find((x) => x.id === id);
    return m ? `${m.name.split(" ")[0]} (${t(`re.rel.${m.relation}`).toLowerCase()})` : "";
  };

  const totalProblem = (): string | null => {
    if (!items.length) return t("req.err.re.items");
    if (bal?.maxPerRequest && total > bal.maxPerRequest)
      return t("req.err.re.max", { max: bal.maxPerRequest });
    if (after !== null && after < 0) return t("req.err.re.balance", { left: bal?.remaining ?? 0 });
    return null;
  };

  const submit = async () => {
    const e: Record<string, string | null> = {
      policy: policyId ? null : t("req.err.re.policy"),
      date: date ? null : t("req.err.re.date"),
      photos: photos.length ? null : t("req.err.re.receipt"),
      items: policyId ? totalProblem() : null,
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
        description: desc,
        items: items.map((i) => ({
          benefit: i.benefit,
          beneficiaryId: i.forWhom === "me" ? null : i.forWhom,
          amount: i.amount,
        })),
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
            { label: t("re.items"), value: t("re.itemsCount", { n: items.length }) },
            { label: t("re.total"), value: f.money(total) },
          ]}
        />
      </SuccessScreen>
    );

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
              setItems([]);
              setErrors((e) => ({ ...e, policy: null, items: null }));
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
              leading: <IllustratedTile name={benefitArt(b.policyId)} size={40} />,
              hint:
                b.remaining === null
                  ? t("re.noLimit")
                  : t("re.leftHint", { left: f.money(b.remaining) }),
            }))}
          />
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

        <div className="flex flex-col gap-2">
          <p className="px-1 text-[15px] font-semibold text-app-ink">{t("re.attachment")}</p>
          <ReceiptCapture value={photos} onChange={setPhotos} error={errors.photos} />
        </div>

        <TextAreaField
          label={t("re.descOptional")}
          placeholder={t("re.descriptionPh")}
          value={desc}
          onChange={(e) => setDesc(e.target.value)}
        />

        {/* Items: what was paid for, by whom, how much. */}
        <section className="flex flex-col gap-2">
          <p className="px-1 text-[15px] font-semibold text-app-ink">{t("re.items")}</p>
          <div
            className={cn(
              "overflow-hidden rounded-app-card bg-app-surface shadow-app-card",
              errors.items && "ring-2 ring-app-danger/60",
            )}
          >
            {items.length === 0 ? (
              <p className="px-4 pt-4 text-app-subhead text-app-ink-2">{t("re.itemsEmpty")}</p>
            ) : (
              items.map((i, n) => (
                <div
                  key={n}
                  className="flex min-h-[64px] items-center gap-3 border-b border-app-line px-4 py-2.5"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15.5px] font-semibold text-app-ink">
                      {t(`re.item.${i.benefit}`)}
                    </p>
                    {familyOk && (
                      <p className="truncate text-app-subhead text-app-ink-2">
                        {i.forWhom === "me"
                          ? t("re.itemForMe")
                          : t("re.itemFor", { name: whoName(i.forWhom) })}
                      </p>
                    )}
                  </div>
                  <span className="shrink-0 text-[15.5px] font-bold text-app-ink tabular-nums">
                    {f.money(i.amount)}
                  </span>
                  <button
                    type="button"
                    aria-label={t("re.editItem")}
                    onClick={() => openSheet(n)}
                    className="app-press -mr-1.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-app-ink-2 outline-none"
                  >
                    <Pencil size={17} />
                  </button>
                </div>
              ))
            )}
            <div className="p-3">
              <button
                type="button"
                onClick={() => {
                  if (!policyId) {
                    setErrors((e) => ({ ...e, policy: t("re.pickFirst") }));
                    return;
                  }
                  openSheet(null);
                }}
                className="app-press flex h-11 w-full items-center justify-center gap-2 rounded-full bg-app-sunken text-[15px] font-semibold text-app-magenta outline-none"
              >
                <Plus size={18} strokeWidth={2.4} />
                {t("re.addItem")}
              </button>
            </div>
            {items.length > 0 && (
              <div className="flex items-center justify-between border-t border-app-line bg-app-sunken/50 px-4 py-3.5">
                <span className="text-[15px] font-semibold text-app-ink">{t("re.total")}</span>
                <span className="text-[20px] font-[750] tracking-[-0.02em] text-app-ink tabular-nums">
                  {f.money(total)}
                </span>
              </div>
            )}
          </div>
          {errors.items ? (
            <p role="alert" className="px-1 text-app-footnote font-medium text-app-danger">
              {errors.items}
            </p>
          ) : (
            after !== null &&
            items.length > 0 && (
              <p
                className={cn(
                  "px-1 text-app-footnote",
                  after < 0 ? "font-medium text-app-danger" : "text-app-ink-2",
                )}
              >
                {after >= 0
                  ? t("re.leftAfter", { left: f.money(after) })
                  : t("req.err.re.balance", { left: bal?.remaining ?? 0 })}
              </p>
            )
          )}
        </section>
      </ScreenBody>

      {policyId && (
        <ItemSheet
          key={sheet.n}
          open={sheetOpen}
          onOpenChange={setSheetOpen}
          policyId={policyId}
          initial={typeof editing === "number" ? items[editing] : undefined}
          people={
            familyOk
              ? [
                  { value: "me", label: t("re.me"), icon: UserRound },
                  ...(family.data ?? []).map((m) => ({
                    value: m.id,
                    label: whoName(m.id),
                    icon: UsersRound,
                  })),
                ]
              : null
          }
          onSave={(it) => {
            setItems((list) =>
              typeof editing === "number"
                ? list.map((x, n) => (n === editing ? it : x))
                : [...list, it],
            );
            setErrors((e) => ({ ...e, items: null }));
            setSheetOpen(false);
          }}
          onRemove={
            typeof editing === "number"
              ? () => {
                  setItems((list) => list.filter((_, n) => n !== editing));
                  setSheetOpen(false);
                }
              : undefined
          }
        />
      )}
    </Screen>
  );
}

/** Add or edit one item: the benefit, who it was for, the amount. */
function ItemSheet({
  open,
  onOpenChange,
  policyId,
  initial,
  people,
  onSave,
  onRemove,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  policyId: string;
  initial?: Item;
  people: { value: string; label: string; icon: typeof UserRound }[] | null;
  onSave: (i: Item) => void;
  onRemove?: () => void;
}) {
  const { t } = useT();
  const choices = REIMBURSE_ITEMS[policyId] ?? [];
  const [benefit, setBenefit] = useState<string | null>(
    initial?.benefit ?? choices[0]?.key ?? null,
  );
  const [forWhom, setForWhom] = useState(initial?.forWhom ?? "me");
  const [amount, setAmount] = useState<number | null>(initial?.amount ?? null);
  const [error, setError] = useState<string | null>(null);

  return (
    <BottomSheet
      open={open}
      onOpenChange={onOpenChange}
      title={initial ? t("re.editItem") : t("re.addItem")}
      footer={
        <div className="flex gap-2">
          {onRemove && (
            <PillButton variant="secondary" icon={Trash2} className="flex-1" onClick={onRemove}>
              {t("re.itemRemove")}
            </PillButton>
          )}
          <PillButton
            className="flex-1"
            onClick={() => {
              if (!benefit || !amount) {
                setError(t("req.err.re.amount"));
                return;
              }
              onSave({ benefit, forWhom, amount });
            }}
          >
            {t("re.itemSave")}
          </PillButton>
        </div>
      }
    >
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <p className="px-1 text-[15px] font-semibold text-app-ink">{t("re.itemBenefit")}</p>
          <ChoicePills
            wrap
            value={benefit}
            onChange={setBenefit}
            options={choices.map((c) => ({ value: c.key, label: t(`re.item.${c.key}`) }))}
          />
        </div>
        {people && (
          <div className="flex flex-col gap-2">
            <p className="px-1 text-[15px] font-semibold text-app-ink">{t("re.forWhom")}</p>
            <ChoicePills wrap value={forWhom} onChange={setForWhom} options={people} />
          </div>
        )}
        <AmountInput
          label={t("re.itemAmount")}
          value={amount}
          onChange={(n) => {
            setAmount(n);
            setError(null);
          }}
          error={error}
        />
      </div>
    </BottomSheet>
  );
}
