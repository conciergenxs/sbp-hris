/**
 * Sabi's mark: a butterfly drawn as four brush strokes chasing each other
 * round a ring, one per wing. Each stroke starts with a round head, swells,
 * and thins to a point as it curls inward, tucking under the next with a thin
 * gap. The upper right wing starts at the top centre, so its round head is
 * the butterfly's head, and two antennae grow from it to amber tips (the SBP
 * antenna). Two round eyes sit inside. Flat and still.
 *
 * Drawn on a 120 grid. `paint`: "color" (SBP gradient), "white" (on the
 * tile) or "mono" (currentColor, for the tab bar).
 */
import { useId } from "react";

export type GlyphPaint = "color" | "white" | "mono";

type P = [number, number];
type Bulge = [at: number, amp: number, wide: number];

/** How far the ring reaches at an angle (0 = top, clockwise), as a factor of its radius. */
function radiusAt(deg: number, bulges: Bulge[]) {
  let r = 1;
  for (const [at, amp, wide] of bulges) {
    let d = Math.abs(deg - at) % 360;
    if (d > 180) d = 360 - d;
    r += amp * Math.exp(-(d * d) / (2 * wide * wide));
  }
  return r;
}

/** Points along the ring from `start` to `start + span`, spiralling inward, with the outward direction at each. */
function ringPoints(bulges: Bulge[], start: number, span: number, R: number, c: P, n = 120) {
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    const deg = start + span * t;
    const a = ((deg - 90) * Math.PI) / 180;
    const r = R * radiusAt(deg, bulges) * (1.12 - 0.28 * t);
    return {
      x: c[0] + r * Math.cos(a),
      y: c[1] + r * Math.sin(a),
      ox: Math.cos(a),
      oy: Math.sin(a),
    };
  });
}

/** A quadratic curve from a to b, bending towards k. */
function curve(a: P, k: P, b: P, n = 40) {
  return Array.from({ length: n + 1 }, (_, i): P => {
    const t = i / n;
    const u = 1 - t;
    return [
      u * u * a[0] + 2 * u * t * k[0] + t * t * b[0],
      u * u * a[1] + 2 * u * t * k[1] + t * t * b[1],
    ];
  });
}

/**
 * A brush mark along `pts`: a run of overlapping discs, `half(t)` in radius.
 * Their union has perfectly round ends and smooth edges even where the line
 * bends hard, which an offset outline cannot promise.
 */
function brush(pts: P[], half: (t: number) => number) {
  const last = pts.length - 1;
  const f = (v: number) => Math.round(v * 100) / 100;
  return pts
    .map(([x, y], i) => {
      const r = f(half(i / last));
      return `M${f(x - r)} ${f(y)}a${r} ${r} 0 1 0 ${f(2 * r)} 0a${r} ${r} 0 1 0 ${f(-2 * r)} 0`;
    })
    .join("");
}

/** A wing stroke: a round head, a full body, a tail that thins to a point. */
function wingHalf(W: number, head0: number) {
  return (t: number) => {
    const head = t < 0.22 ? head0 + (1 - head0) * Math.sin((Math.PI / 2) * (t / 0.22)) : 1;
    const tail = t > 0.42 ? 0.08 + 0.92 * Math.pow((1 - t) / 0.58, 1.05) : 1;
    return (W / 2) * Math.min(head, tail);
  };
}

const wing = (
  bulges: Bulge[],
  start: number,
  span: number,
  R: number,
  W: number,
  c: P,
  head0 = 0.5,
) =>
  brush(
    ringPoints(bulges, start, span, R, c, 110).map((q): P => [q.x, q.y]),
    wingHalf(W, head0),
  );

const headAt = (bulges: Bulge[], deg: number, R: number, c: P): P => {
  const a = ((deg - 90) * Math.PI) / 180;
  const r = R * radiusAt(deg, bulges) * 1.12;
  return [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)];
};

