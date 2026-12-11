import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Check, FileText, Play, RotateCcw, SearchX, Send } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useApi, useMutation } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { day } from "@/mocks/dates";
import { employeeById } from "@/mocks/data/employees";
import {
  actionsFor,
  getTask,
  moveTask,
  type Task,
  type TaskAction,
  type TaskStatus,
} from "@/lib/api/app-tasks";
import {
  Avatar,
  BottomSheet,
  EmptyState,
  Header,
  ListGroup,
  ListRow,
  PillButton,
  Screen,
  ScreenBody,
  SectionTitle,
  Skeleton,
  SkeletonCard,
  TextAreaField,
  appToast,
  haptic,
} from "@/components/mobile";
import { HistoryPanel, LoadError, SummaryCard } from "@/components/mobile/requests";

/**
 * A task: what it is and where it stands on the plum card, its description,
 * files and what happened to it on the panel, and the next step (start,
 * send for review, approve or send back) in the footer.
 */
export const Route = createFileRoute("/app/tugas/$id")({ component: TaskDetail });

const ACTION_ICON = { start: Play, submit: Send, finish: Check, approve: Check, return: RotateCcw };

function TaskDetail() {
  const { id } = Route.useParams();
  const me = useMe();
  const { t } = useT();
  const q = useApi(() => getTask(id, me.id), [id, me.id]);
  const move = useMutation(moveTask);
  const [returning, setReturning] = useState(false);
  const [note, setNote] = useState("");
  const [noteErr, setNoteErr] = useState<string | null>(null);
  const header = <Header title={t("screen.tugas.id")} backTo="/app/tugas" />;

  if (q.error && !q.data)
    return (
      <Screen header={header}>
        <ScreenBody>
          {/not found/i.test(q.error.message) ? (
            <EmptyState
              icon={SearchX}
              tone="slate"
              title={t("req.notFound")}
              body={t("req.notFoundBody")}
            />
          ) : (
            <LoadError onRetry={q.reload} />
          )}
        </ScreenBody>
      </Screen>
    );
  if (!q.data)
    return (
      <Screen header={header}>
        <ScreenBody>
          <SkeletonCard className="h-[240px]" />
          <Skeleton className="h-[300px] rounded-app-card" />
        </ScreenBody>
      </Screen>
    );

  const x = q.data;
  const actions = actionsFor(x, me.id);
  const run = async (a: TaskAction, n?: string) => {
    haptic();
    try {
      await move.run(x.id, me.id, a, n);
      await q.reload();
      appToast.success(t("task.moved"));
    } catch (err) {
      appToast.error(err instanceof Error ? err.message : t("err.generic.title"));
    }
  };

  const waitingOn =
    x.status === "review" && x.assigneeId === me.id
      ? t("task.waiting", { name: employeeById(x.creatorId)?.firstName ?? "" })
      : x.status !== "done" && x.creatorId === me.id && x.assigneeId !== me.id
        ? t("task.waitingMate", { name: employeeById(x.assigneeId)?.firstName ?? "" })
        : null;

  const footer = actions.length ? (
    actions.length === 2 ? (
      <div className="flex gap-3">
        <PillButton
          variant="secondary"
          icon={RotateCcw}
          className="flex-1"
          onClick={() => setReturning(true)}
        >
          {t("task.a.return")}
        </PillButton>
        <PillButton
          icon={Check}
          className="flex-1"
          loading={move.pending}
          onClick={() => run("approve")}
        >
          {t("task.a.approve")}
        </PillButton>
      </div>
    ) : (
      <PillButton
        block
        icon={ACTION_ICON[actions[0]!]}
        loading={move.pending}
        onClick={() => run(actions[0]!)}
      >
        {t(`task.a.${actions[0]}`)}
      </PillButton>
    )
  ) : waitingOn ? (
    <p className="pb-2 text-center text-app-callout font-medium text-app-ink-2">{waitingOn}</p>
  ) : undefined;

  return (
    <Screen header={header} footer={footer}>
      <ScreenBody>
        <Summary x={x} />
        <HistoryPanel noFooter={!footer}>
          {x.description && (
            <section>
              <SectionTitle title={t("task.d.desc")} />
              <p className="text-[15.5px] leading-[23px] whitespace-pre-line text-app-ink">
                {x.description}
              </p>
            </section>
          )}
          {x.attachments.length > 0 && (
            <section>
              <SectionTitle title={t("task.d.files")} count={x.attachments.length} />
              <ListGroup>
                {x.attachments.map((a) => (
                  <ListRow
                    key={a}
                    leading={
                      <span className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-app-sunken text-app-ink-2">
                        <FileText size={19} />
                      </span>
                    }
                    title={a}
                  />
                ))}
              </ListGroup>
            </section>
          )}
          <Activity x={x} />
        </HistoryPanel>
      </ScreenBody>

      <BottomSheet
        open={returning}
        onOpenChange={setReturning}
        title={t("task.returnTitle")}
        footer={
          <PillButton
            block
            icon={RotateCcw}
            loading={move.pending}
            onClick={async () => {
              if (!note.trim()) {
                setNoteErr(t("task.returnErr"));
                return;
              }
              await run("return", note);
              setReturning(false);
              setNote("");
            }}
          >
            {t("task.a.return")}
          </PillButton>
        }
      >
        <TextAreaField
          value={note}
          maxLength={200}
          placeholder={t("task.returnPh")}
          onChange={(e) => {
            setNote(e.target.value);
            setNoteErr(null);
          }}
          error={noteErr}
        />
      </BottomSheet>
    </Screen>
  );
}

