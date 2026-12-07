/**
 * Illustrated scenes for clock-in stations: the reference photos HR keeps
 * for each QR station, and the selfies employees take there. Flat SVG,
 * portrait 3:4 like a phone's front camera. Every station has its own scene
 * and colours, so a selfie's background visibly matches (or doesn't match)
 * the station's reference photo.
 */

export type SceneKind =
  | "gate"
  | "production"
  | "warehouse"
  | "lobby"
  | "workshop"
  | "canteen"
  | "office"
  | "home"
  | "street";

export const W = 300;
export const H = 400;

function seeded(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 10_000) / 10_000;
  };
}

function hashStr(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const hsl = (h: number, s: number, l: number) => `hsl(${Math.round(h)},${s}%,${l}%)`;
const r = (x: number, y: number, w: number, h: number, fill: string, extra = "") =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${extra}/>`;

interface Palette {
  wall: string;
  wallDark: string;
  accent: string;
  accentSoft: string;
  floor: string;
  floorDark: string;
}

function palette(hue: number): Palette {
  return {
    wall: hsl(hue, 22, 88),
    wallDark: hsl(hue, 18, 76),
    accent: hsl(hue, 52, 42),
    accentSoft: hsl(hue, 45, 70),
    floor: hsl(hue, 10, 68),
    floorDark: hsl(hue, 10, 56),
  };
}

function lights(y: number, n: number, color = "#fffbe8") {
  let out = "";
  for (let i = 0; i < n; i++) {
    const x = 20 + (i * (W - 40)) / n;
    out += r(x, y, (W - 40) / n - 14, 6, color, 'rx="3"');
  }
  return out;
}

function gate(p: Palette, label: string, rnd: () => number): string {
  let s = `<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#bfe0f2"/><stop offset="1" stop-color="#eaf5fb"/></linearGradient></defs>`;
  s += r(0, 0, W, 190, "url(#sky)");
  for (let i = 0; i < 5; i++) {
    const cx = 10 + i * 70 + rnd() * 20;
    s += `<circle cx="${cx}" cy="${120 + rnd() * 20}" r="${28 + rnd() * 14}" fill="#7fae7a"/>`;
  }
  s += r(0, 150, W, 110, p.wall);
  s += r(0, 150, W, 8, p.wallDark);
  // Pillars and sign.
  s += r(34, 96, 34, 170, p.wallDark) + r(232, 96, 34, 170, p.wallDark);
  s += r(30, 90, 42, 10, p.accent) + r(228, 90, 42, 10, p.accent);
  s += r(60, 60, 180, 40, p.accent, 'rx="4"');
  s += `<text x="150" y="86" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-size="15" font-weight="700" fill="#fff" letter-spacing="1">${esc(label.toUpperCase())}</text>`;
  // Sliding gate.
  s += r(68, 180, 164, 82, "none", `stroke="${p.floorDark}" stroke-width="3"`);
  for (let x = 80; x < 232; x += 12) s += r(x, 180, 3, 82, p.floorDark);
  // Guard post.
  s += r(250, 170, 50, 92, "#f3efe6") + r(246, 164, 58, 10, p.accent);
  s += r(260, 188, 28, 22, "#bcd9e8");
  // Road.
  s += r(0, 262, W, 138, "#8d8f94");
  s += r(0, 262, W, 6, "#b7b9bd");
  for (let x = 10; x < W; x += 46) s += r(x, 330, 26, 5, "#f2f2f2");
  return s;
}

function production(p: Palette, label: string, rnd: () => number): string {
  let s = r(0, 0, W, 46, p.wallDark) + lights(18, 4);
  s += r(0, 46, W, 170, p.wall);
  for (let x = 16; x < W; x += 72)
    s += r(x, 64, 56, 54, "#d9ecf5", `stroke="${p.wallDark}" stroke-width="3"`);
  s += r(0, 130, W, 10, p.accent);
  s += `<text x="16" y="168" font-family="Arial,Helvetica,sans-serif" font-size="12" font-weight="700" fill="${p.accent}">${esc(label.toUpperCase())}</text>`;
  s += r(0, 216, W, 184, p.floor);
  s += r(0, 300, W, 6, "#e9c443");
  // Work tables in perspective.
  for (let i = 0; i < 3; i++) {
    const y = 196 + i * 34;
    const inset = 30 - i * 10;
    s += `<polygon points="${inset},${y} ${W - inset},${y} ${W - inset + 12},${y + 16} ${inset - 12},${y + 16}" fill="#e6e1d8" stroke="#bdb6aa"/>`;
    for (let k = 0; k < 6; k++) {
      const bx = inset + 10 + k * ((W - 2 * inset) / 6);
      s += r(bx, y - 8 + rnd() * 3, 14, 8, k % 2 ? p.accentSoft : "#c9c2b6", 'rx="1"');
    }
  }
  return s;
}

