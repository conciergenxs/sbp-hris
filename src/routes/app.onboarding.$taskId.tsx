import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Check, CheckCircle2, Circle, FileText, ScrollText, UserPen } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { useApi, useMutation } from "@/lib/use-api";
import {
  completeJoinerTask,
  myDocuments,
  myOnboarding,
  reopenJoinerTask,
  reviewerFor,
  type JoinerTask,
  type MyOnboarding,
} from "@/lib/api/app-account";
import { setOnboardingTaskStatus } from "@/lib/api/employees";
import { nextPayday } from "@/lib/api/payroll";
import { employeeById } from "@/mocks/data/employees";
import type { ChecklistTask, TaskStatus } from "@/mocks/employees/store";
import {
  AttachField,
  Avatar,
  DetailRow,
  EmptyState,
  Header,
  IconTile,
  ListGroup,
  ListRow,
  PillButton,
  Screen,
  ScreenBody,
  SegmentedPills,
  SkeletonCard,
  StatusPill,
  appToast,
  haptic,
  type Attachment,
} from "@/components/mobile";
import { useDocViewer } from "@/components/mobile/doc-context";
import { LoadError, Note } from "@/components/mobile/account/bits";
import {
  CONTRACT_ICON,
  JOINER_TASK,
  isJoinerKind,
  taskTitle,
} from "@/components/mobile/account/onboarding";

export const Route = createFileRoute("/app/onboarding/$taskId")({
  component: () => <TaskScreen />,
});

function TaskScreen() {
  const { taskId } = Route.useParams();
  const me = useMe();
  const { t } = useT();
  const q = useApi(() => myOnboarding(me.id), [me.id]);
  const o = q.data;
  const joiner = o && isJoinerKind(taskId) ? o.myTasks.find((x) => x.kind === taskId) : undefined;
  const hr = o?.assigned.find((x) => x.id === taskId) ?? o?.company.find((x) => x.id === taskId);

  if (q.error)
    return (
      <Screen header={<Header title={t("screen.onboarding.taskId")} backTo="/app/onboarding" />}>
        <ScreenBody>
          <LoadError onRetry={q.reload} />
        </ScreenBody>
      </Screen>
    );
  if (!o)
    return (
      <Screen header={<Header title={t("screen.onboarding.taskId")} backTo="/app/onboarding" />}>
        <ScreenBody className="pt-3">
          <SkeletonCard className="h-[200px]" />
        </ScreenBody>
      </Screen>
    );
  if (joiner) return <JoinerTaskScreen task={joiner} />;
  if (hr) return <HrTaskScreen task={hr} o={o} mine={hr.assigneeId === me.id} />;
  return (
    <Screen header={<Header title={t("screen.onboarding.taskId")} backTo="/app/onboarding" />}>
      <EmptyState icon={FileText} title={t("onb.notFound")} body={t("onb.notFoundBody")} />
    </Screen>
  );
}

// ── My own tasks (documents, regulations, profile) ─────────────────────────

