import { useEffect } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";
import { CheckCircle2, Clock, Lightbulb, Loader2, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useApi, useMutation } from "@/lib/use-api";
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
import { AnswerRecorder, useCamera } from "@/components/careers/recorder";

export const Route = createFileRoute("/careers/assessment/$token")({
  head: () => ({ meta: [{ title: "Video assessment, SBP Careers" }] }),
  component: Page,
});

function Page() {
  const { token } = Route.useParams();
  const data = useApi(() => getAssessment(token), [token]);
  const camera = useCamera();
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
              <span className="rounded-full bg-white/15 px-2.5 py-1">2 minutes each</span>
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
          ) : d.status === "not-started" || !d.current ? (
            <Intro d={d} token={token} onStart={camera.request} />
          ) : (
            <Question d={d} token={token} camera={camera} />
          )}
        </>
      )}
    </CareersShell>
  );
}

function Intro({
  d,
  token,
  onStart,
}: {
  d: AssessmentSession;
  token: string;
  onStart: () => Promise<void>;
}) {
  const start = useMutation(startAssessment);
  return (
    <div className="space-y-4">
      <CareersCard title={`Hi ${d.firstName}, welcome to your video assessment`}>
        <div className="space-y-4 text-sm text-foreground/85">
          <p>
            You'll answer {d.total} short questions on video, one at a time. You see each question
            only when you start it, and you have up to 2 minutes to answer. You get one take for
            each question: your answer is saved as soon as you stop recording.
          </p>
          <ul className="space-y-2.5">
            <li className="flex gap-2.5">
              <Video className="mt-0.5 h-4 w-4 shrink-0 text-primary" /> Find a quiet, well-lit
              place and look at the camera.
            </li>
            <li className="flex gap-2.5">
              <Clock className="mt-0.5 h-4 w-4 shrink-0 text-primary" /> Set aside about 10 minutes.
              A 3-second countdown runs before each recording.
            </li>
            <li className="flex gap-2.5">
              <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-primary" /> Use real examples from
              your work or school. There are no trick questions.
            </li>
          </ul>
        </div>
      </CareersCard>
      <Button
        size="lg"
        className="h-12 w-full text-base"
        disabled={start.pending}
        onClick={async () => {
          try {
            void onStart();
            await start.run(token);
          } catch (e) {
            toast.error((e as Error).message);
          }
        }}
      >
        {start.pending ? <Loader2 className="animate-spin" /> : <Video />}
        {d.answered ? "Continue the assessment" : "Allow camera and start"}
      </Button>
    </div>
  );
}

function Question({
  d,
  token,
  camera,
}: {
  d: AssessmentSession;
  token: string;
  camera: ReturnType<typeof useCamera>;
}) {
  const save = useMutation(saveAnswer);
  const q = d.current!;
  const { stream, error, asking, request } = camera;

  useEffect(() => {
    if (!stream && !error && !asking) void request();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="space-y-4">
      <div className="flex gap-1.5" aria-hidden>
        {Array.from({ length: d.total }, (_, i) => (
          <span
            key={i}
            className={`h-1.5 flex-1 rounded-full ${i < d.answered ? "bg-success" : i === q.index ? "bg-primary" : "bg-muted"}`}
          />
        ))}
      </div>
      <CareersCard>
        <p className="text-xs font-semibold text-primary">
          Question {q.index + 1} of {d.total}
        </p>
        <h2 className="mt-1.5 text-lg font-semibold leading-snug">{q.question}</h2>
        <p className="mt-1 text-xs text-muted-foreground">Up to 2 minutes</p>
        <div className="mt-4">
          <AnswerRecorder
            key={q.index}
            stream={stream}
            cameraError={error}
            asking={asking}
            onRetryCamera={() => void request()}
            seconds={d.seconds}
            fallbackPath={`/files/recruitment-answer/${d.candidateId}-${q.index}`}
            saving={save.pending}
            onSave={async (a) => {
              try {
                const res = await save.run(token, { index: q.index, ...a });
                toast.success(res.done ? "All answers saved" : `Answer ${q.index + 1} saved`);
                window.scrollTo({ top: 0, behavior: "smooth" });
                return true;
              } catch (e) {
                toast.error((e as Error).message);
                return false;
              }
            }}
          />
        </div>
      </CareersCard>
    </div>
  );
}
