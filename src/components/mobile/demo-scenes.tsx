/**
 * Presenter tool, beside the phone on a laptop: jump today's attendance to a
 * point of the working day (before the shift, late, working, past the end,
 * clocked out) to walk through the clock card's states. Quiet until hovered,
 * so it doesn't pull the eye from the phone. Not shown on a phone.
 */
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { cn } from "@/lib/app/cn";
import { useT } from "@/lib/app/i18n";
import { useAppNow } from "@/lib/app/clock";
import { useAppSession } from "@/lib/app/session";
import { invalidate, useApi } from "@/lib/use-api";
import { getTodayCard, type TodayCard } from "@/lib/api/app";
import { DEMO_SCENES, applyDemoScene, type DemoScene } from "@/lib/api/app-attendance";
import { parseYmd } from "@/mocks/dates";
import { haptic } from "@/components/mobile/haptics";

/** Which scene the day is in now (so the list marks where the demo stands). */
function sceneOf(card: TodayCard, now: Date): DemoScene | null {
  if (card.shift.kind !== "work") return null;
  const at = (hhmm: string) => {
    const [h, m] = hhmm.split(":").map(Number);
    const d = parseYmd(card.date);
    d.setHours(h!, m!, 0, 0);
    return d.getTime();
  };
  const start = at(card.shift.start);
  let end = at(card.shift.end);
  if (end <= start) end += 24 * 3_600_000;
  const t = now.getTime();
  if (card.clockOut) return "done";
  if (card.clockIn) return t >= end ? "over" : "working";
  return t > start + card.graceIn * 60_000 ? "late" : "before";
}

export function DemoScenes() {
  const { employee, unlocked } = useAppSession();
  if (!employee || !unlocked) return null;
  return <Scenes employeeId={employee.id} />;
}

function Scenes({ employeeId }: { employeeId: string }) {
  const { t } = useT();
  const navigate = useNavigate();
  const path = useRouterState({ select: (r) => r.location.pathname.replace(/\/+$/, "") });
  const now = useAppNow(5_000);
  const card = useApi(() => getTodayCard(employeeId), [employeeId]);
  const current = card.data ? sceneOf(card.data, now) : null;
  if (card.data && card.data.shift.kind !== "work") return null;

  return (
    <nav
      aria-label={t("scene.title")}
      className="absolute top-1/2 right-10 flex -translate-y-1/2 flex-col gap-1 opacity-45 transition-opacity duration-300 hover:opacity-100 focus-within:opacity-100"
    >
      <p className="mb-2 px-3 text-[11px] font-semibold tracking-[0.14em] text-white/50 uppercase">
        {t("scene.title")}
      </p>
      {DEMO_SCENES.map((s, i) => {
        const on = current === s;
        return (
          <button
            key={s}
            type="button"
            onClick={() => {
              haptic();
              applyDemoScene(employeeId, s);
              invalidate();
              // Already on Beranda: no navigation, the card just changes.
              if (path !== "/app") navigate({ to: "/app" });
            }}
            className={cn(
              "flex items-center gap-3 rounded-full py-2 pr-4 pl-3 text-left text-[14px] font-medium transition-colors outline-none",
              on
                ? "bg-white/10 text-white"
                : "text-white/60 hover:bg-white/[0.06] hover:text-white",
            )}
          >
            <span
              className={cn(
                "flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold tabular-nums",
                on ? "bg-[#e8389f] text-white" : "bg-white/10 text-white/60",
              )}
            >
              {i + 1}
            </span>
            {t(`scene.${s}`)}
          </button>
        );
      })}
    </nav>
  );
}
