import { useState } from "react";
import { FileText, Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PersonAvatar } from "@/components/app/person";
import { EmployeePicker, Field, SelectField, errorMessage } from "@/components/employees/fields";
import type { ChecklistTask, TaskStatus } from "@/lib/api/employees";
import { employeeById } from "@/mocks/data/employees";
import { fmtDate } from "@/lib/format";
import { day } from "@/mocks/dates";
import { cn } from "@/lib/utils";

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
    <div className="grid gap-5">
      {groups.map((g) => (
        <div key={g}>
          <p className="mb-2 text-xs font-semibold text-muted-foreground">{g}</p>
          <ul className="divide-y rounded-lg border">
            {tasks
              .filter((t) => t.category === g)
              .map((t) => {
                const a = employeeById(t.assigneeId);
                const overdue = t.status !== "Done" && t.dueDate < day(0);
                return (
                  <li
                    key={t.id}
                    className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5"
                  >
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
                    <div className="min-w-0 flex-1 basis-48">
                      <p
                        className={cn(
                          "text-sm",
                          t.status === "Done" && "text-muted-foreground line-through",
                        )}
                      >
                        {t.title}
                      </p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-1">
                          {a ? (
                            <PersonAvatar name={a.fullName} hue={a.avatarHue} size={16} />
                          ) : null}
                          {t.assigneeId === newJoinerId ? "Employee" : (a?.fullName ?? "-")}
                        </span>
                        <span className={cn(overdue && "font-medium text-danger")}>
                          {t.status === "Done" && t.doneAt
                            ? `Done ${fmtDate(t.doneAt)}`
                            : `Due ${fmtDate(t.dueDate)}${overdue ? ", overdue" : ""}`}
                        </span>
                        {t.documentPath ? (
                          <a
                            href={t.documentPath}
                            className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                          >
                            <FileText className="h-3 w-3" /> Open letter
                          </a>
                        ) : null}
                      </div>
                    </div>
                    <Select
                      value={t.status}
                      onValueChange={(v) => set(t.id, v as TaskStatus)}
                      disabled={locked}
                    >
                      <SelectTrigger className="h-8 w-[8.5rem] text-xs" aria-label="Task status">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {(["To do", "In progress", "Done"] as TaskStatus[]).map((s) => (
                          <SelectItem key={s} value={s}>
                            {s}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {canRemove && onRemove ? (
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 text-muted-foreground"
                        aria-label={`Remove ${t.title}`}
                        onClick={async () => {
                          try {
                            await onRemove(t.id);
                            toast.success("Task removed");
                          } catch (e) {
                            toast.error(errorMessage(e));
                          }
                        }}
                      >
                        <Trash2 />
                      </Button>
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
}: {
  categories: string[];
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
  const [dueDate, setDueDate] = useState(day(3));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    const errs: Record<string, string> = {};
    if (!title.trim()) errs.title = "Task name is required.";
    if (!assigneeId) errs.assignee = "Choose who does this.";
    if (!dueDate) errs.due = "Set a due date.";
    setErrors(errs);
    if (Object.keys(errs).length || !assigneeId) return;
    setBusy(true);
    try {
      await onAdd({ title, category, assigneeId, dueDate });
      toast.success("Task added");
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="grid gap-3 rounded-lg border bg-muted/30 p-3 sm:grid-cols-2">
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
      <Field label="Assignee (PIC)" required error={errors.assignee} className="sm:col-span-2">
        <EmployeePicker value={assigneeId} onChange={setAssigneeId} invalid={!!errors.assignee} />
      </Field>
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
