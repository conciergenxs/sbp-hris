/**
 * Camera, microphone and recording for the video assessment. Video is
 * required: there is no upload and no answering without a camera.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/** Front camera and microphone, asked for once and kept on for the whole assessment. */
export function useCamera() {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const ref = useRef<MediaStream | null>(null);

  const request = useCallback(async () => {
    setAsking(true);
    setError(null);
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined")
        throw new Error(
          "This browser can't record video. Open the link in Chrome, Safari or Edge on a phone or laptop with a camera.",
        );
      const s = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
        audio: true,
      });
      ref.current = s;
      setStream(s);
    } catch (e) {
      const name = (e as DOMException).name;
      setError(
        name === "NotAllowedError"
          ? "Camera or microphone access was blocked. Allow both for this site in your browser settings, then check again."
          : name === "NotFoundError"
            ? "We couldn't find a camera and microphone on this device. Use a phone or laptop that has both."
            : (e as Error).message || "We couldn't start your camera and microphone.",
      );
    } finally {
      setAsking(false);
    }
  }, []);

  useEffect(
    () => () => {
      ref.current?.getTracks().forEach((t) => t.stop());
    },
    [],
  );

  return { stream, error, asking, request };
}

/** How loud the microphone is right now, from 0 to 1. */
export function useMicLevel(stream: MediaStream | null): number {
  const [level, setLevel] = useState(0);
  useEffect(() => {
    if (!stream?.getAudioTracks().length) return;
    const Ctx =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    ctx.createMediaStreamSource(stream).connect(analyser);
    const buf = new Uint8Array(analyser.fftSize);
    let raf = 0;
    let last = 0;
    const tick = (t: number) => {
      raf = requestAnimationFrame(tick);
      if (t - last < 60) return;
      last = t;
      analyser.getByteTimeDomainData(buf);
      let sum = 0;
      for (const v of buf) sum += ((v - 128) / 128) ** 2;
      setLevel(Math.min(1, Math.sqrt(sum / buf.length) * 5));
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      void ctx.close();
    };
  }, [stream]);
  return level;
}

export interface Clip {
  url: string;
  durationSec: number;
}

/** Starts recording the stream at once; `finish` stops it and hands back the clip. */
export function recordClip(stream: MediaStream) {
  const type = [
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
    "video/mp4",
  ].find((t) => MediaRecorder.isTypeSupported(t));
  const rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
  const chunks: Blob[] = [];
  const startedAt = Date.now();
  rec.ondataavailable = (e) => {
    if (e.data.size) chunks.push(e.data);
  };
  rec.start(250);
  return {
    startedAt,
    finish: () =>
      new Promise<Clip>((resolve) => {
        const done = () =>
          resolve({
            url: URL.createObjectURL(new Blob(chunks, { type: rec.mimeType || "video/webm" })),
            durationSec: Math.max(1, Math.round((Date.now() - startedAt) / 1000)),
          });
        if (rec.state === "inactive") return done();
        rec.onstop = done;
        rec.stop();
      }),
    cancel: () => {
      rec.onstop = null;
      if (rec.state !== "inactive") rec.stop();
    },
  };
}

/** The live, mirrored camera picture. */
export function LiveVideo({
  stream,
  className,
  children,
}: {
  stream: MediaStream;
  className?: string;
  children?: React.ReactNode;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.srcObject = stream;
  }, [stream]);
  return (
    <div
      className={cn(
        "relative aspect-[4/3] overflow-hidden rounded-xl bg-plum-900 sm:aspect-video",
        className,
      )}
    >
      <video
        ref={ref}
        autoPlay
        muted
        playsInline
        className="h-full w-full -scale-x-100 object-cover"
        aria-label="Camera preview"
      />
      {children}
    </div>
  );
}

export const fmtClock = (s: number) =>
  `${Math.floor(Math.max(0, s) / 60)}:${String(Math.max(0, s) % 60).padStart(2, "0")}`;
