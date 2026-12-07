import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { ScanFace } from "lucide-react";
import { cn } from "@/lib/utils";
import { resolveMockFileUrl } from "@/mocks/files";
import { encodeQr, qrPath } from "@/mocks/time/qr";

/** A stored image (selfie, reference photo) served by the file store. */
export function StoredImage({
  path,
  alt,
  className,
  style,
}: {
  path: string | null | undefined;
  alt: string;
  className?: string;
  style?: CSSProperties;
}) {
  const [url, setUrl] = useState<{ path: string; url: string } | null>(null);
  useEffect(() => {
    if (!path) return;
    let live = true;
    void resolveMockFileUrl(path).then((u) => live && setUrl({ path, url: u }));
    return () => {
      live = false;
    };
  }, [path]);
  if (!path) return <div className={cn("bg-muted", className)} style={style} aria-hidden />;
  if (!url || url.path !== path)
    return (
      <div className={cn("animate-pulse bg-muted", className)} style={style} aria-label={alt} />
    );
  return (
    <img
      src={url.url}
      alt={alt}
      className={cn("object-cover", className)}
      style={style}
      draggable={false}
    />
  );
}

/** Small square thumbnail for a punch: the selfie, or a terminal icon. */
export function PunchThumb({ selfie, size = 28 }: { selfie: string | null; size?: number }) {
  if (!selfie)
    return (
      <span
        className="inline-flex shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground"
        style={{ width: size, height: size }}
        aria-label="Face terminal"
      >
        <ScanFace className="h-3.5 w-3.5" />
      </span>
    );
  // Zoom the portrait selfie so the face fills the square.
  const w = size * 1.8;
  const h = (w * 4) / 3;
  return (
    <span
      className="relative inline-block shrink-0 overflow-hidden rounded-md bg-muted"
      style={{ width: size, height: size }}
    >
      <StoredImage
        path={selfie}
        alt="Selfie"
        className="absolute max-w-none"
        style={{ width: w, height: h, left: size / 2 - w * 0.5, top: size / 2 - h * 0.57 }}
      />
    </span>
  );
}

/** A QR code drawn as SVG. */
export function QrCode({
  value,
  size = 160,
  className,
}: {
  value: string;
  size?: number;
  className?: string;
}) {
  const { d, n } = useMemo(() => {
    const q = encodeQr(value);
    return { d: qrPath(q, 2), n: q.size + 4 };
  }, [value]);
  return (
    <svg
      viewBox={`0 0 ${n} ${n}`}
      width={size}
      height={size}
      shapeRendering="crispEdges"
      className={className}
      role="img"
      aria-label="QR code"
    >
      <rect width={n} height={n} fill="#fff" />
      <path d={d} fill="#1b1720" />
    </svg>
  );
}
