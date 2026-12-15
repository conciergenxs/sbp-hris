/**
 * Onboarding (Talenta: Employees › Onboarding). New joiners arrive "Not set
 * up"; HR sets them up with a task template, PICs, forms and documents, starts
 * onboarding (forms and letters go out), follows the to-do list with
 * reminders, and completes it once every task is done.
 */
import { SheetActions } from "@/components/app/sheet-actions";
import { EmploymentStatus } from "@/components/employees/ui";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  BellRing,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Eye,
  FileSignature,
  FileText,
  Loader2,
  MapPin,
  Minus,
  Play,
  Plus,
  Sparkles,
  Upload,
  UserPlus,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { PageHeader, Segmented } from "@/components/app/page";
import { DataTable, type Column } from "@/components/app/data-table";
import { EmployeeCell } from "@/components/app/person";
import { StatusBadge, type Tone } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Checklist } from "@/components/employees/checklist";
import { InlineProgress, RowActions } from "@/components/employees/ui";
import { EmployeePicker, errorMessage, Field } from "@/components/employees/fields";
import {
  addOnboardingTask,
  completeOnboarding,
  listOnboarding,
  removeOnboardingTask,
  setOnboardingTaskStatus,
  type OnboardingRow,
} from "@/lib/api/employees";
import {
  addOnboardingItem,
  uploadOnboardingDocument,
  defaultPics,
  getOnboardingDetail,
  getOnboardingFormAnswers,
  markOnboardingDocumentSigned,
  ONBOARDING_TEMPLATES,
  RECRUITMENT_FORM_ID,
  onboardingCatalog,
  removeOnboardingItem,
  sendOnboardingReminder,
  setUpOnboardingWith,
  startOnboardingAndSend,
  templateTasks,
  type OnboardingPics,
  type OnboardingTemplateKey,
} from "@/lib/api/employees-onboarding";
import { ONB_DOC_IDS, ONB_FORM_IDS, defaultTemplate } from "@/mocks/employees/onboarding-extra";
import { useApi, useMutation } from "@/lib/use-api";
import { useScope, useSession } from "@/lib/session";
import { employeeById, type Employee } from "@/mocks/data/employees";
import { positionName } from "@/mocks/employees/labels";
import { companyColumn, companyName } from "@/components/app/company";
import { fmtDate, fmtRelative } from "@/lib/format";
import { today } from "@/mocks/dates";
import { cn } from "@/lib/utils";
import { titleNode } from "@/lib/title-case";

type View = "Not set up" | "Not started" | "In progress" | "Completed";
const VIEWS: View[] = ["Not set up", "Not started", "In progress", "Completed"];
const CATEGORIES = ["Documents", "BPJS", "Accounts", "Assets", "Orientation", "Other"];

export const Route = createFileRoute("/_app/employees/onboarding")({
  validateSearch: (s: Record<string, unknown>): { open?: string; view?: View } => ({
    open: typeof s.open === "string" ? s.open : undefined,
    view: VIEWS.includes(s.view as View) ? (s.view as View) : undefined,
  }),
  component: Page,
});

/** "just now" / "3 hours ago", for the middle of a sentence. */
const ago = (iso: string) => {
  const s = fmtRelative(iso);
  return s.charAt(0).toLowerCase() + s.slice(1);
};
const daysTo = (d: string) => Math.round((new Date(d).getTime() - today().getTime()) / 86_400_000);

/** The join date on one line; upcoming starts also say how soon ("Starts in 25 days"). */
function JoinCell({ date }: { date?: string }) {
  if (!date) return <span className="text-muted-foreground">-</span>;
  const n = daysTo(date);
  return (
    <span className="inline-flex items-baseline gap-2 whitespace-nowrap">
      <span className="tabular">{fmtDate(date)}</span>
      {n >= 0 ? (
        <span className="text-[12.5px] text-muted-foreground">
          {n > 1 ? `Starts in ${n} days` : n === 1 ? "Starts tomorrow" : "Starts today"}
        </span>
      ) : null}
    </span>
  );
}

const STATUS_TONE: Record<string, Tone> = {
  "Not started": "neutral",
  "In progress": "info",
  Completed: "success",
};

