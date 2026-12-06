import { useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import type { Branch } from "@/mocks/data/company";

export interface GeoDot {
  id: string;
  lat: number;
  lng: number;
  label: string;
  inside: boolean;
  hue?: number;
  active?: boolean;
}

function toXY(branch: Branch, lat: number, lng: number) {
  const x = (lng - branch.lng) * 111_320 * Math.cos((branch.lat * Math.PI) / 180);
  const y = -(lat - branch.lat) * 111_320;
  return { x, y };
}

/**
 * A stylised site plan: the geofence circle, the site building and a dot for
 * every punch, placed by its real offset (metres) from the site centre.
 */
export function GeofenceMap({
  branch,
  dots,
  size = 320,
  className,
  onSelect,
  selectedId,
  compact,
}: {
  branch: Branch;
  dots: GeoDot[];
  size?: number;
  className?: string;
  onSelect?: (id: string) => void;
  selectedId?: string | null;
  compact?: boolean;
}) {
  const [hover, setHover] = useState<string | null>(null);
  const { scale, placed, span } = useMemo(() => {
    const pts = dots.map((d) => ({ ...d, ...toXY(branch, d.lat, d.lng) }));
    const far = Math.max(
      branch.radius * 1.5,
      ...pts.map((p) => Math.min(Math.hypot(p.x, p.y), branch.radius * 2.4) * 1.12),
    );
    const sc = (size / 2 - 14) / far;
    const clampTo = far * 0.96;
    return {
      scale: sc,
      span: far,
      placed: pts.map((p) => {
        const dist = Math.hypot(p.x, p.y);
        const k = dist > clampTo ? clampTo / dist : 1;
        return { ...p, px: size / 2 + p.x * k * sc, py: size / 2 + p.y * k * sc, clipped: k < 1 };
      }),
    };
  }, [branch, dots, size]);
  const c = size / 2;
  const r = branch.radius * scale;
  const building = Math.max(10, Math.min(r * 0.55, 46));
  const hovered = placed.find((p) => p.id === (hover ?? selectedId));
  const gridStep = (() => {
    const steps = [25, 50, 100, 200, 250, 500, 1000];
    return steps.find((s) => (span * 2) / s <= 10) ?? 1000;
  })();
  const lines: number[] = [];
  for (let m = -Math.floor(span / gridStep) * gridStep; m <= span; m += gridStep) lines.push(m);

  return (
    <div className={cn("relative", className)} style={{ width: size, maxWidth: "100%" }}>
      <svg
        viewBox={`0 0 ${size} ${size}`}
        className="h-auto w-full rounded-lg border bg-[#fbf8fa]"
        role="img"
        aria-label={`Geofence map for ${branch.name}`}
      >
        {lines.map((m) => (
          <g key={m} stroke="#efe6ec" strokeWidth={1}>
            <line x1={c + m * scale} y1={0} x2={c + m * scale} y2={size} />
            <line x1={0} y1={c + m * scale} x2={size} y2={c + m * scale} />
          </g>
        ))}
        {/* access road */}
        <path
          d={`M 0 ${c + r * 0.9} Q ${c} ${c + r * 0.6} ${size} ${c + r * 1.3}`}
          stroke="#e8dde4"
          strokeWidth={Math.max(6, r * 0.12)}
          fill="none"
          strokeLinecap="round"
        />
        <circle
          cx={c}
          cy={c}
          r={r}
          fill="rgba(196,0,122,0.07)"
          stroke="#C4007A"
          strokeWidth={1.5}
          strokeDasharray="5 4"
        />
        <rect
          x={c - building / 2}
          y={c - building / 2.6}
          width={building}
          height={building / 1.3}
          rx={3}
          fill="#652761"
          opacity={0.85}
        />
        <rect
          x={c - building / 2 + 3}
          y={c - building / 2.6 + 3}
          width={building - 6}
          height={3}
          rx={1}
          fill="#fff"
          opacity={0.35}
        />
        {placed.map((p) => {
          const isSel = p.id === selectedId || p.id === hover;
          return (
            <g
              key={p.id}
              onMouseEnter={() => setHover(p.id)}
              onMouseLeave={() => setHover(null)}
              onClick={() => onSelect?.(p.id)}
              className={onSelect ? "cursor-pointer" : undefined}
            >
              <circle
                cx={p.px}
                cy={p.py}
                r={isSel ? 7 : compact ? 4.5 : 5}
                fill={p.inside ? (p.active === false ? "#B9AAB4" : "#12805C") : "#C4320A"}
                stroke="#fff"
                strokeWidth={1.5}
                opacity={p.active === false ? 0.7 : 0.95}
              />
              {p.clipped ? (
                <circle
                  cx={p.px}
                  cy={p.py}
                  r={9}
                  fill="none"
                  stroke="#C4320A"
                  strokeWidth={1}
                  strokeDasharray="2 2"
                />
              ) : null}
            </g>
          );
        })}
        {!compact ? (
          <g fontSize={10} fill="#8C7D88">
            <line
              x1={10}
              y1={size - 12}
              x2={10 + gridStep * scale}
              y2={size - 12}
              stroke="#8C7D88"
              strokeWidth={1.5}
            />
            <text x={10} y={size - 16}>
              {gridStep} m
            </text>
            <text x={size - 10} y={16} textAnchor="end">
              N ↑
            </text>
          </g>
        ) : null}
      </svg>
      {hovered && !compact ? (
        <div
          className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-md border bg-popover px-2 py-1 text-xs shadow-md"
          style={{
            left: `${(hovered.px / size) * 100}%`,
            top: `calc(${(hovered.py / size) * 100}% - 10px)`,
          }}
        >
          <p className="font-medium whitespace-nowrap">{hovered.label}</p>
          <p className={cn("whitespace-nowrap", hovered.inside ? "text-success" : "text-danger")}>
            {Math.round(Math.hypot(hovered.x, hovered.y))} m from site,{" "}
            {hovered.inside ? "inside" : "outside"} geofence
          </p>
        </div>
      ) : null}
    </div>
  );
}
