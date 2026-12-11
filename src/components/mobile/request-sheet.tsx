import { useNavigate } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { useT } from "@/lib/app/i18n";
import { REQUEST_TYPES } from "@/lib/app/requests";
import { BottomSheet, SheetOption } from "@/components/mobile/bottom-sheet";
import { haptic } from "@/components/mobile/haptics";
import { IllustratedTile } from "@/components/mobile/illustrated-icons";

/** The sheet behind the centre (+) tab: every request type, most used first. */
export function RequestSheet({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const { t } = useT();
  const navigate = useNavigate();
  const go = (to: string) => {
    haptic();
    onOpenChange(false);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    window.setTimeout(() => navigate({ to: to as any }), 120);
  };
  // Resignation is not a quick request: it stays on Akun, not on the (+) sheet.
  const main = REQUEST_TYPES.filter((r) => r.group === "main");
  const row = (r: (typeof REQUEST_TYPES)[number]) => (
    <SheetOption
      key={r.key}
      leading={<IllustratedTile name={r.art} size={44} />}
      title={t(r.labelKey)}
      onClick={() => go(r.to)}
      trailing={<ChevronRight size={18} className="shrink-0 text-app-ink-3" />}
    />
  );
  return (
    <BottomSheet open={open} onOpenChange={onOpenChange} title={t("request.sheetTitle")}>
      <div className="-mx-2 flex flex-col gap-0.5">{main.map(row)}</div>
    </BottomSheet>
  );
}