function Page() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const scope = useScope();
  const session = useSession();
  const canEdit = session.role.key === "super-admin" || session.role.key === "hr-admin";
  const { data, loading } = useApi(listOnboarding, []);
  const [settingUp, setSettingUp] = useState<{ ids: string[]; clear?: () => void } | null>(null);
  const [reminding, setReminding] = useState<OnboardingRow | null>(null);
  const [starting, setStarting] = useState<OnboardingRow | null>(null);
  const [completing, setCompleting] = useState<OnboardingRow | null>(null);

  const plans = useMemo(() => (data ? scope.byEmployee(data.plans) : undefined), [data, scope]);
  const notSetUp = useMemo(
    () =>
      data
        ? data.notSetUp
            .filter((e) => scope.visibleEmployee(e))
            .sort((a, b) => a.joinDate.localeCompare(b.joinDate))
        : undefined,
    [data, scope],
  );
  const selected = plans?.find((p) => p.id === search.open);
  const count = (s: View) =>
    s === "Not set up"
      ? (notSetUp?.length ?? 0)
      : (plans?.filter((p) => p.status === s).length ?? 0);
  const view: View = search.view ?? (count("Not set up") ? "Not set up" : "In progress");
  const go = (patch: { open?: string; view?: View }) =>
    navigate({
      to: "/employees/onboarding",
      search: { view, open: undefined, ...patch },
      replace: true,
    });
  const open = (id?: string) => go({ open: id });

  const joiner = (id: string) => employeeById(id);

  const planCols: Column<OnboardingRow>[] = [
    {
      key: "employee",
      header: "New joiner",
      cell: (p) => <EmployeeCell employeeId={p.employeeId} />,
      sort: (p) => joiner(p.employeeId)?.fullName,
      csv: (p) => joiner(p.employeeId)?.fullName,
    },
    companyColumn((p) => joiner(p.employeeId)?.entityId),
    {
      key: "position",
      header: "Position",
      cell: (p) => (
        <span className="block max-w-[150px] truncate">
          {positionName(joiner(p.employeeId)?.positionId)}
        </span>
      ),
      sort: (p) => positionName(joiner(p.employeeId)?.positionId),
      csv: (p) => positionName(joiner(p.employeeId)?.positionId),
    },
    {
      key: "join",
      header: "Join date",
      cell: (p) => <JoinCell date={joiner(p.employeeId)?.joinDate} />,
      sort: (p) => joiner(p.employeeId)?.joinDate,
      csv: (p) => joiner(p.employeeId)?.joinDate,
    },
    {
      key: "progress",
      header: "To-do list",
      cell: (p) => (
        <span className="inline-flex items-center gap-2 whitespace-nowrap">
          <InlineProgress
            value={p.tasks.filter((t) => t.status === "Done").length}
            total={p.tasks.length}
          />
          {p.overdue ? <StatusBadge tone="danger">{`${p.overdue} overdue`}</StatusBadge> : null}
        </span>
      ),
      sort: (p) => p.progress,
      csv: (p) => `${p.progress}%`,
    },
    {
      key: "act",
      header: "",
      align: "right",
      className: "w-px",
      cell: (p) =>
        canEdit && p.status !== "Completed" ? (
          <RowActions>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="sm" className="h-8 gap-1">
                  Action <ChevronDown className="-mr-0.5 opacity-80" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                {p.status === "Not started" ? (
                  <DropdownMenuItem onClick={() => setStarting(p)}>
                    <Play /> Start onboarding
                  </DropdownMenuItem>
                ) : null}
                {p.status === "In progress" ? (
                  <>
                    <DropdownMenuItem onClick={() => setReminding(p)}>
                      <BellRing /> Set reminder
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      disabled={p.tasks.some((t) => t.status !== "Done")}
                      onClick={() => setCompleting(p)}
                    >
                      <CheckCircle2 /> Complete onboarding
                    </DropdownMenuItem>
                  </>
                ) : null}
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => open(p.id)}>
                  <Eye /> View details
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </RowActions>
        ) : null,
    },
  ];

  const nsCols: Column<Employee>[] = [
    {
      key: "employee",
      header: "New joiner",
      cell: (e) => <EmployeeCell employee={e} />,
      sort: (e) => e.fullName,
      csv: (e) => e.fullName,
    },
    companyColumn((e) => e.entityId),
    {
      key: "position",
      header: "Position",
      cell: (e) => (
        <span className="block max-w-[150px] truncate">{positionName(e.positionId)}</span>
      ),
      sort: (e) => positionName(e.positionId),
      csv: (e) => positionName(e.positionId),
    },
    {
      key: "join",
      header: "Join date",
      cell: (e) => <JoinCell date={e.joinDate} />,
      sort: (e) => e.joinDate,
      csv: (e) => e.joinDate,
    },
    {
      key: "status",
      header: "Employment status",
      cell: (e) => (
        <span className="inline-flex items-center gap-2 whitespace-nowrap">
          <EmploymentStatus status={e.status} />
          {e.contractEnd || e.probationEnd ? (
            <span className="text-[13px] text-muted-foreground">
              until {fmtDate(e.contractEnd ?? e.probationEnd)}
            </span>
          ) : null}
        </span>
      ),
      sort: (e) => e.status,
      hideOnMobile: true,
    },
  ];

  const shown = plans?.filter((p) => p.status === view);

  // The view tabs sit in the table toolbar, with search and Filter on the right.
  const tabs = (
    <Segmented
      value={view}
      onChange={(v) => go({ view: v })}
      options={VIEWS.map((v) => ({ value: v, label: v, count: count(v) }))}
    />
  );

  return (
    <div>
      <PageHeader
        title="Onboarding"
        actions={
          canEdit ? (
            <Button variant="outline" asChild>
              <Link to="/employees/new">
                <UserPlus /> Add employee
              </Link>
            </Button>
          ) : null
        }
      />
      <div>
        {view === "Not set up" ? (
          <DataTable
            key="ns"
            layout="detached"
            toolbarStart={tabs}
            rows={notSetUp}
            loading={loading}
            columns={nsCols}
            rowKey={(e) => e.id}
            searchText={(e) => `${e.fullName} ${e.employeeId} ${positionName(e.positionId)}`}
            searchPlaceholder="Search new joiners"
            selectable={canEdit}
            bulkActions={(sel, clear) => (
              <Button size="sm" onClick={() => setSettingUp({ ids: sel.map((e) => e.id), clear })}>
                <ClipboardList /> Set up onboarding
                {sel.length > 1 ? ` for ${sel.length}` : ""}
              </Button>
            )}
            onRowClick={(e) =>
              navigate({ to: "/employees/$employeeId", params: { employeeId: e.id } })
            }
            initialSort={{ key: "join", dir: "asc" }}
            emptyTitle="Every new joiner has an onboarding plan"
            emptyDescription="People added in Employee directory or hired in Recruitment show up here."
          />
        ) : (
          <DataTable
            key={view}
            layout="detached"
            toolbarStart={tabs}
            rows={shown}
            loading={loading}
            columns={planCols}
            rowKey={(p) => p.id}
            searchText={(p) =>
              `${joiner(p.employeeId)?.fullName} ${joiner(p.employeeId)?.employeeId} ${positionName(joiner(p.employeeId)?.positionId)}`
            }
            searchPlaceholder="Search new joiners"
            onRowClick={(p) => open(p.id)}
            initialSort={{ key: "join", dir: view === "Completed" ? "desc" : "asc" }}
            emptyTitle={
              view === "Completed"
                ? "No completed onboarding yet"
                : view === "Not started"
                  ? "Nothing waiting to start"
                  : "No onboarding in progress"
            }
          />
        )}
      </div>

      <OnboardingSheet
        plan={selected}
        onClose={() => open(undefined)}
        canEdit={canEdit}
        onStart={setStarting}
        onRemind={setReminding}
        onComplete={setCompleting}
      />
      <SetUpDialog
        ids={settingUp?.ids ?? []}
        open={!!settingUp}
        onOpenChange={(v) => !v && setSettingUp(null)}
        onDone={(n) => {
          settingUp?.clear?.();
          setSettingUp(null);
          toast.success(`Onboarding set up for ${n} ${n === 1 ? "new joiner" : "new joiners"}`);
          go({ view: "Not started" });
        }}
      />
      <ConfirmStart plan={starting} onClose={() => setStarting(null)} />
      <ConfirmReminder plan={reminding} onClose={() => setReminding(null)} />
      <ConfirmComplete plan={completing} onClose={() => setCompleting(null)} />
    </div>
  );
}

