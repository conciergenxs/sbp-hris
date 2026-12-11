import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { AlertTriangle, HandCoins, MapPin, ReceiptText } from "lucide-react";
import { useMutation } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import {
  CASH_ADVANCE_CATEGORIES,
  SETTLEMENT_DUE_DAYS,
  addDaysYmd,
  cashAdvanceApprovers,
  hasOverdueAdvance,
  requestError,
  submitCashAdvance,
  todayYmd,
  type CashAdvanceCategory,
  type ExpenseLine,
} from "@/lib/api/app-requests";
import {
  Avatar,
  DateField,
  Header,
  PillButton,
  Screen,
  ScreenBody,
  SuccessScreen,
  TextField,
  appToast,
} from "@/components/mobile";
import { IllustratedTile } from "@/components/mobile/illustrated-icons";
import {
  CA_CATEGORY_ICON,
  ChoicePills,
  LineSheet,
  Note,
  PlumCard,
  ReviewCard,
  slug,
} from "@/components/mobile/requests";
import {
  ExpenseLines,
  FlowIcon,
  FlowList,
  FormSection,
} from "@/components/mobile/requests/cash-advance";
import { caArt } from "@/components/mobile/requests/cash-advance-util";

export const Route = createFileRoute("/app/kasbon/baru")({ component: CashAdvanceForm });