function warehouse(p: Palette, label: string, rnd: () => number): string {
  let s = r(0, 0, W, H, p.wall) + lights(10, 3);
  // Roller door.
  s += r(196, 60, 104, 190, "#c9cdd2");
  for (let y = 66; y < 250; y += 9) s += r(196, y, 104, 2, "#aeb3b9");
  s += r(196, 52, 104, 10, p.accent);
  s += `<text x="248" y="48" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-size="11" font-weight="700" fill="${p.accent}">${esc(label.toUpperCase())}</text>`;
  // Racks.
  for (const x of [8, 100]) {
    s += r(x, 40, 6, 220, "#3f5873") + r(x + 84, 40, 6, 220, "#3f5873");
    for (const y of [90, 150, 210, 258]) {
      s += r(x, y, 90, 5, "#e07b2a");
      for (let k = 0; k < 3; k++) {
        const h = 20 + rnd() * 18;
        s += r(x + 8 + k * 26, y - h, 22, h, rnd() > 0.5 ? "#c8a26b" : "#b48a55", 'rx="1"');
      }
    }
  }
  s += r(0, 262, W, 138, p.floor);
  s += r(0, 262, W, 4, "#e9c443");
  s +=
    r(40, 300, 110, 12, "#a77b4f") + r(44, 312, 10, 8, "#8b6440") + r(136, 312, 10, 8, "#8b6440");
  return s;
}

function lobby(p: Palette, label: string, rnd: () => number): string {
  let s = r(0, 0, W, 36, "#f4f1ec");
  for (let x = 30; x < W; x += 80) s += `<circle cx="${x}" cy="20" r="7" fill="#fff6d8"/>`;
  s += r(0, 36, W, 230, p.wall);
  s += r(60, 60, 180, 110, p.accent, 'rx="6"');
  s += `<text x="150" y="118" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-size="30" font-weight="700" fill="#fff" letter-spacing="3">SBP</text>`;
  s += `<text x="150" y="146" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-size="11" fill="#fff" opacity="0.9">${esc(label)}</text>`;
  // Reception desk.
  s += r(40, 200, 220, 70, "#efe9df", 'rx="4"') + r(40, 196, 220, 8, p.accentSoft, 'rx="3"');
  // Plant.
  s += r(262, 222, 26, 44, "#8a6a4d", 'rx="3"');
  for (let i = 0; i < 6; i++)
    s += `<ellipse cx="${264 + rnd() * 22}" cy="${180 + rnd() * 40}" rx="9" ry="18" fill="#5f9a62" transform="rotate(${rnd() * 60 - 30} 275 215)"/>`;
  s += r(0, 266, W, 134, "#e2ddd5");
  for (let x = 0; x < W; x += 50) s += r(x, 266, 1, 134, "#d2ccc2");
  s += r(0, 330, W, 1, "#d2ccc2");
  return s;
}

function workshop(p: Palette, label: string, rnd: () => number): string {
  let s = r(0, 0, W, H, p.wall) + lights(10, 3);
  s += r(20, 44, 260, 140, "#d8c4a2");
  for (let y = 54; y < 184; y += 12)
    for (let x = 30; x < 280; x += 12) s += `<circle cx="${x}" cy="${y}" r="1.4" fill="#b29a74"/>`;
  for (let i = 0; i < 7; i++) {
    const x = 36 + i * 34;
    const h = 40 + rnd() * 50;
    s += r(x, 60, 8, h, i % 2 ? "#5a6b7d" : p.accent, 'rx="2"');
    s += r(x - 6, 60, 20, 8, "#3f4b57", 'rx="2"');
  }
  s += `<text x="150" y="200" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-size="11" font-weight="700" fill="${p.accent}">${esc(label.toUpperCase())}</text>`;
  s +=
    r(10, 212, 280, 14, "#8b6440") + r(20, 226, 10, 60, "#6e4f33") + r(270, 226, 10, 60, "#6e4f33");
  s += r(200, 230, 60, 56, "#b5402f", 'rx="2"');
  for (let y = 240; y < 286; y += 14) s += r(206, y, 48, 2, "#8e2f22");
  s += r(0, 286, W, 114, p.floor);
  return s;
}