// ── Set up ────────────────────────────────────────────────────────────────

function SetUpDialog({
  ids,
  open,
  onOpenChange,
  onDone,
}: {
  ids: string[];
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onDone: (n: number) => void;
}) {
  const setUp = useMutation(setUpOnboardingWith);
  const single = ids.length === 1 ? employeeById(ids[0]) : undefined;
  const catalog = useMemo(() => {
    const c = onboardingCatalog();
    const first = (ids: string[]) => (a: { id: string }, b: { id: string }) =>
      Number(ids.includes(b.id)) - Number(ids.includes(a.id));
    return {
      forms: [...c.forms].sort(first(ONB_FORM_IDS)),
      documents: [...c.documents].sort(first(ONB_DOC_IDS)),
    };
  }, []);
  const [template, setTemplate] = useState<OnboardingTemplateKey | "auto">("auto");
  const [pics, setPics] = useState<OnboardingPics | null>(null);
  const [formIds, setFormIds] = useState<string[]>(ONB_FORM_IDS);
  const [docIds, setDocIds] = useState<string[]>(ONB_DOC_IDS);

  useEffect(() => {
    if (!open) return;
    setTemplate(single ? defaultTemplate(single.id) : "auto");
    setPics(single ? defaultPics(single.id) : null);
    setFormIds(ONB_FORM_IDS);
    setDocIds(ONB_DOC_IDS);
  }, [open, single]);

  const tasks =
    single && template !== "auto" ? templateTasks(single, template, pics ?? undefined) : [];
  const toggle = (list: string[], id: string, on: boolean) =>
    on ? [...list, id] : list.filter((x) => x !== id);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {single
              ? `Set up onboarding for ${single.fullName}`
              : `Set up onboarding for ${ids.length} new joiners`}
          </DialogTitle>
          <DialogDescription>
            Nothing is sent yet. Review it in the details, then start onboarding to send the forms
            and documents.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-6">
          <section>
            <p className="mb-2 text-sm font-semibold">Task Template</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {!single ? (
                <TemplateCard
                  on={template === "auto"}
                  onClick={() => setTemplate("auto")}
                  name="Match each role"
                  description="Office staff get the office list, factory and warehouse staff the floor list."
                />
              ) : null}
              {ONBOARDING_TEMPLATES.map((t) => (
                <TemplateCard
                  key={t.key}
                  on={template === t.key}
                  onClick={() => setTemplate(t.key)}
                  name={t.name}
                  description={t.description}
                />
              ))}
            </div>
          </section>

          {single && pics ? (
            <section>
              <p className="mb-1 text-sm font-semibold">PICs</p>
              <p className="mb-3 text-[13px] text-muted-foreground">
                Who picks up the tasks that aren't the new joiner's own.
              </p>
              <div className="grid gap-3 [&>div]:grid-cols-[9rem_minmax(0,1fr)] [&>div]:items-center [&>div]:gap-3">
                <Field label="HR">
                  <EmployeePicker
                    value={pics.hrId}
                    onChange={(v) => v && setPics({ ...pics, hrId: v })}
                  />
                </Field>
                <Field label="GA (assets)">
                  <EmployeePicker
                    value={pics.gaId}
                    onChange={(v) => v && setPics({ ...pics, gaId: v })}
                  />
                </Field>
                <Field label="Buddy or manager">
                  <EmployeePicker
                    value={pics.buddyId}
                    onChange={(v) => v && setPics({ ...pics, buddyId: v })}
                  />
                </Field>
              </div>
              {tasks.length ? (
                <p className="mt-3 text-[13px] text-muted-foreground">
                  {tasks.length} tasks: {tasks.filter((t) => t.assigneeId === single.id).length} for{" "}
                  {single.firstName}, the rest for the PICs.
                </p>
              ) : null}
            </section>
          ) : (
            <p className="rounded-lg bg-muted/50 px-4 py-3 text-sm text-muted-foreground">
              Each new joiner gets their own site HR, site GA and manager as PICs. Change them per
              person in the details.
            </p>
          )}

          <section className="grid gap-5 sm:grid-cols-2">
            <div>
              <p className="mb-2 text-sm font-semibold">Forms</p>
              <div className="space-y-2">
                {catalog.forms.map((f) => (
                  <label key={f.id} className="flex items-start gap-2.5 text-sm">
                    <Checkbox
                      className="mt-0.5"
                      checked={formIds.includes(f.id)}
                      onCheckedChange={(v) => setFormIds((l) => toggle(l, f.id, !!v))}
                    />
                    <span>{f.name}</span>
                  </label>
                ))}
              </div>
            </div>
            <div>
              <p className="mb-2 text-sm font-semibold">Documents</p>
              <div className="space-y-2">
                {catalog.documents.map((d) => (
                  <label key={d.id} className="flex items-start gap-2.5 text-sm">
                    <Checkbox
                      className="mt-0.5"
                      checked={docIds.includes(d.id)}
                      onCheckedChange={(v) => setDocIds((l) => toggle(l, d.id, !!v))}
                    />
                    <span>{d.name}</span>
                  </label>
                ))}
              </div>
            </div>
          </section>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={setUp.pending}
            onClick={async () => {
              try {
                const n = await setUp.run({
                  employeeIds: ids,
                  templateKey: template === "auto" ? undefined : template,
                  pics: pics ?? undefined,
                  formIds,
                  documentIds: docIds,
                });
                onDone(n);
              } catch (e) {
                toast.error(errorMessage(e));
              }
            }}
          >
            {setUp.pending ? <Loader2 className="animate-spin" /> : <ClipboardList />} Set up
            onboarding
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function TemplateCard({
  on,
  onClick,
  name,
  description,
}: {
  on: boolean;
  onClick: () => void;
  name: string;
  description: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={cn(
        "rounded-lg border px-4 py-3 text-left transition-colors",
        on ? "border-primary bg-magenta-soft/50" : "hover:border-primary/40 hover:bg-muted/40",
      )}
    >
      <span className="block text-sm font-medium">{name}</span>
      <span className="mt-0.5 block text-[13px] text-muted-foreground">{description}</span>
    </button>
  );
}

// ── Confirmations ─────────────────────────────────────────────────────────

function ConfirmShell({
  open,
  onClose,
  title,
  description,
  confirm,
  busy,
  onConfirm,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description: string;
  confirm: string;
  busy: boolean;
  onConfirm: () => Promise<void>;
  children?: ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{titleNode(title)}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {children}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={busy}
            onClick={async () => {
              try {
                await onConfirm();
                onClose();
              } catch (e) {
                toast.error(errorMessage(e));
              }
            }}
          >
            {busy ? <Loader2 className="animate-spin" /> : null}
            {confirm}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ConfirmStart({ plan: p, onClose }: { plan: OnboardingRow | null; onClose: () => void }) {
  const session = useSession();
  const start = useMutation(startOnboardingAndSend);
  const e = employeeById(p?.employeeId);
  return (
    <ConfirmShell
      open={!!p}
      onClose={onClose}
      title={`Start onboarding for ${e?.fullName ?? ""}?`}
      description="The forms go to the new joiner and the documents are generated and sent for signing. After this, tasks, forms and documents can no longer be removed."
      confirm="Start onboarding"
      busy={start.pending}
      onConfirm={async () => {
        if (!p) return;
        await start.run(p.id, session.employee.id);
        toast.success(`Onboarding started for ${e?.fullName}. Forms and documents sent.`);
      }}
    />
  );
}

function ConfirmReminder({
  plan: p,
  onClose,
}: {
  plan: OnboardingRow | null;
  onClose: () => void;
}) {
  const send = useMutation(sendOnboardingReminder);
  const open = p ? p.tasks.filter((t) => t.status !== "Done") : [];
  const people = new Set(open.map((t) => t.assigneeId));
  return (
    <ConfirmShell
      open={!!p}
      onClose={onClose}
      title="Send a reminder?"
      description="The new joiner and every PIC with an open task get a push notification and an email listing what's left."
      confirm="Send reminder"
      busy={send.pending}
      onConfirm={async () => {
        if (!p) return;
        const r = await send.run(p.id);
        toast.success(
          `Reminder sent to ${r.people} ${r.people === 1 ? "person" : "people"} about ${r.tasks} open ${r.tasks === 1 ? "task" : "tasks"}`,
        );
      }}
    >
      {p ? (
        <ul className="divide-y rounded-lg border text-sm">
          {[...people].map((id) => {
            const a = employeeById(id);
            const n = open.filter((t) => t.assigneeId === id).length;
            return (
              <li key={id} className="flex items-center justify-between gap-3 px-3 py-2">
                {a ? (
                  <EmployeeCell
                    employee={a}
                    size={26}
                    link={false}
                    sub={id === p.employeeId ? "New joiner" : positionName(a.positionId)}
                  />
                ) : null}
                <span className="shrink-0 text-[13px] text-muted-foreground">
                  {n} open {n === 1 ? "task" : "tasks"}
                </span>
              </li>
            );
          })}
        </ul>
      ) : null}
    </ConfirmShell>
  );
}

function ConfirmComplete({
  plan: p,
  onClose,
}: {
  plan: OnboardingRow | null;
  onClose: () => void;
}) {
  const complete = useMutation(completeOnboarding);
  const e = employeeById(p?.employeeId);
  return (
    <ConfirmShell
      open={!!p}
      onClose={onClose}
      title={`Complete onboarding for ${e?.fullName ?? ""}?`}
      description="Every task is done. The onboarding moves to Completed and the record stays in their history."
      confirm="Complete onboarding"
      busy={complete.pending}
      onConfirm={async () => {
        if (!p) return;
        await complete.run(p.id);
        toast.success(`Onboarding completed for ${e?.fullName}`);
      }}
    />
  );
}

// ── Detail ────────────────────────────────────────────────────────────────

type Section = "tasks" | "forms" | "documents" | "location";

function OnboardingSheet({
  plan: p,
  onClose,
  canEdit,
  onStart,
  onRemind,
  onComplete,
}: {
  plan?: OnboardingRow;
  onClose: () => void;
  canEdit: boolean;
  onStart: (p: OnboardingRow) => void;
  onRemind: (p: OnboardingRow) => void;
  onComplete: (p: OnboardingRow) => void;
}) {
  const [section, setSection] = useState<Section>("tasks");
  const status = useMutation(setOnboardingTaskStatus);
  const add = useMutation(addOnboardingTask);
  const remove = useMutation(removeOnboardingTask);
  const addItem = useMutation(addOnboardingItem);
  const upload = useMutation(uploadOnboardingDocument);
  const removeItem = useMutation(removeOnboardingItem);
  const sign = useMutation(markOnboardingDocumentSigned);
  const detail = useApi(() => (p ? getOnboardingDetail(p.id) : Promise.resolve(null)), [p?.id]);
  const catalog = useMemo(() => onboardingCatalog(), []);
  const [adding, setAdding] = useState<"form" | "document" | null>(null);
  const [answersOf, setAnswersOf] = useState<{ formId: string; at: string | null } | null>(null);
  useEffect(() => setSection("tasks"), [p?.id]);

  const e = employeeById(p?.employeeId);
  const x = detail.data?.extras;
  const loc = detail.data?.location;
  const done = p ? p.tasks.filter((t) => t.status === "Done").length : 0;
  const allDone = p ? p.tasks.every((t) => t.status === "Done") : false;
  const editable = canEdit && p?.status !== "Completed";
  const removable = canEdit && p?.status === "Not started";
  const formName = (id: string) =>
    id === RECRUITMENT_FORM_ID
      ? "Employee data form"
      : (catalog.forms.find((f) => f.id === id)?.name ?? id);
  const docName = (id: string) =>
    x?.documents.find((d) => d.templateId === id)?.name ??
    catalog.documents.find((d) => d.id === id)?.name ??
    id;
  const template = ONBOARDING_TEMPLATES.find((t) => t.key === x?.templateKey);

  return (
    <Sheet open={!!p} onOpenChange={(v) => !v && onClose()}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-2xl">
        {p && e ? (
          <>
            <SheetHeader className="space-y-3 border-b px-6 pb-4 pt-5 text-left">
              <div className="flex items-center gap-3 pr-10">
                <EmployeeCell
                  employee={e}
                  size={44}
                  sub={`${positionName(e.positionId)}, ${companyName(e.entityId)}`}
                />
              </div>
              <SheetTitle className="sr-only">Onboarding for {e.fullName}</SheetTitle>
              <div className="flex flex-wrap items-center gap-2 text-[13px] text-muted-foreground">
                <StatusBadge tone={STATUS_TONE[p.status] ?? "neutral"}>{p.status}</StatusBadge>
                <span>
                  {daysTo(e.joinDate) > 0 ? "Starts" : "Joined"} {fmtDate(e.joinDate)}
                  {template ? `, ${template.name.toLowerCase()} template` : ""}
                </span>
                {x?.fromRecruitment ? (
                  <Link
                    to="/recruitment/jobs/$jobId"
                    params={{ jobId: x.fromRecruitment.recruitmentId }}
                    search={{ candidate: x.fromRecruitment.candidateId }}
                    className="font-medium text-primary hover:underline"
                  >
                    Hired through Recruitment
                  </Link>
                ) : null}
                <SheetDescription className="sr-only">
                  Tasks, forms, documents and work location for {e.fullName}
                </SheetDescription>
              </div>
              <div>
                <div className="mb-1 flex justify-between text-[13px] text-muted-foreground">
                  <span>
                    {done} of {p.tasks.length} tasks done
                  </span>
                  {x?.reminderAt && p.status === "In progress" ? (
                    <span>Last reminder {ago(x.reminderAt)}</span>
                  ) : null}
                </div>
                <Progress value={p.progress} className="h-2" />
              </div>
            </SheetHeader>

            <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
              {p.status === "Completed" ? (
                <div className="mb-5 flex items-center gap-2 rounded-lg bg-success-soft px-3.5 py-3 text-sm text-success">
                  <Sparkles className="h-4 w-4" /> Completed on {fmtDate(p.completedAt)}.
                </div>
              ) : p.status === "Not started" ? (
                <div className="mb-5 rounded-lg bg-muted/60 px-3.5 py-3 text-sm text-muted-foreground">
                  {x?.fromRecruitment
                    ? `Picks up from Recruitment: the employee data form, signed offer letter, KTP and KK are already in. Starting onboarding sends what's left.`
                    : "Review the list below. Starting onboarding sends the forms and documents; after that nothing can be removed."}
                </div>
              ) : null}

              <Segmented
                variant="pill"
                className="mb-5"
                value={section}
                onChange={setSection}
                options={[
                  { value: "tasks", label: "To-do list", count: p.tasks.length },
                  { value: "forms", label: "Forms", count: x?.forms.length },
                  { value: "documents", label: "Documents", count: x?.documents.length },
                  { value: "location", label: "Work location" },
                ]}
              />

              {section === "tasks" ? (
                <Checklist
                  tasks={p.tasks}
                  categories={CATEGORIES}
                  newJoinerId={e.id}
                  subjectLabel="New joiner"
                  locked={!editable}
                  canRemove={removable}
                  onStatus={async (taskId, s) => {
                    await status.run(p.id, taskId, s);
                  }}
                  onRemove={async (taskId) => {
                    await remove.run(p.id, taskId);
                  }}
                  onAdd={
                    editable
                      ? async (t) => {
                          await add.run(p.id, t);
                        }
                      : undefined
                  }
                />
              ) : null}

              {section === "forms" && x ? (
                <ItemList
                  empty="No forms. Add the new joiner data form so HR gets bank and BPJS details before day one."
                  items={x.forms.map((f) => ({
                    id: f.formId,
                    icon: <ClipboardList className="h-4 w-4" />,
                    name: formName(f.formId),
                    status: f.status,
                    tone:
                      f.status === "Submitted"
                        ? "success"
                        : f.status === "Sent"
                          ? "info"
                          : "neutral",
                    meta:
                      f.status === "Submitted" && f.formId === RECRUITMENT_FORM_ID
                        ? `Filled in during Recruitment, ${ago(f.at!)}`
                        : f.status === "Submitted"
                          ? `Answered ${ago(f.at!)}`
                          : f.status === "Sent"
                            ? `Sent ${ago(f.at!)}, waiting for answers`
                            : "Sent to the app when onboarding starts",
                    action:
                      f.status === "Submitted" ? (
                        <button
                          type="button"
                          onClick={() => setAnswersOf({ formId: f.formId, at: f.at })}
                          className="cursor-pointer text-[13px] font-medium text-primary hover:underline"
                        >
                          View answers
                        </button>
                      ) : null,
                  }))}
                  onRemove={
                    removable
                      ? async (id) => {
                          await removeItem.run(p.id, "form", id);
                        }
                      : undefined
                  }
                  onAdd={editable ? () => setAdding("form") : undefined}
                  addLabel="Add form"
                />
              ) : null}

              {section === "documents" && x ? (
                <ItemList
                  empty="No documents. Add the employment agreement so it goes out for signing."
                  items={x.documents.map((d) => ({
                    id: d.templateId,
                    icon: <FileSignature className="h-4 w-4" />,
                    name: docName(d.templateId),
                    status: d.status,
                    tone:
                      d.status === "Signed" || d.status === "Uploaded"
                        ? "success"
                        : d.status === "Sent for signing"
                          ? "info"
                          : "neutral",
                    meta: d.templateId.startsWith("recruit-")
                      ? `From Recruitment, uploaded ${ago(d.at!)}`
                      : d.status === "Not sent"
                        ? "Generated and sent when onboarding starts"
                        : `${d.status === "Signed" ? "Signed" : d.status === "Uploaded" ? "Uploaded" : "Sent"} ${ago(d.at!)}`,
                    action: (
                      <span className="flex items-center gap-3">
                        {d.path ? (
                          <a
                            href={d.path}
                            className="inline-flex items-center gap-1 text-[13px] font-medium text-primary hover:underline"
                          >
                            <FileText className="h-3.5 w-3.5" /> View
                          </a>
                        ) : null}
                        {canEdit && d.status === "Sent for signing" ? (
                          <button
                            type="button"
                            className="text-[13px] font-medium text-primary hover:underline"
                            onClick={async () => {
                              try {
                                await sign.run(p.id, d.templateId);
                                toast.success(`${docName(d.templateId)} marked as signed`);
                              } catch (err) {
                                toast.error(errorMessage(err));
                              }
                            }}
                          >
                            Mark as Signed
                          </button>
                        ) : null}
                      </span>
                    ),
                  }))}
                  onRemove={
                    removable
                      ? async (id) => {
                          await removeItem.run(p.id, "document", id);
                        }
                      : undefined
                  }
                  onAdd={editable ? () => setAdding("document") : undefined}
                  addLabel="Upload document"
                />
              ) : null}

              {section === "location" ? (
                loc ? (
                  <div className="rounded-xl border p-4">
                    <div className="flex items-start gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-plum/10 text-plum">
                        <MapPin className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="font-medium">{loc.site}</p>
                        <p className="mt-0.5 text-[13px] text-muted-foreground">{loc.address}</p>
                      </div>
                    </div>
                    <dl className="mt-4 grid grid-cols-2 gap-4 text-sm">
                      <div>
                        <dt className="text-[12px] text-muted-foreground">Clock-in Radius</dt>
                        <dd className="mt-0.5">{loc.radius} m around the site pin</dd>
                      </div>
                      <div>
                        <dt className="text-[12px] text-muted-foreground">Work Schedule</dt>
                        <dd className="mt-0.5">{loc.schedule}</dd>
                      </div>
                    </dl>
                    <div className="mt-4 flex flex-wrap gap-4 border-t pt-3 text-[13px] font-medium">
                      <a
                        href={`https://www.google.com/maps?q=${loc.lat},${loc.lng}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-primary hover:underline"
                      >
                        Open in Google Maps
                      </a>
                      <Link to="/settings/locations" className="text-primary hover:underline">
                        View location settings
                      </Link>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed p-5 text-sm">
                    <p className="font-medium">No work location yet</p>
                    <p className="mt-1 text-muted-foreground">
                      Set the site pin and radius so {e.firstName} can clock in from the mobile app
                      on day one.
                    </p>
                    <Link
                      to="/settings/locations"
                      className="mt-3 inline-block text-[13px] font-medium text-primary hover:underline"
                    >
                      View location settings
                    </Link>
                  </div>
                )
              ) : null}
            </div>

            {canEdit && p.status !== "Completed" ? (
              <SheetActions>
                {p.status === "In progress" ? (
                  <>
                    <Button variant="outline" onClick={() => onRemind(p)}>
                      <BellRing /> Send reminder
                    </Button>
                    <Button
                      disabled={!allDone}
                      title={allDone ? undefined : "Finish every task first"}
                      onClick={() => onComplete(p)}
                    >
                      <CheckCircle2 /> Complete onboarding
                    </Button>
                  </>
                ) : (
                  <Button onClick={() => onStart(p)}>
                    <Play /> Start onboarding
                  </Button>
                )}
              </SheetActions>
            ) : null}

            <AddItemDialog
              kind={adding === "form" ? "form" : null}
              onClose={() => setAdding(null)}
              options={catalog.forms.filter((o) => !x?.forms.some((f) => f.formId === o.id))}
              onAdd={async (id) => {
                await addItem.run(p.id, "form", id);
                toast.success(`${formName(id)} added`);
              }}
            />
            {/* Documents are uploaded as files; there's no template to pick. */}
            <UploadDocumentDialog
              open={adding === "document"}
              onClose={() => setAdding(null)}
              onUpload={async (input) => {
                await upload.run(p.id, input);
                toast.success(`${input.name} uploaded`);
              }}
            />
            <FormAnswersDialog
              formId={answersOf?.formId ?? null}
              answeredAt={answersOf?.at ?? null}
              employeeId={p.employeeId}
              onClose={() => setAnswersOf(null)}
            />
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

/** A new joiner's answers to one onboarding form, question by question. */
function FormAnswersDialog({
  formId,
  answeredAt,
  employeeId,
  onClose,
}: {
  formId: string | null;
  /** The date onboarding shows for this form, so both places agree. */
  answeredAt: string | null;
  employeeId: string;
  onClose: () => void;
}) {
  const { data } = useApi(
    () => (formId ? getOnboardingFormAnswers(formId, employeeId) : Promise.resolve(null)),
    [formId, employeeId],
  );
  return (
    <Dialog open={!!formId} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{data?.name ?? "Answers"}</DialogTitle>
          <DialogDescription>
            {employeeById(employeeId)?.fullName}
            {answeredAt ? `, answered ${ago(answeredAt)}` : ""}
          </DialogDescription>
        </DialogHeader>
        {data ? (
          <dl className="max-h-[60vh] divide-y overflow-y-auto rounded-lg border">
            {data.answers.map((a) => (
              <div key={a.id} className="px-4 py-3">
                <dt className="text-[13px] text-muted-foreground">{a.question}</dt>
                <dd className="mt-0.5 text-sm">{a.answer}</dd>
              </div>
            ))}
          </dl>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function ItemList({
  items,
  empty,
  onRemove,
  onAdd,
  addLabel,
}: {
  items: {
    id: string;
    icon: ReactNode;
    name: string;
    status: string;
    tone: Tone;
    meta: string;
    action: ReactNode;
  }[];
  empty: string;
  onRemove?: (id: string) => Promise<void>;
  onAdd?: () => void;
  addLabel: string;
}) {
  return (
    <div className="grid min-w-0 gap-3">
      {items.length ? (
        <ul className="min-w-0 divide-y rounded-xl border">
          {items.map((it) => (
            <li key={it.id} className="flex items-start gap-3 px-4 py-3">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                {it.icon}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{it.name}</p>
                <p className="mt-0.5 truncate text-[13px] text-muted-foreground">{it.meta}</p>
                <div className="mt-1.5">{it.action}</div>
              </div>
              <StatusBadge tone={it.tone}>{it.status}</StatusBadge>
              {onRemove ? (
                <button
                  type="button"
                  aria-label={`Remove ${it.name}`}
                  onClick={async () => {
                    try {
                      await onRemove(it.id);
                      toast.success(`${it.name} removed`);
                    } catch (e) {
                      toast.error(errorMessage(e));
                    }
                  }}
                  className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <Minus className="h-4 w-4" />
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-xl border border-dashed px-4 py-5 text-sm text-muted-foreground">
          {empty}
        </p>
      )}
      {onAdd ? (
        <Button variant="outline" size="sm" className="justify-self-start" onClick={onAdd}>
          <Plus /> {addLabel}
        </Button>
      ) : null}
    </div>
  );
}

function UploadDocumentDialog({
  open,
  onClose,
  onUpload,
}: {
  open: boolean;
  onClose: () => void;
  onUpload: (input: {
    name: string;
    fileName: string;
    bytes: number;
    url: string;
  }) => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) {
      setName("");
      setFile(null);
    }
  }, [open]);
  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Upload document</DialogTitle>
          <DialogDescription>
            Filed with this onboarding, for example a signed agreement or a certificate.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <div className="grid gap-1.5">
            <Label htmlFor="onb-doc-name">Document name</Label>
            <Input
              id="onb-doc-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="For example Signed employment agreement"
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="onb-doc-file">File</Label>
            <Input
              id="onb-doc-file"
              type="file"
              accept=".pdf,.jpg,.jpeg,.png"
              onChange={(e) => {
                const f = e.target.files?.[0] ?? null;
                setFile(f);
                if (f && !name.trim()) setName(f.name.replace(/\.[^.]+$/, ""));
              }}
            />
            <p className="text-[13px] text-muted-foreground">PDF or image, up to 10 MB.</p>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!file || !name.trim() || busy}
            onClick={async () => {
              if (!file) return;
              setBusy(true);
              try {
                await onUpload({
                  name,
                  fileName: file.name,
                  bytes: file.size,
                  url: URL.createObjectURL(file),
                });
                onClose();
              } catch (e) {
                toast.error(errorMessage(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? <Loader2 className="animate-spin" /> : <Upload />} Upload
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function AddItemDialog({
  kind,
  options,
  onAdd,
  onClose,
}: {
  kind: "form" | "document" | null;
  options: { id: string; name: string; description: string }[];
  onAdd: (id: string) => Promise<void>;
  onClose: () => void;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => setPicked(null), [kind]);
  return (
    <Dialog open={!!kind} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{kind === "form" ? "Add form" : "Add document"}</DialogTitle>
          <DialogDescription>
            {kind === "form"
              ? "The new joiner fills it in the app when onboarding starts."
              : "The letter is generated with the new joiner's details."}
          </DialogDescription>
        </DialogHeader>
        {options.length ? (
          <ul className="max-h-72 space-y-1 overflow-y-auto">
            {options.map((o) => (
              <li key={o.id}>
                <button
                  type="button"
                  onClick={() => setPicked(o.id)}
                  className={cn(
                    "w-full rounded-lg border px-3 py-2.5 text-left transition-colors",
                    picked === o.id
                      ? "border-primary bg-magenta-soft/50"
                      : "border-transparent hover:bg-muted/60",
                  )}
                >
                  <span className="block text-sm font-medium">{o.name}</span>
                  <span className="block text-[13px] text-muted-foreground">{o.description}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">Everything available is already added.</p>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!picked || busy}
            onClick={async () => {
              if (!picked) return;
              setBusy(true);
              try {
                await onAdd(picked);
                onClose();
              } catch (e) {
                toast.error(errorMessage(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? <Loader2 className="animate-spin" /> : null}
            Add
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
