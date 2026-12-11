/**
 * A static street map for attendance locations, shared by the employee app
 * and the dashboard: the site's attendance circle, the site pin, and where
 * punches were taken. OpenStreetMap raster tiles (Esri's street map when a
 * tile fails) drawn with plain images, no map library. Without a network the
 * tiles stay blank and the circle and pins still show on a neutral ground.
 */
import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Building2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { distanceM, type LatLng } from "@/mocks/time/geo";

const TILE = 256;
const MAX_ZOOM = 18;

function project(p: LatLng, z: number) {
  const s = TILE * 2 ** z;
  const sin = Math.sin((p.lat * Math.PI) / 180);
  return {
    x: ((p.lng + 180) / 360) * s,
    y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * s,
  };
}

function metersPerPx(lat: number, z: number) {
  return (156_543.033_92 * Math.cos((lat * Math.PI) / 180)) / 2 ** z;
}

function wrapX(z: number, x: number) {
  const n = 2 ** z;
  return ((x % n) + n) % n;
}

function tileUrl(z: number, x: number, y: number) {
  return `https://tile.openstreetmap.org/${z}/${wrapX(z, x)}/${y}.png`;
}

function fallbackUrl(z: number, x: number, y: number) {
  return `https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/${z}/${y}/${wrapX(z, x)}`;
}

export interface MapPin extends LatLng {
  id: string;
  /** "me": the person, with photo and pulse. "in"/"out": a punch inside or outside the area. */
  kind: "me" | "in" | "out";
  photo?: string;
  /** GPS accuracy in metres: a soft halo around the pin. */
  accuracy?: number;
  label?: string;
  /** A small always-visible tag next to the dot, e.g. "In 08:21". */
  tag?: string;
}