function canteen(p: Palette, label: string, rnd: () => number): string {
  let s = r(0, 0, W, 210, p.wall);
  for (let y = 0; y < 210; y += 20)
    for (let x = (y / 20) % 2 ? 0 : 20; x < W; x += 40)
      s += r(x, y, 20, 20, p.wallDark, 'opacity="0.35"');
  s += r(70, 34, 160, 80, "#2f3a33", 'rx="4"');
  s += `<text x="150" y="58" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-size="12" font-weight="700" fill="#f4e9c8">${esc(label.toUpperCase())}</text>`;
  for (let i = 0; i < 4; i++) s += r(90, 70 + i * 10, 80 + rnd() * 40, 3, "#cfd8cf");
  s += r(0, 210, W, 190, p.floor);
  for (let i = 0; i < 2; i++) {
    const y = 226 + i * 60;
    s +=
      r(30, y, 240, 14, "#e8e1d4", 'rx="3"') +
      r(40, y + 14, 6, 30, "#9c9183") +
      r(254, y + 14, 6, 30, "#9c9183");
    for (let k = 0; k < 4; k++) s += r(46 + k * 56, y + 26, 30, 8, p.accent, 'rx="2"');
  }
  return s;
}

function office(p: Palette, label: string, rnd: () => number): string {
  let s = r(0, 0, W, H, p.wall);
  for (let x = 10; x < W; x += 96)
    s += r(x, 30, 84, 120, "#dcebf4", `stroke="${p.wallDark}" stroke-width="4"`);
  s += r(0, 160, W, 6, p.accent);
  s += `<text x="14" y="186" font-family="Arial,Helvetica,sans-serif" font-size="11" font-weight="700" fill="${p.accent}">${esc(label.toUpperCase())}</text>`;
  for (let i = 0; i < 3; i++) {
    const x = 14 + i * 96;
    s +=
      r(x, 232, 84, 8, "#e9e3d9") +
      r(x + 6, 240, 4, 40, "#a39a8d") +
      r(x + 74, 240, 4, 40, "#a39a8d");
    s += r(x + 22, 200 + rnd() * 2, 40, 28, "#2f3440", 'rx="2"') + r(x + 38, 228, 8, 4, "#2f3440");
  }
  s += r(0, 280, W, 120, p.floor);
  return s;
}

function home(_p: Palette, _label: string, rnd: () => number): string {
  let s = r(0, 0, W, 280, "#efe0c8");
  // Window with curtains.
  s += r(150, 30, 120, 120, "#cfe6f2") + r(150, 88, 120, 3, "#fff") + r(208, 30, 3, 120, "#fff");
  s += `<path d="M140 24 q20 70 0 140 h28 q-14 -70 0 -140z" fill="#c0634f"/><path d="M280 24 q-20 70 0 140 h-28 q14 -70 0 -140z" fill="#c0634f"/>`;
  s += r(136, 20, 148, 6, "#8b5a3c");
  // Framed picture and lamp.
  s +=
    r(30, 50, 70, 54, "#fff", 'stroke="#8b5a3c" stroke-width="5"') +
    `<path d="M36 98 l20 -26 l14 16 l10 -10 l14 20z" fill="#7fae7a"/>`;
  s += r(54, 150, 4, 90, "#6d5a49") + `<path d="M38 150 h36 l-8 -26 h-20z" fill="#f2d29b"/>`;
  // Sofa.
  s +=
    r(20, 230, 260, 60, "#6c86a6", 'rx="14"') +
    r(10, 220, 40, 80, "#5c7595", 'rx="12"') +
    r(250, 220, 40, 80, "#5c7595", 'rx="12"');
  s += r(60, 214, 70, 34, `hsl(${30 + rnd() * 20},60%,62%)`, 'rx="8"');
  s += r(0, 280, W, 120, "#b98d66");
  for (let x = 0; x < W; x += 38) s += r(x, 280, 2, 120, "#a77b55");
  return s;
}

