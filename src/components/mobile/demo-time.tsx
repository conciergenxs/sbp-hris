/**
 * Presenter tool: the demo clock's start time. Opened by a long press on the
 * time in the status bar (the frame on a laptop); on a phone, `?jam=10:30`
 * in the URL does the same. Picking one reloads the page at that time.
 */
import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useT } from "@/lib/app/i18n";
import { DEMO_TIMES, demoTime, setDemoTime } from "@/mocks/dates";
import { BottomSheet } from "@/components/mobile/bottom-sheet";

export const DEMO_TIME_EVENT = "sbp:demo-time";

const LABEL: Record<(typeof DEMO_TIMES)[number], string> = {
  "06:50": "demo.before",
  "10:30": "demo.work",
  "15:32": "demo.end",
};

export function DemoTimeSheet() {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener(DEMO_TIME_EVENT, show);
    return () => window.removeEventListener(DEMO_TIME_EVENT, show);
  }, []);
  const current = demoTime();
  const options = DEMO_TIMES.map((v) => ({ value: v, time: v, label: t(LABEL[v]) }));
  return (
    <BottomSheet open={open} onOpenChange={setOpen} title={t("demo.title")}>
      <div className="flex flex-col gap-1.5">
        {options.map((o) => {
          const on = current === o.value;
          return (
            <button
              key={o.label}
              type="button"
              onClick={() => (on ? setOpen(false) : setDemoTime(o.value))}
              className={cn(
                "app-press flex h-14 items-center gap-3 rounded-[18px] px-4 text-left outline-none",
                on ? "bg-app-magenta-tint" : "bg-app-sunken",
              )}
            >
              <span className="w-14 text-[17px] font-bold text-app-ink tabular-nums">{o.time}</span>
              <span className="min-w-0 flex-1 truncate text-[15px] font-medium text-app-ink">
                {o.label}
              </span>
              {on && <Check size={20} strokeWidth={2.6} className="text-app-magenta" />}
            </button>
          );
        })}
      </div>
    </BottomSheet>
  );
}