export function SiteMap({
  site,
  pins = [],
  focus,
  fit,
  zoom,
  minZoom = 3,
  fitWithin = Infinity,
  insetTop = 0,
  insetBottom = 0,
  padding = 36,
  className,
  label,
  siteLabel,
  attribution = true,
  children,
}: {
  site: LatLng & { radius: number };
  pins?: MapPin[];
  /** Map centre; defaults to the site. */
  focus?: LatLng;
  /** Zoom so the circle and every pin fit. */
  fit?: boolean;
  zoom?: number;
  /** With `fit`, never zoom out further than this: far pins fall off the edge. */
  minZoom?: number;
  /** With `fit`, only pins this close to the site (metres) shape the view. */
  fitWithin?: number;
  /** Space covered by overlays at the top and bottom: the map fits and centres in the rest. */
  insetTop?: number;
  insetBottom?: number;
  padding?: number;
  className?: string;
  label: string;
  siteLabel?: string;
  attribution?: boolean;
  children?: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const view = useMemo(() => {
    const { w } = size;
    const h = size.h - insetTop - insetBottom;
    if (!w || h <= 0) return null;
    // Bounds: the circle plus every pin.
    const pts: LatLng[] = [site, ...pins.filter((p) => distanceM(site, p) <= fitWithin)];
    let z = zoom ?? 17;
    let center: LatLng = focus ?? site;
    if (fit) {
      const dLat = site.radius / 111_320;
      const dLng = site.radius / (111_320 * Math.cos((site.lat * Math.PI) / 180));
      const lats = [...pts.map((p) => p.lat), site.lat - dLat, site.lat + dLat];
      const lngs = [...pts.map((p) => p.lng), site.lng - dLng, site.lng + dLng];
      const sw = { lat: Math.min(...lats), lng: Math.min(...lngs) };
      const ne = { lat: Math.max(...lats), lng: Math.max(...lngs) };
      center = focus ?? { lat: (sw.lat + ne.lat) / 2, lng: (sw.lng + ne.lng) / 2 };
      // Fractional zoom so the area fills the frame.
      const a = project(sw, 0);
      const b = project(ne, 0);
      const zx = Math.log2(Math.max(1, w - padding * 2) / Math.max(1e-9, Math.abs(b.x - a.x)));
      const zy = Math.log2(Math.max(1, h - padding * 2) / Math.max(1e-9, Math.abs(a.y - b.y)));
      z = Math.min(zx, zy, zoom ?? MAX_ZOOM);
      // Too spread out: stay on the site and let far pins fall off.
      if (z < minZoom) {
        z = minZoom;
        center = focus ?? site;
      }
    }
    // Tiles come from the whole zoom level below, scaled up to the fraction.
    const zi = Math.floor(z);
    const T = TILE * 2 ** (z - zi);
    const c = project(center, z);
    const left = c.x - w / 2;
    const top = c.y - h / 2 - insetTop;
    const tiles: { key: string; url: string; alt: string; x: number; y: number; size: number }[] =
      [];
    for (let tx = Math.floor(left / T); tx <= Math.floor((left + w) / T); tx++)
      for (let ty = Math.floor(top / T); ty <= Math.floor((top + size.h) / T); ty++) {
        if (ty < 0 || ty >= 2 ** zi) continue;
        tiles.push({
          key: `${zi}/${tx}/${ty}`,
          url: tileUrl(zi, tx, ty),
          alt: fallbackUrl(zi, tx, ty),
          x: tx * T - left,
          y: ty * T - top,
          size: T,
        });
      }
    const at = (p: LatLng) => {
      const q = project(p, z);
      return { x: q.x - left, y: q.y - top };
    };
    return { z, tiles, at, mpp: metersPerPx(site.lat, z) };
  }, [size, site, pins, focus, fit, zoom, minZoom, fitWithin, insetTop, insetBottom, padding]);

  const s = view?.at(site);
  const r = view ? site.radius / view.mpp : 0;

  return (
    <div
      ref={ref}
      role="img"
      aria-label={label}
      className={cn("relative overflow-hidden bg-[#ecebe6] select-none", className)}
    >
      {view?.tiles.map((t) => (
        <img
          key={t.key}
          src={t.url}
          alt=""
          draggable={false}
          width={TILE}
          height={TILE}
          onError={(e) => {
            const img = e.currentTarget;
            if (img.src !== t.alt) img.src = t.alt;
            else img.style.visibility = "hidden";
          }}
          className="pointer-events-none absolute max-w-none saturate-[0.65]"
          style={{ left: t.x, top: t.y, width: t.size + 0.5, height: t.size + 0.5 }}
        />
      ))}
      {view && s && (
        <>
          {/* Attendance circle */}
          <span
            aria-hidden
            className="absolute rounded-full border-2 border-[#c4007a] bg-[#c4007a]/12"
            style={{ left: s.x - r, top: s.y - r, width: r * 2, height: r * 2 }}
          />
          {pins.map((p) => {
            const q = view.at(p);
            const acc = p.accuracy ? Math.max(14, p.accuracy / view.mpp) : 0;
            const tone = p.kind === "out" ? "#d97706" : p.kind === "in" ? "#12805c" : "#c4007a";
            return (
              <span key={p.id} aria-hidden className="absolute" style={{ left: q.x, top: q.y }}>
                {acc > 0 && (
                  <span
                    className="absolute rounded-full"
                    style={{
                      left: -acc,
                      top: -acc,
                      width: acc * 2,
                      height: acc * 2,
                      background: `${tone}26`,
                    }}
                  />
                )}
                {p.kind === "me" ? (
                  <span className="absolute -translate-x-1/2 -translate-y-full animate-[geo-drop_420ms_cubic-bezier(.2,.9,.3,1.3)]">
                    <span className="relative flex flex-col items-center">
                      <span className="h-11 w-11 overflow-hidden rounded-full bg-white p-[3px] shadow-[0_8px_18px_-6px_rgb(42_13_39/0.55)]">
                        {p.photo ? (
                          <img
                            src={p.photo}
                            alt=""
                            className="h-full w-full rounded-full object-cover"
                          />
                        ) : (
                          <span className="block h-full w-full rounded-full bg-[#c4007a]" />
                        )}
                      </span>
                      <span className="-mt-1 h-3 w-3 rotate-45 rounded-[2px] bg-white shadow-[2px_2px_4px_-2px_rgb(42_13_39/0.4)]" />
                    </span>
                  </span>
                ) : (
                  <span
                    className="absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-white shadow-[0_1px_4px_rgb(0_0_0/0.3)]"
                    style={{ background: tone }}
                    title={p.label}
                  />
                )}
                {p.tag && p.kind !== "me" ? (
                  <span
                    className="absolute left-2.5 -translate-y-1/2 whitespace-nowrap rounded-md bg-white px-1.5 py-0.5 text-[11px] font-semibold shadow-[0_1px_4px_rgb(0_0_0/0.25)]"
                    style={{ color: tone }}
                  >
                    {p.tag}
                  </span>
                ) : null}
                {p.kind === "me" && (
                  <span className="absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#c4007a] ring-[3px] ring-white">
                    <span className="absolute inset-0 animate-ping rounded-full bg-[#c4007a]/60" />
                  </span>
                )}
              </span>
            );
          })}
          {/* Site pin */}
          <span
            aria-hidden
            className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center"
            style={{ left: s.x, top: s.y }}
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#652761] text-white shadow-[0_4px_12px_-4px_rgb(42_13_39/0.6)] ring-2 ring-white">
              <Building2 size={14} strokeWidth={2.4} />
            </span>
            {siteLabel && (
              <span className="absolute top-8 rounded-full bg-white/95 px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap text-[#2a0d27] shadow-sm">
                {siteLabel}
              </span>
            )}
          </span>
        </>
      )}
      {children}
      {attribution && (
        <span className="pointer-events-none absolute right-1.5 bottom-1 text-[9px] leading-none text-black/45">
          © OpenStreetMap
        </span>
      )}
    </div>
  );
}
