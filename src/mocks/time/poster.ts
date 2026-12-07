/**
 * The printable A4 poster for a QR clock-in station: SBP logo, station and
 * site name, a large QR code and the clock-in instruction. A small PDF writer
 * of its own (the shared one only does plain text lines), with the logo
 * embedded as a Flate-compressed image when the browser can draw it.
 */
import { encodeQr } from "@/mocks/time/qr";

export interface PosterInput {
  stationName: string;
  siteName: string;
  code: string;
  payload: string;
  version: number;
  issuedAt: string;
}

// Glyph widths (1/1000 em) for ASCII 32–126, from the standard AFM metrics.
const HELV = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556,
  556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667,
  611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667,
  667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500,
  222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
];
const HELV_BOLD = [
  278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556,
  556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667,
  611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667,
  667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556,
  278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584,
];

function clean(s: string): string {
  return s
    .normalize("NFKD")
    .replace(/[–—]/g, "-")
    .replace(/[^\x20-\x7e]/g, "");
}

function textWidth(s: string, size: number, bold: boolean): number {
  const t = bold ? HELV_BOLD : HELV;
  let w = 0;
  for (const ch of clean(s)) w += t[ch.charCodeAt(0) - 32] ?? 556;
  return (w * size) / 1000;
}

const lit = (s: string) => clean(s).replace(/[\\()]/g, (m) => `\\${m}`);

type Rgb = [number, number, number];
const PLUM: Rgb = [0.396, 0.153, 0.38];
const MAGENTA: Rgb = [0.769, 0, 0.478];
const INK: Rgb = [0.11, 0.09, 0.13];
const MUTED: Rgb = [0.42, 0.4, 0.45];
const LINE: Rgb = [0.88, 0.85, 0.88];
const fill = (c: Rgb) => `${c[0].toFixed(3)} ${c[1].toFixed(3)} ${c[2].toFixed(3)} rg`;
const stroke = (c: Rgb) => `${c[0].toFixed(3)} ${c[1].toFixed(3)} ${c[2].toFixed(3)} RG`;

function fitSize(s: string, size: number, bold: boolean, max: number): number {
  let f = size;
  while (f > 10 && textWidth(s, f, bold) > max) f -= 1;
  return f;
}

function text(
  ops: string[],
  s: string,
  x: number,
  y: number,
  size: number,
  color: Rgb,
  opts: { bold?: boolean; align?: "left" | "center" | "right" } = {},
) {
  const bold = !!opts.bold;
  const w = textWidth(s, size, bold);
  const left = opts.align === "center" ? x - w / 2 : opts.align === "right" ? x - w : x;
  ops.push(
    `BT /${bold ? "F2" : "F1"} ${size} Tf ${fill(color)} ${left.toFixed(2)} ${y.toFixed(2)} Td (${lit(s)}) Tj ET`,
  );
}

function circle(cx: number, cy: number, r: number): string {
  const k = 0.5523 * r;
  return [
    `${cx + r} ${cy} m`,
    `${cx + r} ${cy + k} ${cx + k} ${cy + r} ${cx} ${cy + r} c`,
    `${cx - k} ${cy + r} ${cx - r} ${cy + k} ${cx - r} ${cy} c`,
    `${cx - r} ${cy - k} ${cx - k} ${cy - r} ${cx} ${cy - r} c`,
    `${cx + k} ${cy - r} ${cx + r} ${cy - k} ${cx + r} ${cy} c`,
  ].join(" ");
}

function roundRect(x: number, y: number, w: number, h: number, r: number): string {
  const k = 0.5523 * r;
  return [
    `${x + r} ${y} m`,
    `${x + w - r} ${y} l`,
    `${x + w - r + k} ${y} ${x + w} ${y + r - k} ${x + w} ${y + r} c`,
    `${x + w} ${y + h - r} l`,
    `${x + w} ${y + h - r + k} ${x + w - r + k} ${y + h} ${x + w - r} ${y + h} c`,
    `${x + r} ${y + h} l`,
    `${x + r - k} ${y + h} ${x} ${y + h - r + k} ${x} ${y + h - r} c`,
    `${x} ${y + r} l`,
    `${x} ${y + r - k} ${x + r - k} ${y} ${x + r} ${y} c`,
    "h",
  ].join(" ");
}

