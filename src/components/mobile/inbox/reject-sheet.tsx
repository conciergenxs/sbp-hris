import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useT } from "@/lib/app/i18n";
import { BottomSheet, PillButton, TextAreaField, haptic } from "@/components/mobile";

/**
 * Reject with a reason (required). Quick reasons fill the field; the person
 * can still edit them. The reason goes to the requester.
 */
export function RejectSheet({
  open,
  onOpenChange,
  name,
  pending,
  onReject,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  name: string;
  pending: boolean;
  onReject: (note: string) => void;
}) {
  const { t } = useT();
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (open) {
      setNote("");
      setError(null);
    }
  }, [open]);
  const quick = [t("appr.quick.short"), t("appr.quick.date"), t("appr.quick.proof")];
  const submit = () => {
    if (!note.trim()) {
      setError(t("appr.rejectRequired"));
      haptic("error");
      return;
    }
    onReject(note.trim());
  };
  return (
    <BottomSheet
      open={open}
      onOpenChange={onOpenChange}
      icon={X}
      tone="rose"
      title={t("appr.rejectTitle", { name })}
      description={t("appr.rejectBody")}
      footer={
        <div className="flex flex-col gap-2">
          <PillButton block variant="destructive" loading={pending} onClick={submit}>
            {t("appr.rejectSend")}
          </PillButton>
          <PillButton block variant="secondary" onClick={() => onOpenChange(false)}>
            {t("common.cancel")}
          </PillButton>
        </div>
      }
    >
      <div
        className="app-no-scrollbar -mx-5 mt-3 flex gap-2 overflow-x-auto px-5 pb-1"
        data-no-drag
      >
        {quick.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => {
              haptic();
              setNote(q);
              setError(null);
            }}
            className={cn(
              "app-press h-9 shrink-0 rounded-full px-3.5 text-[14px] font-semibold whitespace-nowrap",
              note === q ? "bg-app-magenta text-white" : "bg-app-sunken text-app-ink",
            )}
          >
            {q}
          </button>
        ))}
      </div>
      <div className="mt-4">
        <TextAreaField
          label={t("appr.rejectLabel")}
          placeholder={t("appr.rejectPlaceholder")}
          value={note}
          error={error}
          onChange={(e) => {
            setNote(e.target.value);
            if (error) setError(null);
          }}
        />
      </div>
    </BottomSheet>
  );
}