function CashAdvanceForm() {
  const me = useMe();
  const { t, lang } = useT();
  const f = useFmt();
  const navigate = useNavigate();
  const today = todayYmd();
  const [category, setCategory] = useState<CashAdvanceCategory>("Operational");
  const [purpose, setPurpose] = useState("");
  const [destination, setDestination] = useState("");
  const [useDate, setUseDate] = useState<string | null>(null);
  const [lines, setLines] = useState<ExpenseLine[]>([]);
  const [editing, setEditing] = useState<number | "new" | null>(null);
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [done, setDone] = useState<{ id: string } | null>(null);
  const send = useMutation(submitCashAdvance);
  const blocked = hasOverdueAdvance(me.id);
  const approvers = cashAdvanceApprovers(me.id);
  const total = lines.reduce((s, l) => s + l.amount, 0);
  const dueDate = useDate ? addDaysYmd(useDate, SETTLEMENT_DUE_DAYS[category]) : null;

  const submit = async () => {
    const e: Record<string, string | null> = {
      purpose: purpose.trim() ? null : t("req.err.ca.purpose"),
      date: useDate ? null : t("req.err.ca.date"),
      lines: lines.some((l) => l.amount > 0) ? null : t("req.err.ca.lines"),
    };
    setErrors(e);
    if (blocked) return appToast.error(t("req.err.ca.overdue"));
    const first = (["purpose", "date", "lines"] as const).find((k) => e[k]);
    if (first) {
      document
        .getElementById(`ca-${first}`)
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    try {
      const r = await send.run({
        employeeId: me.id,
        category,
        purpose,
        destination,
        useDate: useDate!,
        lines,
      });
      setDone({ id: r.id });
    } catch (err) {
      appToast.error(requestError(err, t, lang));
    }
  };

  if (done)
    return (
      <SuccessScreen
        title={t("ca.successTitle")}
        message={t("ca.successBody", { name: approvers[0]?.fullName ?? "Finance" })}
        primary={{
          label: t("common.done"),
          onClick: () => navigate({ to: "/app/kasbon", replace: true }),
        }}
        secondary={{
          label: t("req.viewRequest"),
          onClick: () =>
            navigate({ to: "/app/kasbon/$id", params: { id: done.id }, replace: true }),
        }}
      >
        <ReviewCard
          rows={[
            { label: t("ca.purpose"), value: purpose },
            { label: t("ca.amount"), value: f.money(total) },
            { label: t("ca.useDate"), value: useDate ? f.weekdayDate(useDate) : "" },
          ]}
        />
      </SuccessScreen>
    );

  return (
    <Screen
      header={<Header title={t("screen.kasbon.baru")} backTo="/app/kasbon" />}
      footer={
        <PillButton block icon={HandCoins} loading={send.pending} onClick={submit}>
          {t("ca.request")}
        </PillButton>
      }
    >
      <ScreenBody className="gap-6">
        {blocked && (
          <Note icon={AlertTriangle} tone="danger">
            {t("req.err.ca.overdue")}
          </Note>
        )}

        {/* 1. What kind: sets the settlement deadline */}
        <FormSection label={t("ca.category")}>
          <ChoicePills
            wrap
            value={category}
            onChange={setCategory}
            options={CASH_ADVANCE_CATEGORIES.map((c) => ({
              value: c,
              label: t(`ca.cat.${slug(c)}`),
              icon: CA_CATEGORY_ICON[c],
            }))}
          />
        </FormSection>

        {/* 2. What for, and where */}
        <div id="ca-purpose" className="flex scroll-mt-24 flex-col gap-4">
          <TextField
            label={t("ca.purpose")}
            placeholder={t("ca.purposePh")}
            value={purpose}
            onChange={(e) => {
              setPurpose(e.target.value);
              if (errors.purpose) setErrors((x) => ({ ...x, purpose: null }));
            }}
            error={errors.purpose}
          />
          <TextField
            label={t("ca.destination")}
            optional
            icon={MapPin}
            placeholder={t("ca.destinationPh")}
            value={destination}
            onChange={(e) => setDestination(e.target.value)}
          />
        </div>

        {/* 3. When it is needed, with the settle-by date it gives */}
        <div id="ca-date" className="scroll-mt-24">
          <DateField
            label={t("ca.useDate")}
            value={useDate}
            onChange={(d) => {
              setUseDate(d);
              setErrors((x) => ({ ...x, date: null }));
            }}
            min={today}
            max={addDaysYmd(today, 90)}
            error={errors.date}
            hint={
              useDate
                ? t("ca.dueHint", { date: f.weekdayDate(dueDate!) })
                : t("ca.dueRule", { n: SETTLEMENT_DUE_DAYS[category] })
            }
          />
        </div>

        {/* 4. The breakdown */}
        <FormSection id="ca-lines" label={t("ca.lines")} error={errors.lines}>
          <ExpenseLines
            lines={lines}
            onEdit={(i) => setEditing(i)}
            onAdd={() => setEditing("new")}
            addLabel={t("ca.line.add")}
            invalid={!!errors.lines}
          />
        </FormSection>

        {/* 5. The amount asked for */}
        {total > 0 && (
          <FormSection label={t("req.summary")}>
            <PlumCard>
              <div className="flex items-center gap-3.5 px-5 pt-5 pb-3">
                <IllustratedTile name={caArt(category)} size={50} />
                <div className="min-w-0 flex-1">
                  <p className="text-[14px] leading-[18px] font-semibold text-white/75">
                    {t("ca.total")}
                  </p>
                  <p className="truncate text-[28px] leading-8 font-[750] tracking-[-0.04em] tabular-nums">
                    {f.money(total)}
                  </p>
                </div>
              </div>
              <p className="px-5 pb-4 text-[13px] leading-[18px] text-white/65">
                {t("ca.form.estFoot")}
              </p>
            </PlumCard>
          </FormSection>
        )}

        {/* 6. Who decides, and what happens after */}
        <FormSection label={t("ln.flow")}>
          <FlowList
            steps={[
              ...approvers.map((a, i) => ({
                lead: <Avatar employee={a} size={36} />,
                title: a.fullName,
                sub: i === approvers.length - 1 ? t("ln.role.finance") : t("ln.role.manager"),
              })),
              {
                lead: <FlowIcon icon={ReceiptText} />,
                title: t("ca.tl.settle"),
                sub: t("ca.form.settleSub"),
              },
            ]}
          />
        </FormSection>
      </ScreenBody>
      <LineSheet
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
        initial={typeof editing === "number" ? (lines[editing] ?? null) : null}
        onSave={(l) => {
          setLines((xs) =>
            typeof editing === "number" ? xs.map((x, i) => (i === editing ? l : x)) : [...xs, l],
          );
          setErrors((x) => ({ ...x, lines: null }));
        }}
        onRemove={
          typeof editing === "number"
            ? () => setLines((xs) => xs.filter((_, i) => i !== editing))
            : undefined
        }
      />
    </Screen>
  );
}