interface Logo {
  width: number;
  height: number;
  data: Uint8Array;
  filter: "FlateDecode" | "ASCIIHexDecode";
}

async function loadLogo(): Promise<Logo | null> {
  if (typeof document === "undefined" || typeof Image === "undefined") return null;
  try {
    const img = new Image();
    img.src = "/brand/sbp-logo.png";
    await img.decode();
    const width = 474;
    const height = Math.round((img.naturalHeight / img.naturalWidth) * width);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    const rgba = ctx.getImageData(0, 0, width, height).data;
    const rgb = new Uint8Array(width * height * 3);
    for (let i = 0, j = 0; i < rgba.length; i += 4) {
      rgb[j++] = rgba[i]!;
      rgb[j++] = rgba[i + 1]!;
      rgb[j++] = rgba[i + 2]!;
    }
    if (typeof CompressionStream !== "undefined") {
      const stream = new Blob([rgb]).stream().pipeThrough(new CompressionStream("deflate"));
      const data = new Uint8Array(await new Response(stream).arrayBuffer());
      return { width, height, data, filter: "FlateDecode" };
    }
    let hex = "";
    for (const b of rgb) hex += b.toString(16).padStart(2, "0");
    return { width, height, data: new TextEncoder().encode(`${hex}>`), filter: "ASCIIHexDecode" };
  } catch {
    return null;
  }
}

