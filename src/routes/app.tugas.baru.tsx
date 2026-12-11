import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { useMutation } from "@/lib/use-api";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { day } from "@/mocks/dates";
import { employeeById } from "@/mocks/data/employees";
import { createTask, taskAssignees, taskProjects, type Task } from "@/lib/api/app-tasks";
import {
  AttachField,
  Avatar,
  DateField,
  Header,
  PillButton,
  Screen,
  ScreenBody,
  SelectField,
  SuccessScreen,
  TextAreaField,
  TextField,
  Toggle,
  appToast,
  type Attachment,
} from "@/components/mobile";
import { ReviewCard } from "@/components/mobile/requests";

/**
 * Buat tugas, Talenta's Create task without the project-management extras:
 * the name, the project, who does it, by when, what it is about and a file.
 * A task for a colleague can ask to be checked before it counts as done.
 */
export const Route = createFileRoute("/app/tugas/baru")({ component: NewTask });

function NewTask() {
  const me = useMe();
  const { t } = useT();
  const f = useFmt();
  const navigate = useNavigate();
  const people = useMemo(() => taskAssignees(me.id), [me.id]);
  const projects = useMemo(() => taskProjects(me.id), [me.id]);

  const [title, setTitle] = useState("");
  const [project, setProject] = useState<string | null>(null);
  const [assignee, setAssignee] = useState(me.id);
  const [due, setDue] = useState<string | null>(null);
  const [desc, setDesc] = useState("");
  const [files, setFiles] = useState<Attachment[]>([]);
  const [review, setReview] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<Task | null>(null);
  const send = useMutation(createTask);
  const self = assignee === me.id;

  const submit = async () => {
    if (!title.trim()) {
      setError(t("task.err.title"));
      document.getElementById("task-title")?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    try {
      const r = await send.run({
        creatorId: me.id,
        assigneeId: assignee,
        title,
        project,
        dueDate: due,
        description: desc,
        attachments: files.map((x) => x.name),
        needsReview: !self && review,
      });
      setSent(r);
    } catch (err) {
      appToast.error(err instanceof Error ? err.message : t("err.generic.title"));
    }
  };

  if (sent) {
    const who = employeeById(sent.assigneeId);
    return (
      <SuccessScreen
        title={t("task.sent")}
        message={
          sent.assigneeId === me.id
            ? t("task.sentSelf")
            : t("task.sentTo", { name: who?.fullName ?? "" })
        }
        primary={{
          label: t("common.done"),
          onClick: () => navigate({ to: "/app/tugas", replace: true }),
        }}
        secondary={{
          label: t("task.view"),
          onClick: () => navigate({ to: "/app/tugas/$id", params: { id: sent.id }, replace: true }),
        }}
      >
        <ReviewCard
          rows={[
            { label: t("task.f.title"), value: sent.title },
            {
              label: t("task.f.assignee"),
              value: sent.assigneeId === me.id ? t("task.f.me") : (who?.fullName ?? ""),
            },
            ...(sent.dueDate
              ? [{ label: t("task.f.due"), value: f.weekdayDate(sent.dueDate) }]
              : []),
          ]}
        />
      </SuccessScreen>
    );
  }

  return (
    <Screen
      header={<Header title={t("screen.tugas.baru")} backTo="/app/tugas" />}
      footer={
        <PillButton block icon={Plus} loading={send.pending} onClick={submit}>
          {t("task.create")}
        </PillButton>
      }
    >
      <ScreenBody className="gap-5">
        <div id="task-title" className="scroll-mt-24">
          <TextField
            label={t("task.f.title")}
            placeholder={t("task.f.titlePh")}
            value={title}
            maxLength={60}
            onChange={(e) => {
              setTitle(e.target.value);
              setError(null);
            }}
            error={error}
            hint={`${title.length}/60`}
          />
        </div>

        <SelectField
          label={t("task.f.assignee")}
          value={assignee}
          onChange={setAssignee}
          options={people.map((p) => ({
            value: p.id,
            label: p.id === me.id ? t("task.f.me") : p.fullName,
            leading: <Avatar employee={p} size={36} />,
          }))}
        />

        {!self && (
          <div className="flex items-center gap-4 rounded-app-field border border-app-line bg-app-surface px-4 py-3.5">
            <div className="min-w-0 flex-1">
              <p className="text-[16px] font-semibold text-app-ink">{t("task.f.review")}</p>
              <p className="text-app-footnote text-app-ink-2">{t("task.f.reviewHint")}</p>
            </div>
            <Toggle checked={review} onChange={setReview} label={t("task.f.review")} />
          </div>
        )}

        <DateField label={t("task.f.due")} optional value={due} onChange={setDue} min={day(0)} />

        <SelectField
          label={t("task.f.project")}
          optional
          placeholder={t("task.f.projectPh")}
          value={project}
          onChange={setProject}
          options={projects.map((p) => ({ value: p, label: p }))}
        />

        <TextAreaField
          label={t("task.f.desc")}
          optional
          value={desc}
          maxLength={300}
          placeholder={t("task.f.descPh")}
          onChange={(e) => setDesc(e.target.value)}
        />

        <AttachField
          label={t("task.f.attach")}
          optional
          value={files}
          onChange={setFiles}
          max={5}
          maxSizeMb={10}
        />
      </ScreenBody>
    </Screen>
  );
}
