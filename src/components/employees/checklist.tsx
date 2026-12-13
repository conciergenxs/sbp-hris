import { useState } from "react";
import { FileText, Loader2, MoreHorizontal, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { StatusBadge } from "@/components/app/status-badge";
import { PersonAvatar } from "@/components/app/person";
import { EmployeePicker, Field, SelectField, errorMessage } from "@/components/employees/fields";
import type { ChecklistTask, TaskStatus } from "@/lib/api/employees";
import { employeeById } from "@/mocks/data/employees";
import { fmtDate } from "@/lib/format";
import { day } from "@/mocks/dates";
import { TAB_LIST, tabItem } from "@/components/app/page";
import { cn } from "@/lib/utils";
import { titleNode } from "@/lib/title-case";

/** Task checklist used by onboarding and offboarding. */
export function Checklist({
  tasks,
  categories,
  locked,
  canRemove,
  onStatus,
  onRemove,
  onAdd,
  newJoinerId,
  subjectLabel = "Employee",
}: {
  tasks: ChecklistTask[];
  categories: string[];
  locked?: boolean;
  canRemove?: boolean;
  onStatus: (taskId: string, status: TaskStatus) => Promise<void>;
  onRemove?: (taskId: string) => Promise<void>;
  onAdd?: (t: {
    title: string;
    category: string;
    assigneeId: string;
    dueDate: string;
  }) => Promise<void>;
  /** The subject employee; tasks assigned to them read "New joiner" / "Employee". */
  newJoinerId?: string;
  /** What to call the subject on their own tasks. */
  subjectLabel?: string;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const groups = categories
    .filter((c) => tasks.some((t) => t.category === c))
    .concat([...new Set(tasks.map((t) => t.category))].filter((c) => !categories.includes(c)));

  const set = async (id: string, s: TaskStatus) => {
    setBusy(id);
    try {
      await onStatus(id, s);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="grid min-w-0 gap-5">
      {groups.map((g) => (
        <div key={g} className="min-w-0">
          <p className="mb-1 text-[14px] font-semibold text-foreground">{g}</p>
          <ul className="divide-y border-y">
            {tasks
              .filter((t) => t.category === g)
              .map((t) => {
                const a = employeeById(t.assigneeId);
                const overdue = t.status !== "Done" && t.dueDate < day(0);
                return (
                  <li key={t.id} className="flex min-h-12 items-center gap-3 py-1.5 text-sm">
                    {busy === t.id ? (
                      <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                    ) : (
                      <Checkbox
                        checked={t.status === "Done"}
                        disabled={locked}
                        onCheckedChange={(v) => set(t.id, v ? "Done" : "To do")}
                        aria-label={`Mark ${t.title} as done`}
                      />
                    )}
                    <span
                      className={cn(
                        "min-w-0 flex-1 truncate",
                        t.status === "Done" && "text-muted-foreground line-through",
                      )}
                      title={t.title}
                    >
                      {titleNode(t.title)}
                    </span>
                    {t.documentPath ? (
                      <a
                        href={t.documentPath}
                        className="inline-flex shrink-0 items-center gap-1 text-[14px] font-medium text-primary hover:underline"
                      >
                        <FileText className="h-3.5 w-3.5" /> Letter
                      </a>
                    ) : null}
                    {t.status === "In progress" ? (
                      <StatusBadge tone="info">In progress</StatusBadge>
                    ) : null}
                    <span className="hidden w-36 shrink-0 items-center gap-1.5 truncate text-[14px] text-muted-foreground sm:inline-flex">
                      {a ? (
                        <PersonAvatar id={a.id} name={a.fullName} hue={a.avatarHue} size={18} />
                      ) : null}
                      <span className="truncate">
                        {t.assigneeId === newJoinerId ? subjectLabel : (a?.fullName ?? "-")}
                      </span>
                    </span>
                    <span className="w-24 shrink-0 text-right text-[14px] tabular">
                      {overdue ? (
                        <span className="font-medium text-danger">{`Due ${fmtDate(t.dueDate).replace(/ \d{4}$/, "")}`}</span>
                      ) : (
                        <span className="text-muted-foreground">
                          {t.status === "Done" && t.doneAt
                            ? fmtDate(t.doneAt).replace(/ \d{4}$/, "")
                            : fmtDate(t.dueDate).replace(/ \d{4}$/, "")}
                        </span>
                      )}
                    </span>
                    {!locked ? (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8 shrink-0"
                            aria-label={`Actions for ${t.title}`}
                          >
                            <MoreHorizontal />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          {(["To do", "In progress", "Done"] as TaskStatus[])
                            .filter((x) => x !== t.status)
                            .map((x) => (
                              <DropdownMenuItem key={x} onClick={() => set(t.id, x)}>
                                Mark as {x.toLowerCase()}
                              </DropdownMenuItem>
                            ))}
                          {canRemove && onRemove ? (
                            <>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                className="text-danger"
                                onClick={async () => {
                                  try {
                                    await onRemove(t.id);
                                    toast.success("Task removed");
                                  } catch (e) {
                                    toast.error(errorMessage(e));
                                  }
                                }}
                              >
                                <Trash2 /> Remove task
                              </DropdownMenuItem>
                            </>
                          ) : null}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    ) : null}
                  </li>
                );
              })}
          </ul>
        </div>
      ))}
      {onAdd && !locked ? (
        adding ? (
          <AddTaskForm
            categories={categories}
            subjectId={newJoinerId}
            subjectLabel={subjectLabel}
            onCancel={() => setAdding(false)}
            onAdd={async (t) => {
              await onAdd(t);
              setAdding(false);
            }}
          />
        ) : (
          <Button
            variant="outline"
            size="sm"
            className="justify-self-start"
            onClick={() => setAdding(true)}
          >
            <Plus /> Add task
          </Button>
        )
      ) : null}
    </div>
  );
}

function AddTaskForm({
  categories,
  onAdd,
  onCancel,
  subjectId,
  subjectLabel,
}: {
  categories: string[];
  /** When set, the task can go to the subject (Talenta: recipient New joiner or PIC). */
  subjectId?: string;
  subjectLabel?: string;
  onAdd: (t: {
    title: string;
    category: string;
    assigneeId: string;
    dueDate: string;
  }) => Promise<void>;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState(categories[0] ?? "Other");
  const [assigneeId, setAssigneeId] = useState<string | null>(null);
  const [toSubject, setToSubject] = useState(false);
  const [dueDate, setDueDate] = useState(day(3));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    const errs: Record<string, string> = {};
    if (!title.trim()) errs.title = "Task name is required.";
    const who = toSubject && subjectId ? subjectId : assigneeId;
    if (!who) errs.assignee = "Choose who does this.";
    if (!dueDate) errs.due = "Set a due date.";
    setErrors(errs);
    if (Object.keys(errs).length || !who) return;
    setBusy(true);
    try {
      await onAdd({ title, category, assigneeId: who, dueDate });
      toast.success("Task added");
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="grid gap-3 rounded-lg bg-muted/40 p-4 sm:grid-cols-2">
      <Field label="Task" required error={errors.title} className="sm:col-span-2">
        <Input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="For example: Issue locker key"
          autoFocus
        />
      </Field>
      <Field label="Category">
        <SelectField
          value={category}
          onChange={setCategory}
          options={categories.map((c) => ({ value: c, label: c }))}
        />
      </Field>
      <Field label="Due date" required error={errors.due}>
        <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
      </Field>
      {subjectId ? (
        <Field label="Who does it" className="sm:col-span-2">
          <div className={cn(TAB_LIST, "w-fit")}>
            {[
              { v: true, l: subjectLabel ?? "Employee" },
              { v: false, l: "PIC" },
            ].map((o) => (
              <button
                key={String(o.v)}
                type="button"
                onClick={() => setToSubject(o.v)}
                className={tabItem(toSubject === o.v)}
              >
                {o.l}
              </button>
            ))}
          </div>
        </Field>
      ) : null}
      {!toSubject || !subjectId ? (
        <Field label="Assignee (PIC)" required error={errors.assignee} className="sm:col-span-2">
          <EmployeePicker value={assigneeId} onChange={setAssigneeId} invalid={!!errors.assignee} />
        </Field>
      ) : null}
      <div className="flex justify-end gap-2 sm:col-span-2">
        <Button size="sm" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button size="sm" onClick={submit} disabled={busy}>
          {busy ? <Loader2 className="animate-spin" /> : null}
          Add task
        </Button>
      </div>
    </div>
  );
}
