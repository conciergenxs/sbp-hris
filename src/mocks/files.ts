import { buildPdf, type PdfDocument } from "@/mocks/pdf";

/**
 * Mock file serving. The API modules still hand out the same kind of paths
 * the real backend served (`/hppy/bast/:id/pdf`, `/fina/files/:id`…); here
 * each path resolves to a document generated in the browser and served as a
 * blob: URL — a PDF, an image, or a short recorded video. Nothing is
 * fetched from anywhere.
 */

export type MockFile =
  | ({ kind: "pdf" } & PdfDocument)
  | { kind: "image"; label: string; hue?: number }
  | { kind: "video"; caption: string }
  /** Anything else generated in the browser: an SVG scene, an uploaded photo, a poster. */
  | { kind: "custom"; build: () => Blob | Promise<Blob> };

const registry = new Map<string, MockFile | (() => MockFile)>();
const cache = new Map<string, Promise<string>>();

function normalize(path: string): string {
  const bare = path
    .replace(/^https?:\/\/[^/]+/, "")
    .split("?")[0]!
    .split("#")[0]!;
  return bare.replace(/\/+$/, "");
}

/** Tells the file server what a path holds. A function is read lazily, at
 *  open time, so the document reflects the latest mock state. */
export function registerMockFile(path: string, file: MockFile | (() => MockFile)): void {
  registry.set(normalize(path), file);
  cache.delete(normalize(path));
}

/** Fallback describers, tried in order when a path wasn't registered. */
const describers: Array<(path: string) => MockFile | null> = [];

export function addMockFileDescriber(describe: (path: string) => MockFile | null): void {
  describers.push(describe);
}

function describe(path: string): MockFile {
  const entry = registry.get(path);
  if (entry) return typeof entry === "function" ? entry() : entry;
  for (const d of describers) {
    const found = d(path);
    if (found) return found;
  }
  const name = path.split("/").filter(Boolean).slice(-2).join(" / ");
  return {
    kind: "pdf",
    title: "Stored document",
    subtitle: name,
    sections: [
      {
        lines: ["Document archived in SBP People."],
      },
    ],
  };
}

function initials(label: string): string {
  return label
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

function buildImage(label: string, hue = 265): Blob {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320" viewBox="0 0 320 320">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
<stop offset="0" stop-color="hsl(${hue},70%,62%)"/><stop offset="1" stop-color="hsl(${(hue + 50) % 360},75%,55%)"/>
</linearGradient></defs>
<rect width="320" height="320" fill="url(#g)"/>
<circle cx="160" cy="128" r="58" fill="rgba(255,255,255,0.25)"/>
<rect x="72" y="200" width="176" height="96" rx="48" fill="rgba(255,255,255,0.25)"/>
<text x="160" y="146" text-anchor="middle" font-family="Inter,Arial,sans-serif" font-size="48" font-weight="700" fill="#fff">${initials(label)}</text>
</svg>`;
  return new Blob([svg], { type: "image/svg+xml" });
}

/** A few seconds of an animated title card, recorded from a canvas — a
 *  stand-in for a candidate's recorded video answer. */
async function buildVideo(caption: string): Promise<Blob> {
  if (typeof MediaRecorder === "undefined") throw new Error("no MediaRecorder");
  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = 360;
  const ctx = canvas.getContext("2d")!;
  const stream = canvas.captureStream(24);
  const type = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm", "video/mp4"].find(
    (t) => MediaRecorder.isTypeSupported(t),
  );
  const recorder = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: recorder.mimeType || "video/webm" }));
  });

  const words = caption.length > 70 ? `${caption.slice(0, 67)}…` : caption;
  const start = performance.now();
  const durationMs = 3000;
  recorder.start();
  await new Promise<void>((resolve) => {
    const draw = () => {
      const t = (performance.now() - start) / durationMs;
      const grad = ctx.createLinearGradient(0, 0, 640, 360);
      grad.addColorStop(0, `hsl(${265 + t * 40},60%,22%)`);
      grad.addColorStop(1, `hsl(${320 + t * 40},60%,18%)`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 640, 360);
      ctx.fillStyle = "rgba(255,255,255,0.12)";
      ctx.beginPath();
      ctx.arc(320, 150, 60 + Math.sin(t * Math.PI * 6) * 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.font = "600 18px Inter, Arial, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("Recorded answer", 320, 255);
      ctx.font = "14px Inter, Arial, sans-serif";
      ctx.fillStyle = "rgba(255,255,255,0.75)";
      ctx.fillText(words, 320, 282);
      if (t < 1) requestAnimationFrame(draw);
      else resolve();
    };
    draw();
  });
  recorder.stop();
  return done;
}

async function build(file: MockFile): Promise<Blob> {
  switch (file.kind) {
    case "pdf":
      return buildPdf(file);
    case "image":
      return buildImage(file.label, file.hue);
    case "video":
      try {
        return await buildVideo(file.caption);
      } catch {
        return buildImage(file.caption);
      }
    case "custom":
      return file.build();
  }
}

/** A blob: URL for an API file path. Cached per path for the session. */
export function resolveMockFileUrl(path: string): Promise<string> {
  const key = normalize(path);
  const hit = cache.get(key);
  if (hit) return hit;
  const promise = build(describe(key)).then((blob) => URL.createObjectURL(blob));
  // Registered-as-function files reflect live state, so don't pin them.
  if (typeof registry.get(key) !== "function") cache.set(key, promise);
  return promise;
}

/** The file as a Blob — for code that renders it itself (the playbook and
 *  payslip viewers). */
export async function resolveMockFileBlob(path: string): Promise<Blob> {
  return build(describe(normalize(path)));
}

/** Whether a path is one the mock file server answers. */
export function isMockFilePath(href: string): boolean {
  const bare = href.replace(/^https?:\/\/[^/]+/, "");
  return /^\/(files|docs)\//.test(bare) && !href.startsWith("http");
}

/**
 * Opens API file paths in plain <a> tags (not just AuthedFileLink) as their
 * generated document. Without it a stray `<a href="/hppy/...">` would land on
 * the app's 404.
 */
export function installMockFileLinkInterceptor(): () => void {
  const onClick = (event: MouseEvent) => {
    if (event.defaultPrevented || event.button !== 0) return;
    const anchor = (event.target as Element | null)?.closest?.("a");
    const href = anchor?.getAttribute("href");
    if (!anchor || !href || !isMockFilePath(href)) return;
    event.preventDefault();
    const tab = window.open("about:blank", "_blank");
    void resolveMockFileUrl(href).then((url) => {
      if (tab) tab.location.href = url;
      else window.location.href = url;
    });
  };
  document.addEventListener("click", onClick, true);
  return () => document.removeEventListener("click", onClick, true);
}

/** `/docs/:kind/:id` — path of a generated document (payslip, letter…). */
export function docPath(kind: string, id: string): string {
  return `/docs/${kind}/${id}`;
}