function street(_p: Palette, _label: string, rnd: () => number): string {
  let s = r(0, 0, W, 240, "#cfe7f5");
  // Shophouses.
  const colors = ["#e7b75f", "#d97a6a", "#8fb3a3", "#e9d6a7"];
  for (let i = 0; i < 4; i++) {
    const x = i * 78 - 6;
    const h = 150 + rnd() * 30;
    s += r(x, 240 - h, 76, h, colors[i]!);
    s += r(x + 6, 240 - h + 10, 64, 18, i % 2 ? "#c0392b" : "#2e6da4");
    for (let k = 0; k < 2; k++) s += r(x + 10 + k * 32, 240 - h + 40, 24, 30, "#f4f1ea");
    s += r(x + 8, 196, 60, 44, "#6b6158");
  }
  // Power lines.
  s +=
    r(270, 20, 6, 220, "#5d5d5d") +
    `<path d="M0 40 Q150 70 300 34 M0 52 Q150 84 300 46" stroke="#444" fill="none"/>`;
  s += r(0, 240, W, 160, "#7c7f84") + r(0, 240, W, 10, "#c9c6bf");
  for (let x = 20; x < W; x += 60) s += r(x, 320, 30, 4, "#eee");
  // Motorbike.
  s += `<circle cx="70" cy="300" r="14" fill="#222"/><circle cx="130" cy="300" r="14" fill="#222"/><path d="M60 290 h70 l-10 -18 h-40z" fill="#b8322a"/>`;
  return s;
}

const SCENES: Record<SceneKind, (p: Palette, label: string, rnd: () => number) => string> = {
  gate,
  production,
  warehouse,
  lobby,
  workshop,
  canteen,
  office,
  home,
  street,
};

export interface SceneSpec {
  kind: SceneKind;
  hue: number;
  /** Text on the sign in the scene. */
  label: string;
  /** Seed for the scene's details (box colours, trees). Same seed, same scene. */
  seed: string;
}

/** The scene as SVG markup, without the outer svg element. `view` shifts the
 *  camera slightly so each reference photo and selfie frames it differently. */
export function sceneMarkup(spec: SceneSpec, view = 0): string {
  const rnd = seeded(hashStr(spec.seed));
  const body = SCENES[spec.kind](palette(spec.hue), spec.label, rnd);
  const v = seeded(hashStr(`${spec.seed}|view|${view}`));
  const scale = 1 + (view ? 0.04 + v() * 0.08 : 0);
  const dx = view ? (v() - 0.5) * 30 : 0;
  const dy = view ? (v() - 0.5) * 16 : 0;
  const cx = W / 2;
  const cy = H / 2;
  return `<g transform="translate(${cx + dx} ${cy + dy}) scale(${scale}) translate(${-cx} ${-cy})">${body}</g>`;
}

