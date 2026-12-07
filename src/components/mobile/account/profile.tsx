/** Pieces of the profile screens (U2–U7). */
import type { ReactNode } from "react";
import { ArrowRight, Hourglass } from "lucide-react";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { employeeById } from "@/mocks/data/employees";
import type { DataChangeRequest } from "@/lib/api/app-account";
import { PendingChip } from "@/components/mobile/account/bits";

/** A field with the label above and the value below (long values: addresses). */
export function StackRow({
  label,
  value,
  pending,
  mono,
}: {
  label: ReactNode;
  value: ReactNode;
  pending?: boolean;
  mono?: boolean;
}) {
  return (
    <div className="relative flex flex-col gap-1 px-4 py-3.5">
      <div className="flex items-center justify-between gap-3">
        <span className="text-[14px] text-app-ink-2">{label}</span>
        {pending && <PendingChip />}
      </div>
      <span
        className={
          mono
            ? "text-[16px] font-semibold tracking-[0.02em] text-app-ink tabular-nums"
            : "text-[16px] leading-[22px] font-semibold text-app-ink"
        }
      >
        {value || "-"}
      </span>
    </div>
  );
}

/** Label left, value right, with an optional pending chip under the value. */
export function FieldRow({
  label,
  value,
  pending,
}: {
  label: ReactNode;
  value: ReactNode;
  pending?: boolean;
}) {
  return (
    <div className="relative flex min-h-[52px] items-center justify-between gap-4 px-4 py-3">
      <span className="shrink-0 text-[15px] text-app-ink-2">{label}</span>
      <span className="flex min-w-0 flex-col items-end gap-1">
        <span className="min-w-0 text-right text-[15px] font-semibold text-app-ink">
          {value || "-"}
        </span>
        {pending && <PendingChip />}
      </span>
    </div>
  );
}

/** "Waiting for HR" card listing what a pending request will change. */
export function PendingChanges({ requests }: { requests: DataChangeRequest[] }) {
  const { t } = useT();
  const f = useFmt();
  if (!requests.length) return null;
  return (
    <div className="flex flex-col gap-3">
      {requests.map((r) => {
        const hr = employeeById(r.steps.find((s) => s.status === "waiting")?.approverId);
        return (
          <section
            key={r.id}
            className="rounded-app-card bg-app-warning-tint/70 p-4 ring-1 ring-app-warning/10"
          >
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-app-surface text-app-warning">
                <Hourglass size={16} strokeWidth={2.3} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] leading-5 font-bold text-app-ink">
                  {t(`change.kind.${kindKey(r)}`)}
                </p>
                <p className="text-app-footnote text-app-ink-2">
                  {hr
                    ? t("profile.pendingWith", {
                        name: hr.fullName,
                        when: f.relative(r.submittedAt),
                      })
                    : t("profile.pendingHr")}
                </p>
              </div>
            </div>
            <div className="mt-3 flex flex-col gap-2 rounded-[16px] bg-app-surface/80 p-3">
              {r.changes.map((c) => (
                <div key={c.field} className="text-[14px] leading-5">
                  <p className="font-semibold text-app-ink-2">{t(`change.field.${c.field}`)}</p>
                  <p className="mt-0.5 text-app-ink-3 line-through decoration-app-ink-3/50">
                    {c.from || "-"}
                  </p>
                  <p className="flex items-start gap-1.5 font-semibold text-app-ink">
                    <ArrowRight size={14} className="mt-[3px] shrink-0 text-app-ink-3" />
                    <span className="min-w-0">{c.to}</span>
                  </p>
                </div>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function kindKey(r: Pick<DataChangeRequest, "kind">) {
  return r.kind.replace(/\s+/g, "-").toLowerCase();
}
