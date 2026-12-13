/**
 * Expense lines for cash advances: the add/edit sheet (type, description,
 * amount) and the list card with a running total.
 */
import { useEffect, useState, type ReactNode } from "react";
import { Plus, Trash2 } from "lucide-react";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { EXPENSE_LINE_TYPES, type ExpenseLine } from "@/lib/api/app-requests";
import { BottomSheet } from "@/components/mobile/bottom-sheet";
import { MoneyField, TextField } from "@/components/mobile/fields";
import { PillButton } from "@/components/mobile/pill-button";
import { IconTile } from "@/components/mobile/icon-tile";
import { ChoicePills } from "@/components/mobile/requests/parts";
import { EXPENSE_ICON, slug } from "@/components/mobile/requests/meta";

export function LineSheet({
  open,
  onOpenChange,
  initial,
  onSave,
  onRemove,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  initial: ExpenseLine | null;
  onSave: (l: ExpenseLine) => void;
  onRemove?: () => void;
}) {
  const { t } = useT();
  const [type, setType] = useState<string>(EXPENSE_LINE_TYPES[0]);
  const [desc, setDesc] = useState("");
  const [amount, setAmount] = useState<number | null>(null);
  const [err, setErr] = useState<Record<string, string | null>>({});

  useEffect(() => {
    if (!open) return;
    setType(initial?.type ?? EXPENSE_LINE_TYPES[0]);
    setDesc(initial?.description ?? "");
    setAmount(initial?.amount ?? null);
    setErr({});
  }, [open, initial]);

  const save = () => {
    const e = {
      desc: desc.trim() ? null : t("ca.line.descErr"),
      amount: amount && amount > 0 ? null : t("ca.line.amountErr"),
    };
    setErr(e);
    if (e.desc || e.amount) return;
    onSave({ type, description: desc.trim(), amount: amount! });
    onOpenChange(false);
  };

  return (
    <BottomSheet
      open={open}
      onOpenChange={onOpenChange}
      title={initial ? t("ca.line.edit") : t("ca.line.add")}
      footer={
        <div className="flex flex-col gap-2">
          <PillButton block onClick={save}>
            {t("common.save")}
          </PillButton>
          {onRemove && (
            <PillButton
              block
              variant="secondary"
              icon={Trash2}
              className="text-app-danger ring-app-danger/40 active:bg-app-danger-tint"
              onClick={() => {
                onRemove();
                onOpenChange(false);
              }}
            >
              {t("ca.line.remove")}
            </PillButton>
          )}
        </div>
      }
    >
      <div className="flex flex-col gap-5 pt-1">
        <div className="flex flex-col gap-2">
          <p className="px-1 text-[15px] font-semibold text-app-ink">{t("ca.line.type")}</p>
          <ChoicePills
            wrap
            value={type}
            onChange={setType}
            options={EXPENSE_LINE_TYPES.map((x) => ({
              value: x,
              label: t(`ca.type.${slug(x)}`),
              icon: EXPENSE_ICON[x],
            }))}
          />
        </div>
        <TextField
          label={t("ca.line.desc")}
          placeholder={t("ca.line.descPh")}
          value={desc}
          onChange={(e) => setDesc(e.target.value)}
          error={err.desc}
        />
        <MoneyField
          label={t("ca.line.amount")}
          value={amount}
          onChange={setAmount}
          error={err.amount}
          placeholder="0"
        />
      </div>
    </BottomSheet>
  );
}

/** The lines as a card: tap a line to edit, "Tambah rincian" at the bottom, total last. */
export function LinesCard({
  lines,
  onEdit,
  onAdd,
  addLabel,
  totalLabel,
  error,
  trailing,
}: {
  lines: ExpenseLine[];
  onEdit: (i: number) => void;
  onAdd: () => void;
  addLabel: string;
  totalLabel: string;
  error?: string | null;
  /** Extra element at the end of each line (a receipt button…). */
  trailing?: (i: number) => ReactNode;
}) {
  const { t } = useT();
  const f = useFmt();
  const total = lines.reduce((s, l) => s + l.amount, 0);
  return (
    <div className="flex flex-col gap-2">
      <div className="overflow-hidden rounded-app-card bg-app-surface shadow-app-card">
        {lines.map((l, i) => (
          <div key={i} className="flex items-center gap-3 border-b border-app-line px-4 py-3">
            <button
              type="button"
              onClick={() => onEdit(i)}
              className="app-press flex min-w-0 flex-1 items-center gap-3 text-left outline-none"
            >
              <IconTile icon={EXPENSE_ICON[l.type] ?? Plus} tone="amber" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-semibold text-app-ink">
                  {l.description || t(`ca.type.${slug(l.type)}`)}
                </span>
                {trailing ? (
                  <span className="block truncate text-app-footnote text-app-ink-2">
                    <span className="font-bold text-app-ink tabular-nums">{f.money(l.amount)}</span>
                    {", "}
                    {t(`ca.type.${slug(l.type)}`)}
                  </span>
                ) : (
                  <span className="block text-app-footnote text-app-ink-2">
                    {t(`ca.type.${slug(l.type)}`)}
                  </span>
                )}
              </span>
              {!trailing && (
                <span className="shrink-0 text-[15px] font-bold text-app-ink tabular-nums">
                  {f.money(l.amount)}
                </span>
              )}
            </button>
            {trailing?.(i)}
          </div>
        ))}
        <button
          type="button"
          onClick={onAdd}
          className="app-press-row flex min-h-[60px] w-full items-center gap-3 px-4 text-left text-[15px] font-semibold text-app-magenta outline-none"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-[12px] border-[1.5px] border-dashed border-app-magenta/40">
            <Plus size={20} strokeWidth={2.4} />
          </span>
          {addLabel}
        </button>
        <div className="flex items-center justify-between border-t border-app-line bg-app-sunken/60 px-4 py-3.5">
          <span className="text-[15px] font-semibold text-app-ink-2">{totalLabel}</span>
          <span className="text-[22px] font-[750] tracking-[-0.02em] text-app-ink tabular-nums">
            {f.money(total)}
          </span>
        </div>
      </div>
      {error && (
        <p role="alert" className="px-1 text-app-footnote font-medium text-app-danger">
          {error}
        </p>
      )}
    </div>
  );
}
