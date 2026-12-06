import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  ArrowRight,
  ArrowRightLeft,
  Crown,
  Grid3x3,
  ListChecks,
  Plus,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { useApi, useMutation } from "@/lib/use-api";
import { useSession } from "@/lib/session";
import { fmtDate, fmtRelative, num } from "@/lib/format";
import { cn } from "@/lib/utils";
import { day } from "@/mocks/dates";
import { departments, entityById, positionById } from "@/mocks/data/company";
import { employeeById } from "@/mocks/data/employees";
import {
  addIdpAction,
  addSuccessor,
  boxById,
  getTalent,
  moveNineBox,
  NINE_BOXES,
  PERF_AXIS_RULE,
  POTENTIAL_AXIS_RULE,
  READINESS,
  removeSuccessor,
  updateIdpAction,
  updateSuccessor,
  type Idp,
  type IdpActionStatus,
  type NineBox,
  type Placement,
  type Readiness,
  type SuccessionView,
} from "@/lib/api/performance";
import {
  EmptyState,
  LoadingBlock,
  Metric,
  PageHeader,
  Panel,
  Segmented,
} from "@/components/app/page";
import { DataTable, type Column } from "@/components/app/data-table";
import { EmployeeCell, PersonAvatar } from "@/components/app/person";
import { StatusBadge, type Tone } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  BandBadge,
  EmployeePicker,
  InfoTip,
  Meter,
  ScoreValue,
  usePerfScope,
} from "@/components/performance/common";
import { IdpDialog } from "@/components/performance/idp-dialog";

type Tab = "ninebox" | "succession" | "idp";

export const Route = createFileRoute("/_app/performance/talent")({
  validateSearch: (s: Record<string, unknown>): { tab?: Tab } =>
    s.tab === "ninebox" || s.tab === "succession" || s.tab === "idp" ? { tab: s.tab } : {},
  component: TalentPage,
});

const BOX_STYLE: Record<NineBox["tone"], string> = {
  success: "bg-success-soft border-success/25",
  info: "bg-info-soft border-info/25",
  plum: "bg-secondary border-plum/20",
  warning: "bg-warning-soft border-warning/25",
  danger: "bg-danger-soft border-danger/25",
  neutral: "bg-muted border-border",
};
const BOX_TEXT: Record<NineBox["tone"], string> = {
  success: "text-success",
  info: "text-info",
  plum: "text-plum",
  warning: "text-warning",
  danger: "text-danger",
  neutral: "text-muted-foreground",
};

function TalentPage() {
  const { scope, key } = usePerfScope();
  const search = Route.useSearch();
  const navigate = useNavigate();
  const tab: Tab = search.tab ?? "ninebox";
  const setTab = (t: Tab) =>
    navigate({
      to: "/performance/talent",
      search: t === "ninebox" ? {} : { tab: t },
      replace: true,
    });
  const q = useApi(() => getTalent(scope), [key]);
  const [idpOpen, setIdpOpen] = useState(false);
  const d = q.data;

  const stars = d?.placements.filter((p) => p.boxId === "b-3-3").length ?? 0;
  const benchReady = d
    ? d.succession.filter((s) => s.candidates.some((c) => c.readiness === "Ready now")).length
    : 0;
  const activeIdps = d
    ? d.idps.filter((i) => i.actions.some((a) => a.status !== "Completed")).length
    : 0;

  return (
    <>
      <PageHeader
        title="Talent mapping"
        description="Place people on the 9-box from their calibrated results, plan successors for key positions and track development plans."
        breadcrumb={[{ label: "Performance", to: "/performance" }, { label: "Talent mapping" }]}
        actions={
          <Button onClick={() => setIdpOpen(true)}>
            <Plus /> New development plan
          </Button>
        }
      />
      {!d ? (
        <LoadingBlock />
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Metric
              label="People mapped"
              value={num(d.placements.length)}
              icon={Users}
              foot={`From ${d.cycleName}`}
            />
            <Metric
              label="Stars"
              value={num(stars)}
              tone="success"
              foot={`${d.placements.length ? ((stars / d.placements.length) * 100).toFixed(1) : 0}% of people mapped`}
            />
            <Metric
              label="Key positions with a ready successor"
              value={`${benchReady} of ${d.succession.length}`}
              tone={benchReady < d.succession.length ? "warning" : "success"}
              icon={Crown}
            />
            <Metric
              label="Active development plans"
              value={num(activeIdps)}
              icon={ListChecks}
              foot={`${d.idps.filter((i) => i.kind === "Performance improvement plan").length} improvement plans`}
            />
          </div>
          <Segmented
            value={tab}
            onChange={setTab}
            options={[
              { value: "ninebox", label: "9-box grid" },
              { value: "succession", label: "Succession", count: d.succession.length },
              { value: "idp", label: "Development plans", count: d.idps.length },
            ]}
          />
          {tab === "ninebox" ? (
            <NineBoxView placements={d.placements} moves={d.moves} cycleName={d.cycleName} />
          ) : null}
          {tab === "succession" ? <SuccessionViewPanel plans={d.succession} /> : null}
          {tab === "idp" ? <IdpList idps={d.idps} onNew={() => setIdpOpen(true)} /> : null}
        </div>
      )}
      <IdpDialog open={idpOpen} onOpenChange={setIdpOpen} />
    </>
  );
}