// the butterfly: big upper wings, smaller lower ones, a notch on top and a waist
const BUTTERFLY: Bulge[] = [
  [-48, 0.66, 25],
  [48, 0.66, 25],
  [-140, 0.36, 20],
  [140, 0.36, 20],
  [0, -0.2, 11],
  [180, -0.16, 13],
  [-96, -0.2, 11],
  [96, -0.2, 11],
];

// one stroke per wing, clockwise from the top: upper right, lower right, lower left, upper left
// the upper right wing starts at the top centre with a round head: the
// butterfly's head, where both antennae grow from
const BC: P = [60, 66];
const WINGS = [
  wing(BUTTERFLY, 0, 112, 23.5, 12.5, BC, 0.74),
  wing(BUTTERFLY, 104, 92, 23.5, 10.5, BC),
  wing(BUTTERFLY, 184, 90, 23.5, 10.5, BC),
  wing(BUTTERFLY, 262, 104, 23.5, 12.5, BC),
];
const HEAD = headAt(BUTTERFLY, 0, 23.5, BC);

/** An antenna: thick where it leaves the body, thinning to the tip, bowed outward. */
function antenna(base: P, bend: P, tip: P) {
  return brush(curve(base, bend, tip, 60), (t) => 2.5 - 1.3 * t);
}

const LEFT_TIP: P = [47, 15];
const RIGHT_TIP: P = [73, 15];
const ANTENNA_L = antenna(HEAD, [56, 25], LEFT_TIP);
const ANTENNA_R = antenna(HEAD, [64, 25], RIGHT_TIP);

const AMBER = "#F7B23B";

export function SabiGlyph({
  size,
  paint = "color",
  accent,
}: {
  size: number;
  paint?: GlyphPaint;
  /** Keep the antenna tips amber in mono paint (an active tab). */
  accent?: boolean;
}) {
  const id = `sg${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const fill = paint === "color" ? `url(#${id})` : paint === "white" ? "#fff" : "currentColor";
  const eye = paint === "color" ? "#B0136F" : fill;
  const tip = paint === "mono" && !accent ? fill : AMBER;
  const gap = { fill: "#000", stroke: "#000", strokeWidth: 6, strokeLinejoin: "round" } as const;
  const box = { maskUnits: "userSpaceOnUse", x: 0, y: 0, width: 120, height: 120 } as const;

  return (
    <svg width={size} height={size} viewBox="0 0 120 120" fill="none" aria-hidden>
      <defs>
        <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="28" y1="20" x2="90" y2="104">
          <stop offset="0" stopColor="#F9B640" />
          <stop offset=".5" stopColor="#F0647F" />
          <stop offset="1" stopColor="#C4007A" />
        </linearGradient>
        {/* each wing is cut where the next one's head lies over it */}
        {WINGS.map((d, i) => (
          <mask key={d} id={`${id}m${i}`} {...box}>
            <rect width="120" height="120" fill="#fff" />
            <path d={WINGS[(i + 1) % WINGS.length]} {...gap} />
          </mask>
        ))}
      </defs>

      {/* the antennae grow from the head under the wings, so draw them first */}
      <path d={ANTENNA_L} fill={fill} />
      <path d={ANTENNA_R} fill={fill} />
      <circle cx={LEFT_TIP[0]} cy={LEFT_TIP[1]} r="4.6" fill={tip} />
      <circle cx={RIGHT_TIP[0]} cy={RIGHT_TIP[1]} r="4.6" fill={tip} />

      {WINGS.map((d, i) => (
        <path key={d} d={d} mask={`url(#${id}m${i})`} fill={fill} />
      ))}

      {/* round eyes, open and friendly */}
      <ellipse cx="50.5" cy="61" rx="5.6" ry="7.6" fill={eye} />
      <ellipse cx="69.5" cy="61" rx="5.6" ry="7.6" fill={eye} />
    </svg>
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
      <span
        className="flex"
        style={{ filter: `drop-shadow(0 0 ${size * 0.025}px rgb(255 190 225 / 0.75))` }}
      >
        <SabiGlyph size={size * 0.8} paint="white" />
      </span>
    </span>
  );
}