function JoinerTaskScreen({ task }: { task: JoinerTask }) {
  const me = useMe();
  const { t, lang } = useT();
  const f = useFmt();
  const navigate = useNavigate();
  const open = useDocViewer();
  const meta = JOINER_TASK[task.kind];
  const complete = useMutation(completeJoinerTask);
  const reopen = useMutation(reopenJoinerTask);
  const docs = useApi(() => myDocuments(me.id), [me.id]);
  // The payday moves for weekends and holidays, so name the real next one.
  const payday = useApi(
    () => (task.kind === "bank" ? nextPayday(me.entityId) : Promise.resolve(null)),
    [task.kind, me.entityId],
  );
  const [files, setFiles] = useState<Attachment[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [opened, setOpened] = useState<string[]>([]);
  const [agree, setAgree] = useState(false);

  const regs = (docs.data?.company ?? []).filter((x) =>
    ["pp-2025", "code-of-conduct", "k3-ppe"].includes(x.id),
  );
  const mustRead = regs.map((r) => r.id);
  const allOpened = mustRead.every((id) => opened.includes(id));

  const profileChecks = [
    { key: "phone", ok: !!me.phone, to: "/app/profil/pribadi" },
    { key: "address", ok: !!me.address, to: "/app/profil/pribadi" },
    { key: "emergency", ok: !!me.emergencyContact.phone, to: "/app/profil/kontak-darurat" },
    { key: "bank", ok: !!me.bank.accountNumber, to: "/app/profil/gaji" },
    { key: "family", ok: true, to: "/app/profil/keluarga" },
  ];

  const finish = async () => {
    if (meta.upload && !files.length && !task.files.length) {
      setError(t("onb.uploadRequired"));
      return;
    }
    if (task.kind === "regulations" && (!allOpened || !agree)) {
      setError(!allOpened ? t("onb.readAll") : t("onb.agreeRequired"));
      return;
    }
    try {
      await complete.run(me.id, task.kind, files);
      haptic("success");
      appToast.success(t(`onb.doneToast.${task.kind}`));
      navigate({ to: "/app/onboarding", replace: true });
    } catch (err) {
      appToast.error((err as Error).message);
    }
  };

  const primaryLabel =
    task.kind === "regulations"
      ? t("onb.confirmRead")
      : task.kind === "profile"
        ? t("onb.confirmProfile")
        : task.kind === "form"
          ? t("onb.openForm")
          : t("onb.send");

  return (
    <Screen
      header={<Header title={t(`onb.task.${task.kind}`)} backTo="/app/onboarding" />}
      footer={
        task.done ? (
          meta.upload ? (
            <PillButton
              block
              variant="secondary"
              loading={reopen.pending}
              onClick={() => reopen.run(me.id, task.kind)}
            >
              {t("onb.replace")}
            </PillButton>
          ) : undefined
        ) : (
          <PillButton
            block
            loading={complete.pending}
            onClick={
              task.kind === "form" ? () => navigate({ to: "/app/onboarding/formulir" }) : finish
            }
          >
            {primaryLabel}
          </PillButton>
        )
      }
    >
      <ScreenBody className="pt-3">
        <section className="rounded-app-card bg-app-surface p-5 text-center shadow-app-card">
          <IconTile icon={meta.icon} tone={meta.tone} size="xl" className="mx-auto" />
          <h1 className="mt-4 text-app-title2 text-app-ink">{t(`onb.task.${task.kind}`)}</h1>
          <p className="mt-1.5 text-app-callout text-app-ink-2">
            {task.kind === "bank" && payday.data
              ? t("onb.why.bankNext", { date: f.weekdayDate(payday.data.date) })
              : t(`onb.why.${task.kind}`)}
          </p>
          <div className="mt-4 flex justify-center">
            {task.done ? (
              <StatusPill tone="success" icon={Check}>
                {t("onb.doneOn", { date: f.dayMonth(task.doneAt!) })}
              </StatusPill>
            ) : (
              <StatusPill tone="pending" live>
                {t("onb.due", { date: f.dayMonth(task.dueDate) })}
              </StatusPill>
            )}
          </div>
        </section>

        {task.files.length > 0 && (
          <ListGroup title={t("onb.sent")}>
            {task.files.map((x) => (
              <ListRow
                key={x.path}
                icon={FileText}
                tone={meta.tone}
                title={x.name}
                subtitle={`${Math.max(1, Math.round(x.size / 1024))} KB`}
                onClick={() =>
                  open({ path: x.path, title: t(`onb.task.${task.kind}`), fileName: x.name })
                }
              />
            ))}
          </ListGroup>
        )}

        {meta.upload && !task.done && (
          <>
            <AttachField
              label={t("onb.upload")}
              hint={t(`onb.uploadHint.${task.kind}`)}
              value={files}
              onChange={(v) => {
                setFiles(v);
                setError(null);
              }}
              max={2}
              error={error}
            />
            <Note>{t("onb.privacy")}</Note>
          </>
        )}

        {task.kind === "regulations" && (
          <>
            <ListGroup title={t("onb.readThese")}>
              {regs.map((r) => {
                const seen = opened.includes(r.id) || task.done;
                return (
                  <ListRow
                    key={r.id}
                    icon={ScrollText}
                    tone="plum"
                    title={r.title[lang]}
                    subtitle={t("doc.pages", { n: r.pages, size: r.size })}
                    onClick={() => {
                      setOpened((o) => (o.includes(r.id) ? o : [...o, r.id]));
                      setError(null);
                      open({ path: r.path, title: r.title[lang], fileName: `${r.id}.pdf` });
                    }}
                    trailing={
                      seen ? (
                        <CheckCircle2 size={22} className="shrink-0 text-app-success" />
                      ) : (
                        <Circle size={22} className="shrink-0 text-app-line" />
                      )
                    }
                    chevron={false}
                  />
                );
              })}
            </ListGroup>
            {!task.done && (
              <button
                type="button"
                onClick={() => {
                  haptic();
                  setAgree((a) => !a);
                  setError(null);
                }}
                aria-pressed={agree}
                className="app-press flex items-start gap-3 rounded-app-card bg-app-surface p-4 text-left shadow-app-card"
              >
                <span
                  className={cn(
                    "mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-[8px] transition-colors",
                    agree ? "bg-app-magenta text-white" : "border-2 border-app-line",
                  )}
                >
                  {agree && <Check size={15} strokeWidth={3} />}
                </span>
                <span className="text-app-callout text-app-ink">{t("onb.agree")}</span>
              </button>
            )}
            {error && (
              <p className="-mt-3 px-1 text-app-footnote font-medium text-app-danger">{error}</p>
            )}
          </>
        )}

        {task.kind === "profile" && (
          <>
            <ListGroup title={t("onb.checkProfile")}>
              {profileChecks.map((c) => (
                <ListRow
                  key={c.key}
                  icon={c.ok ? CheckCircle2 : Circle}
                  tone={c.ok ? "green" : "slate"}
                  title={t(`onb.check.${c.key}`)}
                  to={c.to}
                />
              ))}
            </ListGroup>
            <PillButton
              variant="secondary"
              size="md"
              icon={UserPen}
              className="-mt-3 self-center"
              onClick={() => navigate({ to: "/app/profil/ubah-data" })}
            >
              {t("onb.somethingWrong")}
            </PillButton>
          </>
        )}
      </ScreenBody>
    </Screen>
  );
}

// ── HR plan tasks ──────────────────────────────────────────────────────────

const STATUSES: TaskStatus[] = ["To do", "In progress", "Done"];

function HrTaskScreen({ task, o, mine }: { task: ChecklistTask; o: MyOnboarding; mine: boolean }) {
  const me = useMe();
  const { t } = useT();
  const f = useFmt();
  const open = useDocViewer();
  const set = useMutation(setOnboardingTaskStatus);
  const who = employeeById(task.assigneeId);
  const hr = reviewerFor(me.id);
  const contract = /agreement/i.test(task.title);
  const change = async (s: TaskStatus) => {
    if (!o.plan || s === task.status) return;
    haptic();
    try {
      await set.run(o.plan.id, task.id, s);
      appToast.success(t("onb.statusSaved", { status: t(`onb.status.${s}`) }));
    } catch (err) {
      appToast.error((err as Error).message);
    }
  };
  return (
    <Screen header={<Header title={t("screen.onboarding.taskId")} backTo="/app/onboarding" />}>
      <ScreenBody className="pt-3">
        <section className="rounded-app-card bg-app-surface p-5 text-center shadow-app-card">
          <IconTile
            icon={contract ? CONTRACT_ICON : FileText}
            tone="plum"
            size="xl"
            className="mx-auto"
          />
          <h1 className="mt-4 text-app-title2 text-app-ink">{taskTitle(task.title, t)}</h1>
          <p className="mt-1 text-app-callout text-app-ink-2">{t(`onb.cat.${task.category}`)}</p>
          <div className="mt-4 flex justify-center">
            <StatusPill
              tone={
                task.status === "Done"
                  ? "success"
                  : task.status === "In progress"
                    ? "info"
                    : "neutral"
              }
              icon={task.status === "Done" ? Check : undefined}
            >
              {t(`onb.status.${task.status}`)}
            </StatusPill>
          </div>
        </section>

        {mine && (
          <section>
            <p className="mb-2 px-1 text-[15px] font-semibold text-app-ink">
              {t("onb.yourStatus")}
            </p>
            <SegmentedPills
              value={task.status}
              onChange={change}
              options={STATUSES.map((s) => ({ value: s, label: t(`onb.statusShort.${s}`) }))}
            />
          </section>
        )}

        <ListGroup>
          <DetailRow label={t("onb.due")} value={f.dateLong(task.dueDate)} />
          {task.doneAt && <DetailRow label={t("onb.completed")} value={f.dateLong(task.doneAt)} />}
        </ListGroup>

        {who && (
          <ListGroup title={mine ? t("onb.askHr") : t("onb.handledBy")}>
            <ListRow
              leading={<Avatar employee={mine ? hr : who} size={44} />}
              title={(mine ? hr : who).fullName}
              subtitle={mine ? t("onb.hrHint") : t("onb.handlesThis")}
              to={`/app/org/${(mine ? hr : who).id}`}
            />
          </ListGroup>
        )}

        {contract && (
          <ListGroup>
            <ListRow
              icon={ScrollText}
              tone="plum"
              title={t("onb.contract")}
              subtitle="PDF"
              onClick={() =>
                open({
                  path: `/docs/employee-contract/${me.id}`,
                  title: t("onb.contract"),
                  fileName: `Kontrak-${me.employeeId}.pdf`,
                })
              }
            />
          </ListGroup>
        )}

        {!mine && <Note>{t("onb.readOnly")}</Note>}
      </ScreenBody>
    </Screen>
  );
}
