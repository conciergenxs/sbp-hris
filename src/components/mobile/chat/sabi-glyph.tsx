/**
 * Sabrina's mark: the SBP Group butterfly logo itself. `paint`: "color" (the
 * logo as is), "white" (on the tile) or "mono" (currentColor, for the tab
 * bar), the last two drawn by using the logo as a mask.
 */
const LOGO = "/brand/sbp-mark.png";

export type GlyphPaint = "color" | "white" | "mono";

export function SabiGlyph({
  size,
  paint = "color",
}: {
  size: number;
  paint?: GlyphPaint;
  /** Kept for older call sites; the logo has no separate accent. */
  accent?: boolean;
}) {
  if (paint === "color")
    return (
      <img
        src={LOGO}
        alt=""
        aria-hidden
        width={size}
        height={size}
        className="shrink-0 select-none"
        draggable={false}
      />
    );
  return (
    <span
      aria-hidden
      className="inline-block shrink-0"
      style={{
        width: size,
        height: size,
        backgroundColor: paint === "white" ? "#fff" : "currentColor",
        mask: `url(${LOGO}) center / contain no-repeat`,
        WebkitMask: `url(${LOGO}) center / contain no-repeat`,
      }}
    />
  );
}

/** The mark in white on a deep plum tile with a soft glow, like an app icon. */
export function SabiTile({ size }: { size: number }) {
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center"
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.3,
        background: "linear-gradient(160deg, #8A2A78 0%, #5A1652 45%, #34092F 100%)",
        boxShadow: `inset 0 ${Math.max(1, size * 0.012)}px 0 rgb(255 214 236 / 0.55), inset 0 0 ${size * 0.18}px rgb(255 120 190 / 0.18), 0 0 ${size * 0.35}px rgb(232 70 150 / 0.35)`,
      }}
    >
      <SabiGlyph size={size * 0.7} paint="white" />
    </span>
  );
}
