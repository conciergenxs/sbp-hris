import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/app/cn";

/**
 * Tinted icon tiles. Each request type and menu item has a fixed tone so
 * people learn them by colour (Cuti is always blue, Lembur violet…); see
 * `src/lib/app/requests.ts`. Tones are muted and never used for status.
 */
export const TILE_TONES = {
  plum: "bg-[#f4eaf3] text-[#652761]",
  magenta: "bg-[#fce8f3] text-[#c4007a]",
  amber: "bg-[#fef1cf] text-[#9a6200]",
  green: "bg-[#e0f3ea] text-[#12805c]",
  blue: "bg-[#e6eefc] text-[#2a5db0]",
  teal: "bg-[#dcf1f0] text-[#0c7472]",
  orange: "bg-[#ffeadb] text-[#bd4e0b]",
  rose: "bg-[#fde7eb] text-[#be2848]",
  violet: "bg-[#ece8fd] text-[#5a3ec2]",
  slate: "bg-[#eeeaee] text-[#5d4f5b]",
  night: "bg-app-plum-night text-white",
} as const;

export type TileTone = keyof typeof TILE_TONES;

const SIZES = {
  sm: { box: "h-8 w-8 rounded-[10px]", icon: 16 },
  md: { box: "h-10 w-10 rounded-[12px]", icon: 20 },
  lg: { box: "h-[52px] w-[52px] rounded-[16px]", icon: 24 },
  xl: { box: "h-16 w-16 rounded-[20px]", icon: 30 },
} as const;

export function IconTile({
  icon: Icon,
  tone = "plum",
  size = "md",
  className,
}: {
  icon: LucideIcon;
  tone?: TileTone;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  const s = SIZES[size];
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex shrink-0 items-center justify-center",
        s.box,
        TILE_TONES[tone],
        className,
      )}
    >
      <Icon size={s.icon} strokeWidth={2} />
    </span>
  );
}
