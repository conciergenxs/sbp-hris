import { forwardRef } from "react";
import type { LucideIcon, LucideProps } from "lucide-react";

/**
 * The house of the bottom bar's Beranda tab: a soft roof and an arched door
 * that opens through the floor, so it matches the filled house exactly.
 */
export const HOME_OUTLINE =
  "M9.8 20.6H5.5a1.6 1.6 0 0 1-1.6-1.6v-8.4c0-.3.13-.58.37-.77l7.1-5.74a1 1 0 0 1 1.26 0l7.1 5.74c.24.19.37.47.37.77V19a1.6 1.6 0 0 1-1.6 1.6h-4.3v-4.1a2.2 2.2 0 0 0-4.4 0v4.1Z";
/** The same house filled, the door cut out (the active tab). */
export const HOME_FILLED =
  "M11.06 3.53a1.5 1.5 0 0 1 1.88 0l7.5 6.06c.35.29.56.72.56 1.17V19a2.5 2.5 0 0 1-2.5 2.5H5.5A2.5 2.5 0 0 1 3 19v-8.24c0-.45.2-.88.56-1.17l7.5-6.06ZM12 14.2a2.3 2.3 0 0 0-2.3 2.3v5h4.6v-5a2.3 2.3 0 0 0-2.3-2.3Z";

/**
 * The filled house as an icon that takes lucide's props, so it fits wherever a
 * LucideIcon does (strokeWidth is ignored: it is a solid shape).
 */
export const HomeFilled = forwardRef<SVGSVGElement, LucideProps>(function HomeFilled(
  { size = 24, color = "currentColor", strokeWidth: _sw, absoluteStrokeWidth: _a, ...rest },
  ref,
) {
  return (
    <svg ref={ref} width={size} height={size} viewBox="0 0 24 24" aria-hidden {...rest}>
      <path fill={color} fillRule="evenodd" d={HOME_FILLED} />
    </svg>
  );
}) as unknown as LucideIcon;
