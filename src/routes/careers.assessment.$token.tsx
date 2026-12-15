/**
 * The video assessment, on the nxsync flow:
 * 1. How it works, then a camera and mic check. Start unlocks once both work.
 * 2. Start: a 3-2-1 countdown, then the question appears and recording starts
 *    at the same moment. There is no record button, so nobody can read the
 *    question and look up an answer before recording.
 * 3. A timer runs; Submit answer sends it early, and when time runs out it is
 *    sent automatically. Then the countdown for the next question.
 * Video is required: no upload and no answering without a camera.
 */
import { useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  Camera,
  CameraOff,
  CheckCircle2,
  Circle,
  Clock,
  Loader2,
  Mic,
  Shirt,
  TimerReset,
  TriangleAlert,
  Video,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useApi, useMutation } from "@/lib/use-api";
import { cn } from "@/lib/utils";
import {
  getAssessment,
  markAssessmentOpened,
  saveAnswer,
  startAssessment,
  type AssessmentSession,
} from "@/lib/api/recruitment-careers";
import {
  CareersCard,
  CareersError,
  CareersLoading,
  CareersShell,
  Done,
  RoleHero,
} from "@/components/careers/layout";
import {
  fmtClock,
  LiveVideo,
  recordClip,
  useCamera,
  useMicLevel,
  type Clip,
} from "@/components/careers/recorder";

export const Route = createFileRoute("/careers/assessment/$token")({
  head: () => ({ meta: [{ title: "Video assessment, SBP Careers" }] }),
  component: Page,
});

/** Seconds of "get ready" before each question. */
const COUNTDOWN = 3;
/** Submit answer unlocks after this many seconds, so a stray tap can't send an empty clip. */
const MIN_ANSWER = 3;

function Page() {
  const { token } = Route.useParams();
  const data = useApi(() => getAssessment(token), [token]);
  useEffect(() => {
    void markAssessmentOpened(token);
  }, [token]);
  const d = data.data;
  return (
    <CareersShell ctx={d ? { candidateId: d.candidateId, recruitmentId: d.recruitmentId } : null}>
      {data.error ? (
        <CareersError message={data.error.message} />
      ) : !d ? (
        <CareersLoading />
      ) : (
        <>
          <RoleHero eyebrow="Video assessment" role={d.role} company={d.company} site={d.site}>
            <div className="flex flex-wrap gap-2 text-xs">
              <span className="rounded-full bg-white/15 px-2.5 py-1">{d.total} questions</span>
              <span className="rounded-full bg-white/15 px-2.5 py-1">
                Up to {Math.round(d.seconds / 60)} minutes each
              </span>
              <span className="rounded-full bg-white/15 px-2.5 py-1">
                {d.answered} of {d.total} answered
              </span>
            </div>
          </RoleHero>
          {d.status === "completed" ? (
            <Done icon={<CheckCircle2 />} title="Assessment submitted">
              <p>
                Thank you, {d.firstName}. Our team reviews every answer, and we'll contact you about
                the interview within a few working days.
              </p>
            </Done>
          ) : d.status === "closed" ? (
            <CareersError message="This assessment is closed. Thank you for your interest in SBP Group." />
          ) : (
            <Flow d={d} token={token} />
          )}
        </>
      )}
    </CareersShell>
  );
}

type Phase = "intro" | "countdown" | "answering" | "saving" | "failed";