export function wrapSvg(inner: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${inner}</svg>`;
}

const SKIN = ["#f1c7a5", "#e0ac84", "#c98e66", "#b07650", "#8d5a3b"];
const HAIR = ["#1e1a18", "#2b211c", "#3b2a20", "#151515"];
const HIJAB = ["#3d5a80", "#9c5b7a", "#5b7f6a", "#c48a4a", "#7a6aa8", "#2f3640"];

export interface PersonSpec {
  seed: string;
  /** Shirt / uniform colour. */
  shirt: string;
  female: boolean;
}

/** A person in front of the camera, head and shoulders, for selfies. */
export function personMarkup(p: PersonSpec, blur = false): string {
  const rnd = seeded(hashStr(`person|${p.seed}`));
  const skin = SKIN[Math.floor(rnd() * SKIN.length)]!;
  const hair = HAIR[Math.floor(rnd() * HAIR.length)]!;
  const hijab = p.female && rnd() < 0.7 ? HIJAB[Math.floor(rnd() * HIJAB.length)]! : null;
  const glasses = rnd() < 0.18;
  const cx = 150 + (rnd() - 0.5) * 16;
  const cy = 236 + (rnd() - 0.5) * 10;
  let s = "";
  // Shoulders.
  s += `<path d="M${cx - 132} ${H} C${cx - 128} 330 ${cx - 70} 312 ${cx} 312 C${cx + 70} 312 ${cx + 128} 330 ${cx + 132} ${H}z" fill="${p.shirt}"/>`;
  if (hijab) {
    s += `<path d="M${cx - 78} ${H} C${cx - 90} 300 ${cx - 82} 170 ${cx} 164 C${cx + 82} 170 ${cx + 90} 300 ${cx + 78} ${H}z" fill="${hijab}"/>`;
    s += `<ellipse cx="${cx}" cy="${cy + 4}" rx="44" ry="54" fill="${skin}"/>`;
    s += `<path d="M${cx - 50} ${cy - 2} C${cx - 50} ${cy - 70} ${cx + 50} ${cy - 70} ${cx + 50} ${cy - 2} C${cx + 40} ${cy - 46} ${cx - 40} ${cy - 46} ${cx - 50} ${cy - 2}z" fill="${hijab}"/>`;
  } else {
    s += r(cx - 18, cy + 36, 36, 40, skin);
    s += `<ellipse cx="${cx}" cy="${cy}" rx="50" ry="60" fill="${skin}"/>`;
    s += `<ellipse cx="${cx - 50}" cy="${cy + 4}" rx="8" ry="13" fill="${skin}"/><ellipse cx="${cx + 50}" cy="${cy + 4}" rx="8" ry="13" fill="${skin}"/>`;
    if (p.female)
      s += `<path d="M${cx - 56} ${cy + 40} C${cx - 66} ${cy - 70} ${cx + 66} ${cy - 70} ${cx + 56} ${cy + 40} C${cx + 50} ${cy - 20} ${cx - 50} ${cy - 20} ${cx - 56} ${cy + 40}z" fill="${hair}"/>`;
    else
      s += `<path d="M${cx - 52} ${cy - 6} C${cx - 56} ${cy - 76} ${cx + 56} ${cy - 76} ${cx + 52} ${cy - 6} C${cx + 44} ${cy - 40} ${cx - 44} ${cy - 40} ${cx - 52} ${cy - 6}z" fill="${hair}"/>`;
  }
  // Face.
  const ey = cy - 2;
  s += `<path d="M${cx - 26} ${ey - 14} q10 -6 18 0 M${cx + 8} ${ey - 14} q10 -6 18 0" stroke="${hair}" stroke-width="3" fill="none" stroke-linecap="round"/>`;
  s += `<ellipse cx="${cx - 17}" cy="${ey}" rx="4" ry="4.5" fill="#2a1f1a"/><ellipse cx="${cx + 17}" cy="${ey}" rx="4" ry="4.5" fill="#2a1f1a"/>`;
  if (glasses)
    s += `<g fill="none" stroke="#2f2f2f" stroke-width="2.4"><circle cx="${cx - 17}" cy="${ey}" r="11"/><circle cx="${cx + 17}" cy="${ey}" r="11"/><path d="M${cx - 6} ${ey} h12"/></g>`;
  s += `<path d="M${cx} ${ey + 6} q-4 12 2 14" stroke="rgba(0,0,0,0.25)" stroke-width="2" fill="none" stroke-linecap="round"/>`;
  s += `<path d="M${cx - 13} ${ey + 30} q13 9 26 0" stroke="#8a3f35" stroke-width="3" fill="none" stroke-linecap="round"/>`;
  return blur
    ? `<defs><filter id="soft"><feGaussianBlur stdDeviation="4"/></filter></defs><g filter="url(#soft)">${s}</g>`
    : s;
}

/** A front-camera selfie: the scene behind, the person in front. */
export function selfieSvg(
  scene: SceneSpec,
  person: PersonSpec,
  opts: { view: number; dim?: boolean } = { view: 1 },
): string {
  let s = sceneMarkup(scene, opts.view);
  if (opts.dim) s += r(0, 0, W, H, "rgba(10,10,20,0.5)");
  s += personMarkup(person, opts.dim);
  // Soft vignette, like a phone camera.
  s += `<defs><radialGradient id="vig" cx="0.5" cy="0.45" r="0.75"><stop offset="0.6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.28"/></radialGradient></defs>`;
  s += r(0, 0, W, H, "url(#vig)");
  return wrapSvg(s);
}

export function referenceSvg(scene: SceneSpec, view: number): string {
  return wrapSvg(sceneMarkup(scene, view));
}
