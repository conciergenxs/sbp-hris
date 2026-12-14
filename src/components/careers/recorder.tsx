import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, CameraOff, Loader2, RotateCcw, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { resolveMockFileUrl } from "@/mocks/files";
import { fixWebmDuration } from "@/components/recruitment/shared";

/** Front camera and microphone, asked for once per assessment. */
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
        throw new Error("This browser can't record video.");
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
          ? "Camera access was blocked. Allow the camera for this site in your browser settings, then try again."
          : name === "NotFoundError"
            ? "We couldn't find a camera on this device."
            : (e as Error).message || "We couldn't start your camera.",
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

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.max(0, s) % 60).padStart(2, "0")}`;

type Phase = "ready" | "countdown" | "recording" | "review";

export interface SavedAnswer {
  url: string;
  durationSec: number;
  method: "camera" | "upload" | "phone";
}

/** Record, review and save one answer, with a countdown and a time limit. */
export function AnswerRecorder({
  stream,
  cameraError,
  asking,
  onRetryCamera,
  seconds,
  fallbackPath,
  saving,
  onSave,
}: {
  stream: MediaStream | null;
  cameraError: string | null;
  asking: boolean;
  onRetryCamera: () => void;
  seconds: number;
  fallbackPath: string;
  saving: boolean;
  onSave: (a: SavedAnswer) => void;
}) {
  const [phase, setPhase] = useState<Phase>("ready");
  const [count, setCount] = useState(3);
  const [elapsed, setElapsed] = useState(0);
  const [result, setResult] = useState<SavedAnswer | null>(null);
  const live = useRef<HTMLVideoElement>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const timer = useRef<number | null>(null);
  const startedAt = useRef(0);
  const noCamera = !stream && !!cameraError;

  useEffect(() => {
    if (live.current && stream) live.current.srcObject = stream;
  }, [stream, phase]);

  useEffect(
    () => () => {
      if (timer.current) window.clearInterval(timer.current);
      if (recorder.current?.state === "recording") recorder.current.stop();
    },
    [],
  );

  const stop = useCallback(() => {
    if (timer.current) window.clearInterval(timer.current);
    timer.current = null;
    if (recorder.current?.state === "recording") recorder.current.stop();
  }, []);

  const begin = () => {
    setResult(null);
    setElapsed(0);
    setCount(3);
    setPhase("countdown");
    let n = 3;
    timer.current = window.setInterval(() => {
      n -= 1;
      setCount(n);
      if (n > 0) return;
      window.clearInterval(timer.current!);
      startRecording();
    }, 1000);
  };

  const startRecording = () => {
    startedAt.current = Date.now();
    setPhase("recording");
    if (stream) {
      const type = [
        "video/webm;codecs=vp9,opus",
        "video/webm;codecs=vp8,opus",
        "video/webm",
        "video/mp4",
      ].find((t) => MediaRecorder.isTypeSupported(t));
      const rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
      chunks.current = [];
      rec.ondataavailable = (e) => {
        if (e.data.size) chunks.current.push(e.data);
      };
      rec.onstop = () => {
        const blob = new Blob(chunks.current, { type: rec.mimeType || "video/webm" });
        const durationSec = Math.max(1, Math.round((Date.now() - startedAt.current) / 1000));
        setResult({ url: URL.createObjectURL(blob), durationSec, method: "camera" });
        setPhase("review");
      };
      recorder.current = rec;
      rec.start(250);
    }
    timer.current = window.setInterval(() => {
      const s = Math.floor((Date.now() - startedAt.current) / 1000);
      setElapsed(s);
      if (s >= seconds) finish();
    }, 250);
  };

  const finish = () => {
    if (stream) return stop();
    // Without a camera the answer is kept as the clip from the phone recorder.
    if (timer.current) window.clearInterval(timer.current);
    const durationSec = Math.max(1, Math.round((Date.now() - startedAt.current) / 1000));
    setPhase("review");
    void resolveMockFileUrl(fallbackPath).then((url) =>
      setResult({ url, durationSec, method: "phone" }),
    );
  };

  const upload = (f: File | undefined) => {
    if (!f) return;
    setResult({ url: URL.createObjectURL(f), durationSec: 60, method: "upload" });
    setPhase("review");
  };

  const left = seconds - elapsed;

  const hint =
    phase === "ready" && !noCamera
      ? `Start recording when you're ready to answer. You have up to ${Math.round(seconds / 60)} minutes.`
      : phase === "recording"
        ? "Stop recording when you've finished your answer. You can watch it and record again before saving."
        : phase === "review"
          ? "Watch your answer. Re-record to try again, or save it to go to the next question."
          : null;

  return (
    <div className="space-y-3">
      <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-plum-900 sm:aspect-video">
        {phase === "review" ? (
          result ? (
            <video
              key={result.url}
              src={result.url}
              controls
              playsInline
              onLoadedMetadata={(e) => fixWebmDuration(e.currentTarget)}
              className="h-full w-full bg-black object-contain"
              aria-label="Your recorded answer"
            />
          ) : (
            <div className="flex h-full items-center justify-center text-sm text-white/80">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Preparing your answer
            </div>
          )
        ) : stream ? (
          <video
            ref={live}
            autoPlay
            muted
            playsInline
            className="h-full w-full -scale-x-100 object-cover"
            aria-label="Camera preview"
          />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-2 px-6 text-center text-white/85">
            {asking ? (
              <>
                <Loader2 className="h-6 w-6 animate-spin" />
                <p className="text-sm">Allow camera and microphone access to continue</p>
              </>
            ) : cameraError ? (
              <>
                <CameraOff className="h-7 w-7" />
                <p className="text-sm">{cameraError}</p>
              </>
            ) : (
              <>
                <Camera className="h-7 w-7" />
                <p className="text-sm">Starting your camera</p>
              </>
            )}
          </div>
        )}

        {phase === "countdown" ? (
          <div className="absolute inset-0 flex items-center justify-center bg-black/45">
            <span className="text-7xl font-bold text-white tabular" aria-live="assertive">
              {count}
            </span>
          </div>
        ) : null}
        {phase === "recording" ? (
          <div className="absolute left-3 top-3 flex items-center gap-2 rounded-full bg-black/60 px-3 py-1 text-sm font-medium text-white">
            <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-red-500" />
            <span className="tabular" aria-live="polite">
              {fmt(left)} left
            </span>
          </div>
        ) : null}
        {phase === "recording" ? (
          <div className="absolute inset-x-0 bottom-0 h-1 bg-white/20">
            <div
              className="h-full bg-primary transition-[width]"
              style={{ width: `${Math.min(100, (elapsed / seconds) * 100)}%` }}
            />
          </div>
        ) : null}
      </div>

      {noCamera && phase === "ready" ? (
        <div className="space-y-2 rounded-xl border border-warning/25 bg-warning-soft p-3 text-sm text-warning">
          <p>
            You can still answer: upload a video you record on your phone, or answer without a
            camera.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" className="bg-card" onClick={onRetryCamera}>
              <RotateCcw /> Try the camera again
            </Button>
            <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border bg-card px-3 text-sm font-medium text-foreground hover:bg-muted">
              <Upload className="h-4 w-4" /> Upload a Video
              <input
                type="file"
                accept="video/*"
                capture="user"
                className="sr-only"
                onChange={(e) => upload(e.target.files?.[0])}
              />
            </label>
          </div>
        </div>
      ) : null}

      <div className={cn("flex flex-col gap-2 sm:flex-row")}>
        {phase === "ready" ? (
          <Button
            size="lg"
            className="h-12 w-full sm:flex-1"
            disabled={asking || (!stream && !cameraError)}
            onClick={begin}
          >
            {noCamera ? "Answer without camera" : "Start recording"}
          </Button>
        ) : null}
        {phase === "countdown" ? (
          <Button size="lg" variant="outline" className="h-12 w-full sm:flex-1" disabled>
            Recording starts in {count}
          </Button>
        ) : null}
        {phase === "recording" ? (
          <Button
            size="lg"
            variant="outline"
            className="h-12 w-full sm:flex-1 border-danger/30 text-danger hover:text-danger"
            disabled={elapsed < 2}
            onClick={finish}
          >
            Stop recording
          </Button>
        ) : null}
        {phase === "review" ? (
          <>
            <Button
              size="lg"
              variant="outline"
              className="h-12 w-full sm:flex-1"
              disabled={saving}
              onClick={() => setPhase("ready")}
            >
              Re-record
            </Button>
            <Button
              size="lg"
              className="h-12 w-full sm:flex-1"
              disabled={!result || saving}
              onClick={() => result && onSave(result)}
            >
              {saving ? <Loader2 className="animate-spin" /> : null} Save answer and continue
            </Button>
          </>
        ) : null}
      </div>
      {/* What the button does, for someone who has never recorded an answer before. */}
      {hint ? <p className="text-center text-sm text-muted-foreground">{hint}</p> : null}
    </div>
  );
}
