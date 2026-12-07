/**
 * Live camera for the clock-in flow: the rear camera for the QR scan, the
 * front camera for the selfie. Never a file picker. Stops the stream when the
 * screen unmounts or the tab is hidden.
 */
import { useCallback, useEffect, useRef, useState } from "react";

export type CameraState = "starting" | "live" | "denied" | "unavailable" | "error";

export function useCamera(facing: "environment" | "user", enabled = true) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [state, setState] = useState<CameraState>("starting");
  const [torch, setTorch] = useState<{ supported: boolean; on: boolean }>({
    supported: false,
    on: false,
  });
  const [attempt, setAttempt] = useState(0);

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    setState("starting");
    if (!navigator.mediaDevices?.getUserMedia) {
      setState("unavailable");
      return;
    }
    navigator.mediaDevices
      .getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: facing },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      })
      .then(async (stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const v = videoRef.current;
        if (v) {
          v.srcObject = stream;
          v.muted = true;
          v.playsInline = true;
          try {
            await v.play();
          } catch {
            /* autoplay is allowed for muted inline video */
          }
        }
        const track = stream.getVideoTracks()[0];
        const caps = (track?.getCapabilities?.() ?? {}) as { torch?: boolean };
        setTorch({ supported: !!caps.torch, on: false });
        setState("live");
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        const name = e instanceof DOMException ? e.name : "";
        setState(
          name === "NotAllowedError" || name === "SecurityError"
            ? "denied"
            : name === "NotFoundError" || name === "OverconstrainedError"
              ? "unavailable"
              : "error",
        );
      });
    return () => {
      cancelled = true;
      stop();
    };
  }, [facing, enabled, attempt, stop]);

  // Release the camera while the tab is in the background.
  useEffect(() => {
    const onHide = () => {
      if (document.hidden) stop();
      else if (enabled) setAttempt((n) => n + 1);
    };
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, [enabled, stop]);

  const toggleTorch = useCallback(async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    const on = !torch.on;
    try {
      await track.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] });
      setTorch((t) => ({ ...t, on }));
    } catch {
      setTorch({ supported: false, on: false });
    }
  }, [torch.on]);

  return {
    videoRef,
    state,
    torch,
    toggleTorch,
    retry: () => setAttempt((n) => n + 1),
    stop,
  };
}

/** Reads QR codes from a playing video: BarcodeDetector where available, else jsQR. */
export function createQrReader() {
  type Detector = { detect: (s: CanvasImageSource) => Promise<{ rawValue: string }[]> };
  let detector: Detector | null = null;
  let jsqr: typeof import("jsqr").default | null = null;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });

  const ready = (async () => {
    const BD = (window as unknown as { BarcodeDetector?: new (o: object) => Detector })
      .BarcodeDetector;
    if (BD) {
      try {
        const formats = await (
          BD as unknown as { getSupportedFormats?: () => Promise<string[]> }
        ).getSupportedFormats?.();
        if (!formats || formats.includes("qr_code")) {
          detector = new BD({ formats: ["qr_code"] });
          return;
        }
      } catch {
        /* fall back */
      }
    }
    jsqr = (await import("jsqr")).default;
  })();

  return async function read(video: HTMLVideoElement): Promise<string | null> {
    await ready;
    if (!video.videoWidth || video.readyState < 2) return null;
    if (detector) {
      try {
        const found = await detector.detect(video);
        return found[0]?.rawValue ?? null;
      } catch {
        detector = null;
        jsqr = (await import("jsqr")).default;
      }
    }
    if (!jsqr || !ctx) return null;
    // Centre square, downscaled: the frame on screen and fast enough for cheap phones.
    const side = Math.min(video.videoWidth, video.videoHeight);
    const size = Math.min(520, side);
    canvas.width = size;
    canvas.height = size;
    ctx.drawImage(
      video,
      (video.videoWidth - side) / 2,
      (video.videoHeight - side) / 2,
      side,
      side,
      0,
      0,
      size,
      size,
    );
    const img = ctx.getImageData(0, 0, size, size);
    return jsqr(img.data, size, size, { inversionAttempts: "attemptBoth" })?.data ?? null;
  };
}

/** Grabs the current frame as a JPEG and measures how bright it is. */
export async function captureFrame(
  video: HTMLVideoElement,
  mirror: boolean,
  /** Width / height of what the screen shows, so the still matches the preview. */
  ratio = 3 / 4,
): Promise<{ blob: Blob; dark: boolean }> {
  const w = video.videoWidth || 720;
  const h = video.videoHeight || 1280;
  const targetRatio = Math.min(0.8, Math.max(0.45, ratio));
  let sw = w;
  let sh = h;
  if (w / h > targetRatio) sw = Math.round(h * targetRatio);
  else sh = Math.round(w / targetRatio);
  const canvas = document.createElement("canvas");
  canvas.width = Math.min(720, sw);
  canvas.height = Math.round(canvas.width / targetRatio);
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  if (mirror) {
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(video, (w - sw) / 2, (h - sh) / 2, sw, sh, 0, 0, canvas.width, canvas.height);
  ctx.setTransform(1, 0, 0, 1, 0, 0);

  // Luminance of the centre (where the face is): mean and spread.
  const cw = Math.round(canvas.width * 0.5);
  const ch = Math.round(canvas.height * 0.5);
  const data = ctx.getImageData((canvas.width - cw) / 2, (canvas.height - ch) / 2, cw, ch).data;
  let sum = 0;
  let sq = 0;
  let n = 0;
  for (let i = 0; i < data.length; i += 16) {
    const y = 0.2126 * data[i]! + 0.7152 * data[i + 1]! + 0.0722 * data[i + 2]!;
    sum += y;
    sq += y * y;
    n++;
  }
  const mean = sum / n;
  const sd = Math.sqrt(Math.max(0, sq / n - mean * mean));
  const blob = await new Promise<Blob>((resolve) =>
    canvas.toBlob((b) => resolve(b ?? new Blob()), "image/jpeg", 0.86),
  );
  return { blob, dark: mean < 38 || sd < 10 };
}