function fmtIssued(iso: string): string {
  const d = new Date(iso);
  const m = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${d.getDate()} ${m[d.getMonth()]} ${d.getFullYear()}`;
}

export async function buildPosterPdf(p: PosterInput): Promise<Blob> {
  const PW = 595;
  const PH = 842;
  const M = 48;
  const logo = await loadLogo();
  const ops: string[] = [];

  // Header: logo left, product name right, magenta rule.
  if (logo) {
    const h = 46;
    const w = (logo.width / logo.height) * h;
    ops.push(`q ${w.toFixed(2)} 0 0 ${h} ${M} ${PH - M - h} cm /Logo Do Q`);
  } else {
    text(ops, "SBP Group", M, PH - M - 30, 22, PLUM, { bold: true });
  }
  text(ops, "Attendance station", PW - M, PH - M - 28, 11, MUTED, { align: "right" });
  ops.push(`${fill(MAGENTA)} ${M} ${PH - M - 66} ${PW - 2 * M} 2.5 re f`);

  // Titles.
  text(ops, "Clock in here", PW / 2, 676, 40, PLUM, { bold: true, align: "center" });
  const nameSize = fitSize(p.stationName, 26, true, PW - 2 * M);
  text(ops, p.stationName, PW / 2, 638, nameSize, INK, { bold: true, align: "center" });
  text(ops, p.siteName, PW / 2, 614, 15, MUTED, { align: "center" });

  // QR with its quiet zone, in a light frame.
  const qr = encodeQr(p.payload);
  const box = 318;
  const quiet = 4;
  const unit = box / (qr.size + quiet * 2);
  const bx = (PW - box) / 2;
  const by = 262;
  ops.push(`${stroke(LINE)} 1.2 w ${roundRect(bx - 14, by - 14, box + 28, box + 28, 14)} S`);
  ops.push(fill([0, 0, 0]));
  const rects: string[] = [];
  for (let y = 0; y < qr.size; y++) {
    let x = 0;
    while (x < qr.size) {
      if (!qr.modules[y]![x]) {
        x++;
        continue;
      }
      let w = 1;
      while (x + w < qr.size && qr.modules[y]![x + w]) w++;
      const px = bx + (x + quiet) * unit;
      const py = by + box - (y + quiet + 1) * unit;
      rects.push(
        `${px.toFixed(2)} ${py.toFixed(2)} ${(w * unit + 0.05).toFixed(2)} ${(unit + 0.05).toFixed(2)} re`,
      );
      x += w;
    }
  }
  ops.push(`${rects.join(" ")} f`);

  // Instruction and steps.
  text(ops, "Scan, then take a selfie to clock in", PW / 2, 206, 21, INK, {
    bold: true,
    align: "center",
  });
  const steps = [
    "Open SBP People and scan this code",
    "Take a live selfie right here",
    "Wait for the confirmation",
  ];
  const colW = (PW - 2 * M) / 3;
  steps.forEach((s, i) => {
    const cx = M + colW * i + colW / 2;
    ops.push(`${fill(MAGENTA)} ${circle(cx, 160, 12)} f`);
    text(ops, String(i + 1), cx, 155.5, 13, [1, 1, 1], { bold: true, align: "center" });
    const size = fitSize(s, 10.5, false, colW - 12);
    text(ops, s, cx, 130, size, MUTED, { align: "center" });
  });
  text(
    ops,
    "Keep this poster in place. Ask HR for a new one if it is damaged or moved.",
    PW / 2,
    92,
    9.5,
    MUTED,
    { align: "center" },
  );

  // Footer band.
  ops.push(`${fill(PLUM)} 0 0 ${PW} 56 re f`);
  text(ops, `Station ${p.code}`, M, 23, 12, [1, 1, 1], { bold: true });
  text(
    ops,
    `QR version ${p.version}, issued ${fmtIssued(p.issuedAt)}`,
    PW - M,
    23,
    10,
    [0.93, 0.86, 0.92],
    { align: "right" },
  );

  // Assemble the file as bytes so the image stream stays binary.
  const enc = new TextEncoder();
  const content = enc.encode(ops.join("\n"));
  const objects: (Uint8Array | string)[] = [];
  const add = (o: Uint8Array | string) => objects.push(o);
  add("<< /Type /Catalog /Pages 2 0 R >>");
  add("<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
  add(
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources << /Font << /F1 4 0 R /F2 5 0 R >>${logo ? " /XObject << /Logo 7 0 R >>" : ""} >> /Contents 6 0 R >>`,
  );
  add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>");
  add(
    concat([
      enc.encode(`<< /Length ${content.length} >>\nstream\n`),
      content,
      enc.encode("\nendstream"),
    ]),
  );
  if (logo)
    add(
      concat([
        enc.encode(
          `<< /Type /XObject /Subtype /Image /Width ${logo.width} /Height ${logo.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /${logo.filter} /Length ${logo.data.length} >>\nstream\n`,
        ),
        logo.data,
        enc.encode("\nendstream"),
      ]),
    );

  const parts: Uint8Array[] = [enc.encode("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n")];
  let length = parts[0]!.length;
  const offsets: number[] = [];
  objects.forEach((o, i) => {
    offsets.push(length);
    const body = typeof o === "string" ? enc.encode(o) : o;
    const chunk = concat([enc.encode(`${i + 1} 0 obj\n`), body, enc.encode("\nendobj\n")]);
    parts.push(chunk);
    length += chunk.length;
  });
  let tail = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) tail += `${String(off).padStart(10, "0")} 00000 n \n`;
  tail += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${length}\n%%EOF`;
  parts.push(enc.encode(tail));
  return new Blob(parts as BlobPart[], { type: "application/pdf" });
}

function concat(chunks: Uint8Array[]): Uint8Array {
  const n = chunks.reduce((a, c) => a + c.length, 0);
  const out = new Uint8Array(n);
  let o = 0;
  for (const c of chunks) {
    out.set(c, o);
    o += c.length;
  }
  return out;
}
