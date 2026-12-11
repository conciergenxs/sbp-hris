import { ChevronRight, ShieldAlert } from "lucide-react";
import { useApi } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { day, monthKey } from "@/mocks/dates";
import { employeeAttendance } from "@/lib/api/time";
import { myCorrections } from "@/lib/api/app-attendance";
import { Card, IconTile } from "@/components/mobile";

/**
 * The latest attendance HR rejected in the past week that has no correction
 * on the way yet: the day doesn't count until one is approved, so the card
 * says why and opens the correction form for that day.
 */
export function RejectedAttendanceBanner() {
  const me = useMe();
  const { t } = useT();
  const f = useFmt();
  const month = useApi(() => employeeAttendance(me.id, monthKey(0)), [me.id]);
  const last = useApi(() => employeeAttendance(me.id, monthKey(-1)), [me.id]);
  const cors = useApi(() => myCorrections(me.id), [me.id]);
  if (!month.data || !last.data || !cors.data) return null;
  const rejected = [...last.data.days, ...month.data.days]
    .filter((d) => d.review?.status === "rejected" && d.date >= day(-7))
    .filter(
      (d) =>
        !cors.data!.some(
          (c) => c.date === d.date && (c.status === "pending" || c.status === "approved"),
        ),
    )
    .at(-1);
  if (!rejected) return null;
  const note = rejected.review?.note;
  return (
    <Card
      to={`/app/kehadiran/koreksi/baru?tanggal=${rejected.date}&kategori=rejected`}
      className="flex items-start gap-3.5 p-4"
    >
      <IconTile icon={ShieldAlert} tone="rose" size="lg" />
      <div className="min-w-0 flex-1">
        <p className="text-app-headline text-app-ink">
          {t("att.rejectedBanner", { date: f.dayMonth(rejected.date) })}
        </p>
        {note ? (
          <p className="mt-0.5 text-app-subhead text-app-ink">
            {t("att.rejectedReason", { note })}
          </p>
        ) : null}
        <p className="mt-0.5 text-app-subhead text-app-ink-2">{t("att.rejectedBannerLine")}</p>
        <span className="mt-2.5 inline-flex h-9 items-center rounded-full bg-app-magenta px-4 text-[14px] font-semibold text-white">
          {t("att.rejectedCta")}
        </span>
      </div>
      <ChevronRight size={18} className="mt-1 shrink-0 text-app-ink-3" />
    </Card>
  );
}