function Flow({ d, token }: { d: AssessmentSession; token: string }) {
  const camera = useCamera();
  const start = useMutation(startAssessment);
  const save = useMutation(saveAnswer);
  const [phase, setPhase] = useState<Phase>("intro");
  const [count, setCount] = useState(COUNTDOWN);
  const [question, setQuestion] = useState<{ index: number; question: string } | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [flowError, setFlowError] = useState<string | null>(null);
  const clip = useRef<ReturnType<typeof recordClip> | null>(null);
  const pending = useRef<{ index: number; clip: Clip } | null>(null);
  const tick = useRef<number | null>(null);
  // Questions answered so far, kept here so the progress moves as soon as one is sent.
  const [answered, setAnswered] = useState(d.answered);

  const clearTick = () => {
    if (tick.current) window.clearInterval(tick.current);
    tick.current = null;
  };
  useEffect(
    () => () => {
      clearTick();
      clip.current?.cancel();
    },
    [],
  );

  // 3-2-1, then the question is fetched and recording starts together.
  const countdown = () => {
    setFlowError(null);
    setQuestion(null);
    setCount(COUNTDOWN);
    setPhase("countdown");
    let n = COUNTDOWN;
    clearTick();
    tick.current = window.setInterval(() => {
      n -= 1;
      setCount(n);
      if (n > 0) return;
      clearTick();
      void showQuestion();
    }, 1000);
  };

  const showQuestion = async () => {
    const stream = camera.stream;
    if (!stream) return;
    try {
      const s = await getAssessment(token);
      if (!s.current) return;
      clip.current = recordClip(stream);
      setQuestion(s.current);
      setElapsed(0);
      setPhase("answering");
      const startedAt = clip.current.startedAt;
      tick.current = window.setInterval(() => {
        const sec = Math.floor((Date.now() - startedAt) / 1000);
        setElapsed(sec);
        if (sec >= d.seconds) void submit(s.current!.index);
      }, 250);
    } catch {
      setFlowError("Couldn't load the question. Check your connection and try again.");
      setPhase("failed");
    }
  };

  const submit = async (index: number) => {
    clearTick();
    const c = clip.current;
    clip.current = null;
    if (!c) return;
    setPhase("saving");
    pending.current = { index, clip: await c.finish() };
    await send();
  };

  // The take is final; if it can't be sent, the same clip is sent again.
  const send = async () => {
    const p = pending.current;
    if (!p) return;
    setPhase("saving");
    try {
      const res = await save.run(token, {
        index: p.index,
        url: p.clip.url,
        durationSec: p.clip.durationSec,
        method: "camera",
      });
      pending.current = null;
      setAnswered(p.index + 1);
      // The last answer completes the assessment, and the page shows the thank-you.
      if (!res.done) countdown();
    } catch (e) {
      setFlowError((e as Error).message || "Couldn't send your answer.");
      setPhase("failed");
    }
  };

  const begin = async () => {
    try {
      await start.run(token);
      countdown();
    } catch (e) {
      setFlowError((e as Error).message);
    }
  };

  if (phase === "intro")
    return (
      <Intro
        d={d}
        camera={camera}
        starting={start.pending}
        error={flowError}
        onStart={() => void begin()}
      />
    );

  const total = d.total;
  const left = d.seconds - elapsed;
  return (
    <div className="space-y-4">
      <div className="flex gap-1.5" aria-hidden>
        {Array.from({ length: total }, (_, i) => (
          <span
            key={i}
            className={cn(
              "h-1.5 flex-1 rounded-full",
              i < answered ? "bg-success" : i === answered ? "bg-primary" : "bg-muted",
            )}
          />
        ))}
      </div>
      <CareersCard>
        {phase === "answering" && question ? (
          <>
            <p className="text-xs font-semibold text-primary">
              Question {question.index + 1} of {total}
            </p>
            <h2 className="mt-1.5 text-lg font-semibold leading-snug">{question.question}</h2>
          </>
        ) : (
          <>
            <p className="text-xs font-semibold text-primary">
              Question {answered + 1} of {total}
            </p>
            <h2 className="mt-1.5 text-lg font-semibold leading-snug text-muted-foreground">
              {phase === "countdown"
                ? "Get ready. The question appears when the countdown ends."
                : phase === "saving"
                  ? "Sending your answer"
                  : "Something went wrong"}
            </h2>
          </>
        )}

        <div className="mt-4">
          {camera.stream ? (
            <LiveVideo stream={camera.stream}>
              {phase === "countdown" ? (
                <div className="absolute inset-0 flex items-center justify-center bg-black/50">
                  <span className="text-7xl font-bold text-white tabular" aria-live="assertive">
                    {count > 0 ? count : <Loader2 className="h-10 w-10 animate-spin" />}
                  </span>
                </div>
              ) : null}
              {phase === "answering" ? (
                <>
                  <div className="absolute left-3 top-3 flex items-center gap-2 rounded-full bg-black/60 px-3 py-1 text-xs font-medium text-white">
                    <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-red-500" />
                    Recording
                  </div>
                  <div
                    className={cn(
                      "absolute right-3 top-3 rounded-full bg-black/60 px-3 py-1 text-xs font-medium tabular",
                      left <= 15 ? "text-red-300" : "text-white",
                    )}
                    aria-live={left <= 15 ? "polite" : "off"}
                  >
                    {fmtClock(left)} left
                  </div>
                  <div className="absolute inset-x-0 bottom-0 h-1 bg-white/20">
                    <div
                      className="h-full bg-primary transition-[width]"
                      style={{ width: `${Math.min(100, (elapsed / d.seconds) * 100)}%` }}
                    />
                  </div>
                </>
              ) : null}
              {phase === "saving" || phase === "failed" ? (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/60 px-6 text-center text-white">
                  {phase === "saving" ? (
                    <>
                      <Loader2 className="h-6 w-6 animate-spin" />
                      <p className="text-sm">Sending your answer</p>
                    </>
                  ) : (
                    <>
                      <TriangleAlert className="h-6 w-6" />
                      <p className="text-sm">{flowError}</p>
                    </>
                  )}
                </div>
              ) : null}
            </LiveVideo>
          ) : null}
        </div>

        {phase === "answering" ? (
          <div className="mt-4 space-y-2">
            <Button
              size="lg"
              className="h-12 w-full text-base"
              disabled={elapsed < MIN_ANSWER}
              onClick={() => question && void submit(question.index)}
            >
              {question && question.index + 1 === total ? "Submit last answer" : "Submit answer"}
            </Button>
            <p className="text-center text-sm text-muted-foreground">
              Recording. When time runs out, your answer is sent automatically.
            </p>
          </div>
        ) : null}
        {phase === "failed" ? (
          <Button
            size="lg"
            className="mt-4 h-12 w-full text-base"
            onClick={() => (pending.current ? void send() : countdown())}
          >
            Try again
          </Button>
        ) : null}
      </CareersCard>
      <p className="flex items-start justify-center gap-1.5 text-center text-xs text-muted-foreground">
        <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        Stay on this page until you finish. Don't refresh or close the tab.
      </p>
    </div>
  );
}

