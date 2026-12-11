/**
 * The frosted strip on a plum card that counts requests by outcome
 * (Menunggu, Disetujui, Ditolak), as on Lembur. Used by Koreksi absen and
 * Pengajuan tukar shift.
 */
import { Check, Hourglass, X } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useT } from "@/lib/app/i18n";

type State = "pending" | "approved" | "rejected";

export function StateStrip({ list }: { list: { status: string }[] }) {
  const { t } = useT();
  const states: State[] = ["pending", "approved", "rejected"];
  return (
    <div className="mx-3 mb-3 flex rounded-[18px] bg-white/12">
      {states.map((s, i) => (
        <div key={s} className="flex min-w-0 flex-1">
          {i > 0 && <span aria-hidden className="my-4 w-px shrink-0 bg-white/18" />}
          <Figure
            state={s}
            label={t(`status.${s}`)}
            n={list.filter((r) => r.status === s).length}
          />
        </div>
      ))}
    </div>
  );
}

function Figure({ state, label, n }: { state: State; label: string; n: number }) {
  const Icon = state === "approved" ? Check : state === "pending" ? Hourglass : X;
  return (
    <div className="min-w-0 flex-1 px-3.5 py-3">
      <p className="truncate text-[13.5px] font-semibold text-white/80">{label}</p>
      <p className="mt-1 flex items-center gap-2">
        <span
          className={cn(
            "flex h-5 w-5 shrink-0 items-center justify-center rounded-full",
            state === "approved" && "bg-[#3ccf91] text-[#063d27]",
            state === "pending" && "bg-[#ffc94d] text-[#5c3b00]",
            state === "rejected" && "bg-[#ff9b9b] text-[#5c0b0b]",
          )}
        >
          <Icon size={11} strokeWidth={3} />
        </span>
        <span
          className={cn(
            "text-[22px] leading-7 font-[750] tracking-[-0.03em] tabular-nums",
            n ? "text-white" : "text-white/45",
          )}
        >
          {n}
        </span>
      </p>
    </div>
  );
}