// ── 9-box ───────────────────────────────────────────────────────────────────

function NineBoxView({
  placements,
  moves,
  cycleName,
}: {
  placements: Placement[];
  moves: {
    employeeId: string;
    fromBoxId: string;
    toBoxId: string;
    reason: string;
    byId: string;
    at: string;
  }[];
  cycleName: string;
}) {
  const session = useSession();
  const [entity, setEntity] = useState("all");
  const [dept, setDept] = useState("all");
  const [box, setBox] = useState<string>("b-3-3");
  const [moving, setMoving] = useState<Placement | null>(null);

  const list = useMemo(
    () =>
      placements.filter((p) => {
        const e = employeeById(p.employeeId);
        return (
          e &&
          (entity === "all" || e.entityId === entity) &&
          (dept === "all" || e.departmentId === dept)
        );
      }),
    [placements, entity, dept],
  );
  const byBox = useMemo(() => {
    const m = new Map<string, Placement[]>();
    for (const p of list) m.set(p.boxId, [...(m.get(p.boxId) ?? []), p]);
    for (const v of m.values()) v.sort((a, b) => b.score - a.score);
    return m;
  }, [list]);
  const deptOptions = departments.filter((x) =>
    placements.some((p) => {
      const e = employeeById(p.employeeId);
      return e?.departmentId === x.id && (entity === "all" || e.entityId === entity);
    }),
  );
  const sel = boxById(box)!;
  const people = byBox.get(box) ?? [];
  const rows: NineBox[][] = [3, 2, 1].map((pot) =>
    [1, 2, 3].map((perf) => NINE_BOXES.find((b) => b.pot === pot && b.perf === perf)!),
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {session.entityIdsInView.length > 1 ? (
          <Select
            value={entity}
            onValueChange={(v) => {
              setEntity(v);
              setDept("all");
            }}
          >
            <SelectTrigger className="h-9 w-56">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All companies in view</SelectItem>
              {session.entityIdsInView.map((id) => (
                <SelectItem key={id} value={id}>
                  {entityById(id)?.shortName}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}
        <Select value={dept} onValueChange={setDept}>
          <SelectTrigger className="h-9 w-56">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All departments</SelectItem>
            {deptOptions.map((x) => (
              <SelectItem key={x.id} value={x.id}>
                {x.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <span className="text-sm text-muted-foreground">
          {num(list.length)} people, placed from {cycleName} results after calibration
        </span>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <Panel
          title="9-box grid"
          description="Select a box to see who is in it. Move people between boxes after a talent review; every move needs a reason."
        >
          <div className="flex gap-2">
            <div className="flex w-6 shrink-0 items-center justify-center">
              <span className="inline-flex -rotate-90 items-center gap-1 whitespace-nowrap text-xs font-medium text-muted-foreground">
                Potential <InfoTip className="rotate-90">{POTENTIAL_AXIS_RULE}</InfoTip>
              </span>
            </div>
            <div className="min-w-0 flex-1">
              <div className="grid grid-cols-[auto_repeat(3,minmax(0,1fr))] gap-1.5 sm:gap-2">
                {rows.map((r, i) => (
                  <RowCells
                    key={i}
                    label={["High", "Moderate", "Low"][i]!}
                    boxes={r}
                    byBox={byBox}
                    total={list.length}
                    selected={box}
                    onSelect={setBox}
                  />
                ))}
                <div />
                {["Low", "Moderate", "High"].map((l) => (
                  <div key={l} className="text-center text-xs text-muted-foreground">
                    {l}
                  </div>
                ))}
              </div>
              <div className="mt-1 flex items-center justify-center gap-1 text-xs font-medium text-muted-foreground">
                Performance <InfoTip>{PERF_AXIS_RULE}</InfoTip>
              </div>
            </div>
          </div>
        </Panel>

        <Panel
          title={
            <span className="flex items-center gap-2">
              <span className={BOX_TEXT[sel.tone]}>{sel.name}</span>
              <span className="text-sm font-normal text-muted-foreground">
                {num(people.length)} people
              </span>
            </span>
          }
          description={
            <>
              {sel.description}{" "}
              <span className="font-medium text-foreground">Suggested action:</span> {sel.action}
            </>
          }
          flush
        >
          {people.length ? (
            <ul className="max-h-[30rem] divide-y overflow-y-auto">
              {people.map((p) => {
                const e = employeeById(p.employeeId)!;
                return (
                  <li key={p.employeeId} className="flex items-center gap-3 px-5 py-2.5">
                    <div className="min-w-0 flex-1">
                      <EmployeeCell
                        employee={e}
                        size={30}
                        sub={`${positionById(e.positionId)?.name ?? ""}, ${entityById(e.entityId)?.code ?? ""}`}
                      />
                      {p.move ? (
                        <p
                          className="mt-1 truncate pl-[40px] text-xs text-muted-foreground"
                          title={p.move.reason}
                        >
                          Moved from {boxById(p.move.fromBoxId)?.name}: {p.move.reason}
                        </p>
                      ) : null}
                    </div>
                    <div className="hidden text-right sm:block">
                      <ScoreValue score={p.score} className="text-sm" />
                      <div className="mt-0.5">
                        <BandBadge band={p.band} short />
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setMoving(p)}
                      aria-label={`Move ${e.fullName}`}
                    >
                      <ArrowRightLeft /> Move
                    </Button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <EmptyState
              icon={Grid3x3}
              title="No one in this box"
              description="Change the filters or select another box."
            />
          )}
        </Panel>
      </div>

      <Panel
        title="Talent review moves"
        description="Changes made to the calculated placement, with the reason recorded at the time."
        flush
      >
        {moves.length ? (
          <ul className="divide-y">
            {moves.slice(0, 12).map((m, i) => {
              const by = employeeById(m.byId);
              return (
                <li
                  key={i}
                  className="flex flex-col gap-1.5 px-5 py-2.5 text-sm lg:flex-row lg:items-center lg:gap-4"
                >
                  <div className="min-w-0 lg:w-56 lg:shrink-0">
                    <EmployeeCell employeeId={m.employeeId} size={28} />
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="text-muted-foreground">
                      {boxById(m.fromBoxId)?.name ?? "Calculated"}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                    <span
                      className={cn("font-medium", BOX_TEXT[boxById(m.toBoxId)?.tone ?? "neutral"])}
                    >
                      {boxById(m.toBoxId)?.name}
                    </span>
                  </div>
                  <p className="min-w-0 text-muted-foreground lg:flex-1">{m.reason}</p>
                  <span className="text-xs text-muted-foreground">
                    {by?.fullName}, {fmtRelative(m.at)}
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState title="No moves yet" />
        )}
      </Panel>
      <MoveDialog placement={moving} onClose={() => setMoving(null)} />
    </div>
  );
}

function RowCells({
  label,
  boxes,
  byBox,
  total,
  selected,
  onSelect,
}: {
  label: string;
  boxes: NineBox[];
  byBox: Map<string, Placement[]>;
  total: number;
  selected: string;
  onSelect: (id: string) => void;
}) {
  return (
    <>
      <div className="flex w-12 items-center sm:w-16 justify-end pr-1 text-right text-xs text-muted-foreground">
        {label}
      </div>
      {boxes.map((b) => {
        const ppl = byBox.get(b.id) ?? [];
        const active = selected === b.id;
        return (
          <button
            key={b.id}
            type="button"
            onClick={() => onSelect(b.id)}
            className={cn(
              "flex min-h-[6.5rem] min-w-0 flex-col rounded-lg border p-2 text-left sm:min-h-[7.5rem] sm:p-3 transition-all hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              BOX_STYLE[b.tone],
              active && "ring-2 ring-primary ring-offset-1",
            )}
          >
            <div className="flex flex-col-reverse items-start gap-1 sm:flex-row sm:justify-between sm:gap-2">
              <span
                className={cn(
                  "min-w-0 break-words text-xs font-semibold leading-tight sm:text-sm",
                  BOX_TEXT[b.tone],
                )}
              >
                {b.name}
              </span>
              <span className="text-lg font-bold leading-none tabular text-foreground">
                {ppl.length}
              </span>
            </div>
            <span className="mt-0.5 text-xs text-muted-foreground tabular">
              {total ? ((ppl.length / total) * 100).toFixed(1) : "0.0"}%
            </span>
            <div className="mt-auto hidden items-center pt-2 sm:flex">
              {ppl.slice(0, 4).map((p) => {
                const e = employeeById(p.employeeId)!;
                return (
                  <span key={p.employeeId} className="ml-0.5 rounded-full first:ml-0">
                    <PersonAvatar name={e.fullName} hue={e.avatarHue} size={22} />
                  </span>
                );
              })}
              {ppl.length > 4 ? (
                <span className="ml-1.5 text-xs text-muted-foreground">+{ppl.length - 4}</span>
              ) : null}
            </div>
          </button>
        );
      })}
    </>
  );
}

function MoveDialog({ placement, onClose }: { placement: Placement | null; onClose: () => void }) {
  const session = useSession();
  const [to, setTo] = useState("");
  const [reason, setReason] = useState("");
  const m = useMutation(moveNineBox);
  useEffect(() => {
    if (placement) {
      setTo("");
      setReason("");
    }
  }, [placement]);
  const e = placement ? employeeById(placement.employeeId) : undefined;
  const submit = () => {
    if (!placement) return;
    if (!to) return void toast.error("Choose the box to move to.");
    if (!reason.trim()) return void toast.error("Give a reason for the move.");
    m.run(placement.employeeId, to, reason, session.employee.id)
      .then(() => {
        toast.success(`${e?.fullName} moved to ${boxById(to)?.name}`);
        onClose();
      })
      .catch((x) => toast.error(x instanceof Error ? x.message : "Couldn't move the employee."));
  };
  return (
    <Dialog open={!!placement} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Move {e?.fullName}</DialogTitle>
          <DialogDescription>
            Currently in {boxById(placement?.boxId ?? "")?.name}
            {placement && placement.baseBoxId !== placement.boxId
              ? `, calculated as ${boxById(placement.baseBoxId)?.name}`
              : ""}
            . The final score stays as published; only the talent placement changes.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <div className="grid gap-1.5">
            <Label>Move to</Label>
            <div className="grid grid-cols-3 gap-1.5">
              {[3, 2, 1].flatMap((pot) =>
                [1, 2, 3].map((perf) => {
                  const b = NINE_BOXES.find((x) => x.pot === pot && x.perf === perf)!;
                  const current = placement?.boxId === b.id;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      disabled={current}
                      onClick={() => setTo(b.id)}
                      className={cn(
                        "rounded-md border px-2 py-2 text-xs font-medium transition-colors",
                        BOX_STYLE[b.tone],
                        BOX_TEXT[b.tone],
                        to === b.id && "ring-2 ring-primary",
                        current && "cursor-not-allowed opacity-40",
                      )}
                    >
                      {b.name}
                      {current ? (
                        <span className="block font-normal text-muted-foreground">Current</span>
                      ) : null}
                    </button>
                  );
                }),
              )}
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="move-reason">Reason</Label>
            <Textarea
              id="move-reason"
              rows={3}
              value={reason}
              onChange={(x) => setReason(x.target.value)}
              placeholder="e.g. Led the line 3 changeover with no downtime; panel agreed potential is higher than the manager rating."
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={m.pending}>
            {m.pending ? "Moving" : "Move employee"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── Succession ──────────────────────────────────────────────────────────────

const READINESS_TONE: Record<Readiness, Tone> = {
  "Ready now": "success",
  "Ready in 1–2 years": "info",
  "Ready in 3+ years": "neutral",
};

function SuccessionViewPanel({ plans }: { plans: SuccessionView[] }) {
  const [adding, setAdding] = useState<SuccessionView | null>(null);
  const [removing, setRemoving] = useState<{ plan: SuccessionView; employeeId: string } | null>(
    null,
  );
  const upd = useMutation(updateSuccessor);
  const rem = useMutation(removeSuccessor);
  if (!plans.length)
    return <EmptyState icon={Crown} title="No key positions in the companies in view" />;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {plans.map((s) => {
        const pos = positionById(s.positionId);
        const inc = s.incumbentId ? employeeById(s.incumbentId) : undefined;
        const ready = s.candidates.filter((c) => c.readiness === "Ready now").length;
        return (
          <Panel
            key={s.id}
            title={
              <span className="flex flex-wrap items-center gap-2">
                {pos?.name}
                <span className="text-xs font-normal text-muted-foreground">
                  {entityById(s.entityId)?.shortName}
                </span>
              </span>
            }
            actions={
              <Button
                size="sm"
                variant="outline"
                onClick={() => setAdding(s)}
                disabled={s.candidates.length >= 5}
              >
                <UserPlus /> Add candidate
              </Button>
            }
            flush
          >
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b px-5 py-3 text-sm">
              <div className="min-w-0 flex-1">
                <div className="mb-1 text-xs text-muted-foreground">Incumbent</div>
                {inc ? (
                  <EmployeeCell employee={inc} size={28} />
                ) : (
                  <span className="text-danger">Vacant</span>
                )}
              </div>
              <div>
                <div className="mb-1 text-xs text-muted-foreground">Criticality</div>
                <StatusBadge tone={s.criticality === "High" ? "danger" : "warning"}>
                  {s.criticality}
                </StatusBadge>
              </div>
              <div>
                <div className="mb-1 text-xs text-muted-foreground">Vacancy risk</div>
                <StatusBadge
                  tone={
                    s.vacancyRisk === "High"
                      ? "danger"
                      : s.vacancyRisk === "Medium"
                        ? "warning"
                        : "success"
                  }
                >
                  {s.vacancyRisk}
                </StatusBadge>
              </div>
              <div>
                <div className="mb-1 text-xs text-muted-foreground">Bench</div>
                <span className={cn("font-semibold", ready ? "text-success" : "text-warning")}>
                  {ready ? `${ready} ready now` : "No one ready now"}
                </span>
              </div>
            </div>
            {s.candidatesDetail.length ? (
              <ul className="divide-y">
                {s.candidatesDetail.map((c) => {
                  const e = employeeById(c.employeeId);
                  return (
                    <li
                      key={c.employeeId}
                      className="flex flex-wrap items-center gap-3 px-5 py-2.5"
                    >
                      <div className="min-w-0 flex-1">
                        <EmployeeCell
                          employeeId={c.employeeId}
                          size={28}
                          sub={`${positionById(e?.positionId ?? "")?.name ?? ""}${e && e.entityId !== s.entityId ? `, ${entityById(e.entityId)?.code}` : ""}`}
                        />
                        <div className="mt-1 flex flex-wrap items-center gap-2 pl-[38px] text-xs text-muted-foreground">
                          {c.boxId ? (
                            <span className={BOX_TEXT[boxById(c.boxId)?.tone ?? "neutral"]}>
                              {boxById(c.boxId)?.name}
                            </span>
                          ) : (
                            <span>Not mapped</span>
                          )}
                          {c.score !== null ? (
                            <ScoreValue score={c.score} className="text-xs" />
                          ) : null}
                        </div>
                        {c.note ? (
                          <p className="mt-0.5 pl-[38px] text-xs text-muted-foreground">{c.note}</p>
                        ) : null}
                      </div>
                      <Select
                        value={c.readiness}
                        onValueChange={(v) =>
                          upd
                            .run(s.id, c.employeeId, v as Readiness)
                            .then(() => toast.success(`${e?.fullName}: ${v.toLowerCase()}`))
                            .catch((x) =>
                              toast.error(
                                x instanceof Error ? x.message : "Couldn't update readiness.",
                              ),
                            )
                        }
                      >
                        <SelectTrigger className="h-8 w-44 text-xs" aria-label="Readiness">
                          <StatusBadge tone={READINESS_TONE[c.readiness]}>
                            {c.readiness}
                          </StatusBadge>
                        </SelectTrigger>
                        <SelectContent>
                          {READINESS.map((r) => (
                            <SelectItem key={r} value={r}>
                              {r}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8"
                        onClick={() => setRemoving({ plan: s, employeeId: c.employeeId })}
                        aria-label={`Remove ${e?.fullName}`}
                      >
                        <Trash2 />
                      </Button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <EmptyState
                title="No successors named"
                description="Add candidates from any SBP company."
                className="py-8"
              />
            )}
          </Panel>
        );
      })}
      <AddSuccessorDialog plan={adding} onClose={() => setAdding(null)} />
      <AlertDialog open={!!removing} onOpenChange={(o) => !o && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Remove {employeeById(removing?.employeeId ?? "")?.fullName} as a successor?
            </AlertDialogTitle>
            <AlertDialogDescription>
              They'll no longer be listed for {positionById(removing?.plan.positionId ?? "")?.name}.
              You can add them again later.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (!removing) return;
                rem
                  .run(removing.plan.id, removing.employeeId)
                  .then(() => toast.success("Successor removed"))
                  .catch((x) =>
                    toast.error(x instanceof Error ? x.message : "Couldn't remove the successor."),
                  );
                setRemoving(null);
              }}
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function AddSuccessorDialog({
  plan,
  onClose,
}: {
  plan: SuccessionView | null;
  onClose: () => void;
}) {
  const [emp, setEmp] = useState<string | null>(null);
  const [readiness, setReadiness] = useState<Readiness>("Ready in 1–2 years");
  const [note, setNote] = useState("");
  const m = useMutation(addSuccessor);
  useEffect(() => {
    if (plan) {
      setEmp(null);
      setReadiness("Ready in 1–2 years");
      setNote("");
    }
  }, [plan]);
  const submit = () => {
    if (!plan) return;
    if (!emp) return void toast.error("Choose a candidate.");
    m.run(plan.id, emp, readiness, note)
      .then(() => {
        toast.success(`${employeeById(emp)?.fullName} added as a successor`);
        onClose();
      })
      .catch((x) => toast.error(x instanceof Error ? x.message : "Couldn't add the candidate."));
  };
  return (
    <Dialog open={!!plan} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add a successor</DialogTitle>
          <DialogDescription>
            For {positionById(plan?.positionId ?? "")?.name},{" "}
            {entityById(plan?.entityId ?? "")?.shortName}. Candidates can come from any SBP company.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <div className="grid gap-1.5">
            <Label>Candidate</Label>
            <EmployeePicker
              value={emp}
              onChange={setEmp}
              filter={(e) =>
                e.id !== plan?.incumbentId && !plan?.candidates.some((c) => c.employeeId === e.id)
              }
            />
          </div>
          <div className="grid gap-1.5">
            <Label>Readiness</Label>
            <Select value={readiness} onValueChange={(v) => setReadiness(v as Readiness)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {READINESS.map((r) => (
                  <SelectItem key={r} value={r}>
                    {r}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="succ-note">Note</Label>
            <Input
              id="succ-note"
              value={note}
              onChange={(x) => setNote(x.target.value)}
              placeholder="e.g. Needs exposure to export customers"
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={m.pending}>
            {m.pending ? "Adding" : "Add successor"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── Development plans ─────────────────────────────────────────────────────

const TODAY = day(0);

function idpStatus(i: Idp): { label: string; tone: Tone } {
  const done = i.actions.filter((a) => a.status === "Completed").length;
  if (done === i.actions.length) return { label: "Completed", tone: "success" };
  if (i.endDate < TODAY) return { label: "Overdue", tone: "danger" };
  if (i.actions.some((a) => a.status !== "Completed" && a.due < TODAY))
    return { label: "Actions overdue", tone: "warning" };
  return { label: "Active", tone: "info" };
}

function IdpList({ idps, onNew }: { idps: Idp[]; onNew: () => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const columns: Column<Idp>[] = [
    {
      key: "employee",
      header: "Employee",
      cell: (i) => <EmployeeCell employeeId={i.employeeId} link={false} />,
      sort: (i) => employeeById(i.employeeId)?.fullName,
      csv: (i) => employeeById(i.employeeId)?.fullName,
    },
    {
      key: "plan",
      header: "Plan",
      cell: (i) => (
        <div className="min-w-0 max-w-[22rem]">
          <div className="truncate font-medium">{i.title}</div>
          <div className="text-xs text-muted-foreground">
            {i.kind}, {i.focus.toLowerCase()}
          </div>
        </div>
      ),
      sort: (i) => i.title,
      csv: (i) => i.title,
    },
    {
      key: "kind",
      header: "Type",
      cell: (i) => (
        <StatusBadge tone={i.kind === "Performance improvement plan" ? "warning" : "plum"}>
          {i.kind === "Performance improvement plan" ? "Improvement" : "Development"}
        </StatusBadge>
      ),
      csv: (i) => i.kind,
      hideOnMobile: true,
    },
    {
      key: "progress",
      header: "Progress",
      cell: (i) => {
        const done = i.actions.filter((a) => a.status === "Completed").length;
        return (
          <div className="w-32">
            <div className="mb-1 text-xs text-muted-foreground tabular">
              {done} of {i.actions.length} actions
            </div>
            <Meter value={(done / i.actions.length) * 100} color="bg-success" />
          </div>
        );
      },
      sort: (i) => i.actions.filter((a) => a.status === "Completed").length / i.actions.length,
      csv: (i) => `${i.actions.filter((a) => a.status === "Completed").length}/${i.actions.length}`,
    },
    {
      key: "end",
      header: "Ends",
      cell: (i) => <span className="whitespace-nowrap">{fmtDate(i.endDate)}</span>,
      sort: (i) => i.endDate,
      hideOnMobile: true,
    },
    {
      key: "owner",
      header: "Owner",
      cell: (i) => (
        <span className="whitespace-nowrap text-sm">{employeeById(i.ownerId)?.fullName}</span>
      ),
      sort: (i) => employeeById(i.ownerId)?.fullName,
      hideOnMobile: true,
    },
    {
      key: "status",
      header: "Status",
      cell: (i) => <StatusBadge tone={idpStatus(i).tone}>{idpStatus(i).label}</StatusBadge>,
      sort: (i) => idpStatus(i).label,
      csv: (i) => idpStatus(i).label,
    },
  ];
  return (
    <>
      <DataTable
        rows={idps}
        columns={columns}
        rowKey={(i) => i.id}
        onRowClick={(i) => setOpen(i.id)}
        searchText={(i) => `${employeeById(i.employeeId)?.fullName ?? ""} ${i.title}`}
        searchPlaceholder="Search employee or plan"
        filters={[
          {
            key: "kind",
            label: "Types",
            options: [
              { value: "Development plan", label: "Development plan" },
              { value: "Performance improvement plan", label: "Performance improvement plan" },
            ],
            match: (i, v) => i.kind === v,
          },
          {
            key: "status",
            label: "Statuses",
            options: ["Active", "Actions overdue", "Overdue", "Completed"].map((s) => ({
              value: s,
              label: s,
            })),
            match: (i, v) => idpStatus(i).label === v,
          },
        ]}
        toolbar={
          <Button size="sm" onClick={onNew}>
            <Plus /> New plan
          </Button>
        }
        emptyTitle="No development plans"
        emptyDescription="Create a plan for a high-potential employee or start an improvement plan."
        exportName="development-plans"
      />
      <IdpSheet idp={idps.find((i) => i.id === open) ?? null} onClose={() => setOpen(null)} />
    </>
  );
}

const ACTION_TONE: Record<IdpActionStatus, Tone> = {
  "To do": "neutral",
  "In progress": "info",
  Completed: "success",
};

function IdpSheet({ idp, onClose }: { idp: Idp | null; onClose: () => void }) {
  const upd = useMutation(updateIdpAction);
  const add = useMutation(addIdpAction);
  const [title, setTitle] = useState("");
  const [cat, setCat] = useState<Idp["actions"][number]["category"]>("Training");
  const [due, setDue] = useState(day(30));
  const e = idp ? employeeById(idp.employeeId) : undefined;
  const st = idp ? idpStatus(idp) : null;
  const done = idp ? idp.actions.filter((a) => a.status === "Completed").length : 0;
  const submit = () => {
    if (!idp) return;
    if (!title.trim()) return void toast.error("Enter the action.");
    add
      .run(idp.id, { category: cat, title, due })
      .then(() => {
        toast.success("Action added");
        setTitle("");
      })
      .catch((x) => toast.error(x instanceof Error ? x.message : "Couldn't add the action."));
  };
  return (
    <Sheet open={!!idp} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto p-0 sm:max-w-xl">
        {idp && e ? (
          <>
            <SheetHeader className="space-y-2 border-b px-6 py-5 text-left">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge
                  tone={idp.kind === "Performance improvement plan" ? "warning" : "plum"}
                >
                  {idp.kind}
                </StatusBadge>
                {st ? <StatusBadge tone={st.tone}>{st.label}</StatusBadge> : null}
              </div>
              <SheetTitle className="pr-8 text-lg leading-snug">{idp.title}</SheetTitle>
              <SheetDescription>
                {fmtDate(idp.startDate)} to {fmtDate(idp.endDate)}, focus on the{" "}
                {idp.focus.toLowerCase()}
              </SheetDescription>
            </SheetHeader>
            <div className="space-y-6 px-6 py-5">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <div className="mb-1 text-xs text-muted-foreground">Employee</div>
                  <EmployeeCell employee={e} size={30} />
                </div>
                <div>
                  <div className="mb-1 text-xs text-muted-foreground">Owner</div>
                  <EmployeeCell employeeId={idp.ownerId} size={30} />
                </div>
              </div>
              <div>
                <div className="mb-1 text-xs text-muted-foreground">Objective</div>
                <p className="text-sm">{idp.objective}</p>
              </div>
              <div>
                <div className="mb-2 flex items-center justify-between text-sm">
                  <span className="font-semibold">Actions</span>
                  <span className="text-muted-foreground tabular">
                    {done} of {idp.actions.length} completed
                  </span>
                </div>
                <Meter
                  value={(done / idp.actions.length) * 100}
                  color="bg-success"
                  className="mb-3"
                />
                <ul className="divide-y rounded-lg border">
                  {idp.actions.map((a) => (
                    <li key={a.id} className="flex items-center gap-3 px-3 py-2.5">
                      <div className="min-w-0 flex-1">
                        <p
                          className={cn(
                            "text-sm",
                            a.status === "Completed" && "text-muted-foreground line-through",
                          )}
                        >
                          {a.title}
                        </p>
                        <p
                          className={cn(
                            "text-xs",
                            a.status !== "Completed" && a.due < TODAY
                              ? "text-danger"
                              : "text-muted-foreground",
                          )}
                        >
                          {a.category}, due {fmtDate(a.due)}
                        </p>
                      </div>
                      <Select
                        value={a.status}
                        onValueChange={(v) =>
                          upd
                            .run(idp.id, a.id, v as IdpActionStatus)
                            .then(() => toast.success(`Action marked ${v.toLowerCase()}`))
                            .catch((x) =>
                              toast.error(
                                x instanceof Error ? x.message : "Couldn't update the action.",
                              ),
                            )
                        }
                      >
                        <SelectTrigger className="h-8 w-36 text-xs" aria-label="Action status">
                          <StatusBadge tone={ACTION_TONE[a.status]}>{a.status}</StatusBadge>
                        </SelectTrigger>
                        <SelectContent>
                          {(["To do", "In progress", "Completed"] as IdpActionStatus[]).map((s) => (
                            <SelectItem key={s} value={s}>
                              {s}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="rounded-lg border bg-muted/40 p-3">
                <div className="mb-2 text-sm font-semibold">Add an action</div>
                <div className="grid gap-2 sm:grid-cols-[8.5rem_1fr]">
                  <Select value={cat} onValueChange={(v) => setCat(v as typeof cat)}>
                    <SelectTrigger className="h-9">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {(
                        [
                          "Training",
                          "Coaching",
                          "On-the-job",
                          "Mentoring",
                          "Self-learning",
                        ] as const
                      ).map((c) => (
                        <SelectItem key={c} value={c}>
                          {c}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Input
                    value={title}
                    onChange={(x) => setTitle(x.target.value)}
                    placeholder="What will they do?"
                    aria-label="Action"
                  />
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <Input
                    type="date"
                    className="h-9 w-44"
                    value={due}
                    onChange={(x) => setDue(x.target.value)}
                    aria-label="Due date"
                  />
                  <Button size="sm" className="ml-auto" onClick={submit} disabled={add.pending}>
                    <Plus /> Add action
                  </Button>
                </div>
              </div>
              {idp.kind === "Performance improvement plan" ? (
                <p className="text-xs text-muted-foreground">
                  Results are reviewed at the end of the plan. See the latest scores in{" "}
                  <Link to="/performance/reports" className="text-primary hover:underline">
                    performance reports
                  </Link>
                  .
                </p>
              ) : null}
            </div>
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