function Intro({
  d,
  camera,
  starting,
  error,
  onStart,
}: {
  d: AssessmentSession;
  camera: ReturnType<typeof useCamera>;
  starting: boolean;
  error: string | null;
  onStart: () => void;
}) {
  const level = useMicLevel(camera.stream);
  const [heard, setHeard] = useState(false);
  useEffect(() => {
    if (level > 0.12) setHeard(true);
  }, [level]);
  const ready = !!camera.stream && heard;
  const minutes = Math.round(d.seconds / 60);
  const resuming = d.answered > 0;

  return (
    <div className="space-y-4">
      <CareersCard title={`Hi ${d.firstName}, here's how it works`}>
        {resuming ? (
          <p className="mb-4 rounded-lg bg-muted/60 px-3.5 py-3 text-sm">
            You've answered {d.answered} of {d.total} questions, and those answers are saved. Check
            your camera and mic again to continue with question {d.answered + 1}.
          </p>
        ) : null}
        <ol className="space-y-3 text-sm text-foreground/85">
          {[
            [
              Camera,
              "Check your camera and microphone below. Video is required for this assessment.",
            ],
            [
              TimerReset,
              `When you press Start, a ${COUNTDOWN}-second countdown runs. Then the question appears and recording starts at the same moment.`,
            ],
            [
              Clock,
              `You have up to ${minutes} minutes for each of the ${d.total} questions. Press Submit answer when you're done; when time runs out, your answer is sent automatically.`,
            ],
            [
              Video,
              "One take per question: you can't pause, redo or skip. Stay on the page until you finish.",
            ],
            [
              Shirt,
              "Find a quiet, well-lit place, dress neatly, look at the camera and use real examples from your work or school.",
            ],
          ].map(([Icon, text], i) => {
            const I = Icon as typeof Camera;
            return (
              <li key={i} className="flex gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-magenta-soft text-primary">
                  <I className="h-3.5 w-3.5" />
                </span>
                <span className="pt-0.5">{text as string}</span>
              </li>
            );
          })}
        </ol>
      </CareersCard>

      <CareersCard
        title="Check your camera and mic"
        description="Make sure we can see and hear you before you start."
      >
        {camera.stream ? (
          <div className="space-y-3">
            <LiveVideo stream={camera.stream} />
            <div className="flex items-center gap-2.5">
              <Mic className="h-4 w-4 shrink-0 text-plum" />
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-primary transition-[width] duration-75"
                  style={{ width: `${Math.round(level * 100)}%` }}
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
              <Check ok label="Camera is on" />
              <Check
                ok={heard}
                label={heard ? "We can hear you" : "Say something: the bar moves when we hear you"}
              />
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex aspect-[4/3] flex-col items-center justify-center gap-2 rounded-xl bg-plum-900 px-6 text-center text-white/85 sm:aspect-video">
              {camera.asking ? (
                <>
                  <Loader2 className="h-6 w-6 animate-spin" />
                  <p className="text-sm">
                    Allow camera and microphone access when your browser asks
                  </p>
                </>
              ) : camera.error ? (
                <>
                  <CameraOff className="h-7 w-7" />
                  <p className="text-sm">{camera.error}</p>
                </>
              ) : (
                <>
                  <Camera className="h-7 w-7" />
                  <p className="text-sm">Your camera preview shows here</p>
                </>
              )}
            </div>
            <Button
              variant="outline"
              size="lg"
              className="h-11 w-full"
              disabled={camera.asking}
              onClick={() => void camera.request()}
            >
              <Mic /> {camera.error ? "Check again" : "Check camera and mic"}
            </Button>
          </div>
        )}
      </CareersCard>

      {error ? <p className="text-center text-sm text-danger">{error}</p> : null}
      <Button
        size="lg"
        className="h-12 w-full text-base"
        disabled={!ready || starting}
        onClick={onStart}
      >
        {starting ? <Loader2 className="animate-spin" /> : <Video />}
        {resuming ? "Continue the assessment" : "Start assessment"}
      </Button>
      {!ready ? (
        <p className="text-center text-sm text-muted-foreground">
          {camera.stream
            ? "Say something so we can check your microphone."
            : "Check your camera and mic first."}
        </p>
      ) : null}
    </div>
  );
}

function Check({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span
      className={cn("flex items-center gap-1.5", ok ? "text-success" : "text-muted-foreground")}
    >
      {ok ? <CheckCircle2 className="h-4 w-4" /> : <Circle className="h-4 w-4" />}
      {label}
    </span>
  );
}