function StatusChip({ status }: { status: TaskStatus }) {
  const { t } = useT();
  const dot = {
    todo: "bg-white/60",
    progress: "bg-[#ffc94d]",
    review: "bg-[#8fb6ff]",
    done: "bg-[#3ccf91]",
  }[status];
  return (
    <span className="inline-flex h-8 items-center gap-2 rounded-full bg-white/14 px-3 text-[13.5px] font-semibold text-white">
      <span className={cn("h-2 w-2 rounded-full", dot)} />
      {t(`task.st.${status}`)}
    </span>
  );
}

function Summary({ x }: { x: Task }) {
  const me = useMe();
  const { t } = useT();
  const f = useFmt();
  const giver = employeeById(x.creatorId);
  const doer = employeeById(x.assigneeId);
  const late = x.status !== "done" && !!x.dueDate && x.dueDate < day(0);
  const name = (id: string, e?: { firstName: string }) =>
    id === me.id ? t("task.d.self") : (e?.firstName ?? "–");
  return (
    <SummaryCard
      plum
      art="task"
      status={<StatusChip status={x.status} />}
      eyebrow={x.project ?? x.code}
      title={x.title}
    >
      {x.needsReview && (
        <p className="mt-1.5 text-[13.5px] text-white/70">
          {t("task.d.reviewBy", { name: giver?.firstName ?? "" })}
        </p>
      )}
      <div className="-mx-2 mt-4 grid grid-cols-3 gap-2 rounded-[18px] bg-white/12 px-4 py-3">
        {[
          [
            t("task.d.due"),
            x.dueDate ? f.dayMonth(x.dueDate) : t("task.d.noDue"),
            late ? "text-[#ffb4b4]" : "",
          ],
          [t("task.d.giver"), name(x.creatorId, giver), ""],
          [t("task.d.assignee"), name(x.assigneeId, doer), ""],
        ].map(([k, v, cls]) => (
          <div key={k} className="min-w-0">
            <p className="truncate text-[12.5px] font-semibold text-white/65">{k}</p>
            <p className={cn("mt-0.5 truncate text-[15px] leading-5 font-bold text-white", cls)}>
              {v}
            </p>
          </div>
        ))}
      </div>
    </SummaryCard>
  );
}

/** What happened to the task, newest first. */
function Activity({ x }: { x: Task }) {
  const { t } = useT();
  const f = useFmt();
  const events = [...x.history].reverse();
  return (
    <section>
      <SectionTitle title={t("task.d.activity")} />
      <ol className="flex flex-col">
        {events.map((ev, i) => {
          const who = employeeById(ev.by);
          return (
            <li key={`${ev.at}-${i}`} className="relative flex gap-3.5 pb-5 last:pb-0">
              {i < events.length - 1 && (
                <span
                  aria-hidden
                  className="absolute top-10 bottom-1 left-[17px] w-0.5 rounded-full bg-app-line"
                />
              )}
              {who ? (
                <Avatar employee={who} size={36} />
              ) : (
                <span className="h-9 w-9 rounded-full bg-app-sunken" />
              )}
              <div className="min-w-0 flex-1 pt-0.5">
                <p
                  className={cn(
                    "text-[15px] leading-5 font-semibold",
                    ev.kind === "returned" ? "text-app-warning" : "text-app-ink",
                  )}
                >
                  {t(`task.ev.${ev.kind}`, { name: who?.firstName ?? "" })}
                </p>
                <p className="text-app-footnote text-app-ink-2">
                  {`${f.date(ev.at)}, ${f.time(ev.at)}`}
                </p>
                {ev.note && (
                  <p className="mt-2 rounded-[14px] bg-app-sunken px-3.5 py-2.5 text-[14.5px] leading-[21px] text-app-ink">
                    “{ev.note}”
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
