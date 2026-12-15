/**
 * Employee app (/app) API for Tugas: my tasks, the ones I gave, making one,
 * and moving it along (start, send for review, approve or return, finish).
 */
import { fail, mockRequest, must, newId } from "@/mocks/runtime";
import { day } from "@/mocks/dates";
import { employeeById, type Employee } from "@/mocks/data/employees";
import {
  nextTaskCode,
  projectsFor,
  seedTasksFor,
  tasks,
  teammatesOf,
  type Task,
  type TaskStatus,
} from "@/mocks/app/tasks";
import { synced } from "@/lib/sync";

export type { Task, TaskStatus, TaskEvent } from "@/mocks/app/tasks";

export const ACTIVE: TaskStatus[] = ["todo", "progress", "review"];

export interface TaskOverview {
  mine: Task[];
  given: Task[];
  counts: Record<TaskStatus, number>;
  overdue: number;
  dueToday: number;
}

function ensure(employeeId: string) {
  seedTasksFor(employeeId);
}

const byDue = (a: Task, b: Task) =>
  (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999") || a.title.localeCompare(b.title);

/** Mine (given to me, by anyone) and the ones I gave to others. */
export function taskOverview(employeeId: string): Promise<TaskOverview> {
  return mockRequest(() => {
    ensure(employeeId);
    const mine = tasks.filter((t) => t.assigneeId === employeeId).sort(byDue);
    const given = tasks
      .filter((t) => t.creatorId === employeeId && t.assigneeId !== employeeId)
      .sort(byDue);
    const counts = { todo: 0, progress: 0, review: 0, done: 0 } as Record<TaskStatus, number>;
    for (const t of mine) counts[t.status] += 1;
    const open = mine.filter((t) => t.status !== "done" && t.dueDate);
    return {
      mine,
      given,
      counts,
      overdue: open.filter((t) => t.dueDate! < day(0)).length,
      dueToday: open.filter((t) => t.dueDate === day(0)).length,
    };
  });
}

export function getTask(id: string, employeeId: string): Promise<Task> {
  return mockRequest(() => {
    ensure(employeeId);
    return {
      ...must(
        tasks.find((t) => t.id === id),
        "Task",
      ),
    };
  });
}

/** Who a task can go to: me first, then my teammates. */
export function taskAssignees(employeeId: string): Employee[] {
  const e = employeeById(employeeId);
  if (!e) return [];
  return [e, ...teammatesOf(e).slice(0, 40)];
}

export function taskProjects(employeeId: string): string[] {
  const e = employeeById(employeeId);
  return e ? projectsFor(e) : [];
}

function createTaskAction(input: {
  creatorId: string;
  assigneeId: string;
  title: string;
  project: string | null;
  dueDate: string | null;
  description: string;
  attachments: string[];
  needsReview: boolean;
}): Promise<Task> {
  return mockRequest(() => {
    ensure(input.creatorId);
    if (!input.title.trim()) fail("Give the task a name.");
    must(employeeById(input.assigneeId), "Employee");
    const self = input.assigneeId === input.creatorId;
    const at = new Date().toISOString();
    const t: Task = {
      id: newId("tsk"),
      code: nextTaskCode(),
      title: input.title.trim(),
      project: input.project,
      assigneeId: input.assigneeId,
      creatorId: input.creatorId,
      dueDate: input.dueDate,
      description: input.description.trim(),
      attachments: input.attachments,
      needsReview: !self && input.needsReview,
      status: "todo",
      createdAt: at,
      history: [{ at, by: input.creatorId, kind: "created" }],
    };
    tasks.push(t);
    return t;
  }, 300);
}

export type TaskAction = "start" | "submit" | "finish" | "approve" | "return";

/** What this person can do with the task now. */
export function actionsFor(t: Task, employeeId: string): TaskAction[] {
  const assignee = t.assigneeId === employeeId;
  const giver = t.creatorId === employeeId && !assignee;
  if (assignee && t.status === "todo") return ["start"];
  if (assignee && t.status === "progress") return [t.needsReview ? "submit" : "finish"];
  if (giver && t.status === "review") return ["return", "approve"];
  return [];
}

export function moveTask(
  id: string,
  employeeId: string,
  action: TaskAction,
  note?: string,
): Promise<Task> {
  return mockRequest(() => {
    const t = must(
      tasks.find((x) => x.id === id),
      "Task",
    );
    if (!actionsFor(t, employeeId).includes(action)) fail("This task can't be moved that way now.");
    const at = new Date().toISOString();
    const next: Record<TaskAction, [TaskStatus, Task["history"][number]["kind"]]> = {
      start: ["progress", "started"],
      submit: ["review", "submitted"],
      finish: ["done", "done"],
      approve: ["done", "approved"],
      return: ["progress", "returned"],
    };
    const [status, kind] = next[action];
    t.status = status;
    t.history.push({ at, by: employeeId, kind, note: note?.trim() || undefined });
    return { ...t };
  }, 250);
}

// Shared with the other open tabs (see src/lib/sync.ts).
export const createTask = synced("createTask", createTaskAction);
