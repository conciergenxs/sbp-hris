import { useEffect, useState } from "react";
import { Loader2, MapPin } from "lucide-react";
import { toast } from "sonner";
import { Panel, LoadingBlock } from "@/components/app/page";
import { DataTable, type Column } from "@/components/app/data-table";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ShiftChip } from "@/components/time/shared";
import { fmtDate, fmtDuration, num } from "@/lib/format";
import { useApi, useMutation } from "@/lib/use-api";
import { createShift, listPatterns, listShifts, setShiftActive, type Shift } from "@/lib/api/time";
import { branchById } from "@/mocks/data/company";
import { shiftWorkMinutes } from "@/mocks/time/shifts";

type ShiftRow = Shift & { employeesToday: number };

export function ShiftsView({
  newOpen,
  onNewOpenChange,
}: {
  newOpen: boolean;
  onNewOpenChange: (o: boolean) => void;
}) {
  const { data, loading } = useApi(listShifts, []);
  const toggle = useMutation(setShiftActive);
  const columns: Column<ShiftRow>[] = [
    {
      key: "code",
      header: "Shift",
      cell: (s) => <ShiftChip code={s.code} showTime={false} />,
      sort: (s) => s.code,
    },
    {
      key: "name",
      header: "Name",
      cell: (s) => (
        <div className="min-w-[12rem]">
          <p className="font-medium">{s.name}</p>
          <p className="text-xs text-muted-foreground">{s.description}</p>
        </div>
      ),
      sort: (s) => s.name,
    },
    {
      key: "hours",
      header: "Hours",
      cell: (s) =>
        s.kind === "work" ? (
          <span className="tabular">
            {s.start}–{s.end}
          </span>
        ) : (
          <span className="text-muted-foreground">No work</span>
        ),
      sort: (s) => s.start,
    },
    {
      key: "break",
      header: "Break",
      cell: (s) =>
        s.breakStart ? (
          <span className="tabular">
            {s.breakStart}–{s.breakEnd}
          </span>
        ) : (
          <span className="text-muted-foreground">-</span>
        ),
      hideOnMobile: true,
    },
    {
      key: "work",
      header: "Work time",
      align: "right",
      cell: (s) => (s.kind === "work" ? fmtDuration(shiftWorkMinutes(s)) : "-"),
      sort: (s) => shiftWorkMinutes(s),
    },
    {
      key: "grace",
      header: "Late after",
      align: "right",
      cell: (s) => (s.kind === "work" ? `${s.graceIn} min` : "-"),
      sort: (s) => s.graceIn,
      hideOnMobile: true,
    },
    {
      key: "today",
      header: "On shift today",
      align: "right",
      cell: (s) => num(s.employeesToday),
      sort: (s) => s.employeesToday,
    },
    {
      key: "active",
      header: "Active",
      align: "right",
      cell: (s) =>
        s.kind === "work" ? (
          <Switch
            checked={s.active}
            disabled={toggle.pending}
            onCheckedChange={async (v) => {
              try {
                await toggle.run(s.code, v);
                toast.success(v ? `${s.name} activated` : `${s.name} deactivated`);
              } catch (e) {
                toast.error(e instanceof Error ? e.message : "Something went wrong");
              }
            }}
            aria-label={`Toggle ${s.name}`}
          />
        ) : (
          <StatusBadge tone="neutral" dot={false}>
            System
          </StatusBadge>
        ),
    },
  ];
  return (
    <>
      <Panel flush>
        <DataTable
          rows={data}
          loading={loading}
          columns={columns}
          rowKey={(s) => s.code}
          searchText={(s) => `${s.code} ${s.name}`}
          searchPlaceholder="Search shifts"
          exportName="shift-catalogue"
          pageSize={50}
        />
      </Panel>
      <NewShiftDialog open={newOpen} onOpenChange={onNewOpenChange} />
    </>
  );
}

const COLORS = [
  "#2A5DB0",
  "#12805C",
  "#C4007A",
  "#E0A100",
  "#652761",
  "#0F7C8A",
  "#A15C07",
  "#7B4BB7",
];

function NewShiftDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const [form, setForm] = useState({
    code: "",
    name: "",
    start: "08:00",
    end: "17:00",
    breakStart: "12:00",
    breakEnd: "13:00",
    graceIn: 10,
    graceOut: 5,
    color: COLORS[0]!,
    description: "",
  });
  const [error, setError] = useState<string | null>(null);
  const m = useMutation(createShift);
  useEffect(() => {
    if (open) {
      setForm({
        code: "",
        name: "",
        start: "08:00",
        end: "17:00",
        breakStart: "12:00",
        breakEnd: "13:00",
        graceIn: 10,
        graceOut: 5,
        color: COLORS[0]!,
        description: "",
      });
      setError(null);
    }
  }, [open]);
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) =>
    setForm((f) => ({ ...f, [k]: v }));
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>New shift</DialogTitle>
          <DialogDescription>
            Add a shift to the catalogue. You can then roster it from the scheduler.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-[7rem_1fr]">
          <div className="space-y-1.5">
            <Label htmlFor="sh-code">Code</Label>
            <Input
              id="sh-code"
              value={form.code}
              maxLength={5}
              onChange={(e) => set("code", e.target.value.toUpperCase())}
              placeholder="P4"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sh-name">Name</Label>
            <Input
              id="sh-name"
              value={form.name}
              onChange={(e) => set("name", e.target.value)}
              placeholder="Ramadan production shift"
            />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="space-y-1.5">
            <Label htmlFor="sh-start">Start</Label>
            <Input
              id="sh-start"
              type="time"
              value={form.start}
              onChange={(e) => set("start", e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sh-end">End</Label>
            <Input
              id="sh-end"
              type="time"
              value={form.end}
              onChange={(e) => set("end", e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sh-bs">Break start</Label>
            <Input
              id="sh-bs"
              type="time"
              value={form.breakStart}
              onChange={(e) => set("breakStart", e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sh-be">Break end</Label>
            <Input
              id="sh-be"
              type="time"
              value={form.breakEnd}
              onChange={(e) => set("breakEnd", e.target.value)}
            />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="sh-gi">Late after (minutes)</Label>
            <Input
              id="sh-gi"
              type="number"
              min={0}
              max={60}
              value={form.graceIn}
              onChange={(e) => set("graceIn", Number(e.target.value))}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sh-go">Early-out tolerance (minutes)</Label>
            <Input
              id="sh-go"
              type="number"
              min={0}
              max={60}
              value={form.graceOut}
              onChange={(e) => set("graceOut", Number(e.target.value))}
            />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label>Colour</Label>
          <div className="flex gap-2">
            {COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => set("color", c)}
                className="h-7 w-7 cursor-pointer rounded-full border-2"
                style={{ background: c, borderColor: form.color === c ? "#241a22" : "transparent" }}
                aria-label={`Colour ${c}`}
              />
            ))}
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="sh-desc">Description</Label>
          <Textarea
            id="sh-desc"
            rows={2}
            value={form.description}
            onChange={(e) => set("description", e.target.value)}
            placeholder="Who works this shift"
          />
        </div>
        {error ? <p className="text-sm text-danger">{error}</p> : null}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={m.pending}
            onClick={async () => {
              try {
                await m.run({
                  ...form,
                  breakStart: form.breakStart || null,
                  breakEnd: form.breakEnd || null,
                });
                toast.success("Shift created");
                onOpenChange(false);
              } catch (e) {
                setError(e instanceof Error ? e.message : "Something went wrong");
              }
            }}
          >
            {m.pending ? <Loader2 className="animate-spin" /> : null}
            Create shift
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function PatternsView() {
  const { data, loading } = useApi(listPatterns, []);
  if (loading && !data) return <LoadingBlock />;
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {(data ?? []).map((p) => (
        <Panel
          key={p.id}
          className="min-w-0"
          title={
            <span className="inline-flex items-center gap-2">
              {p.name}
              {p.isDefault ? (
                <StatusBadge tone="brand" dot={false}>
                  Default for new hires
                </StatusBadge>
              ) : null}
            </span>
          }
          description={p.description}
          actions={
            <span className="whitespace-nowrap text-sm font-semibold tabular">
              {num(p.employees)} employees
            </span>
          }
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-[480px] text-xs">
              <thead>
                <tr className="text-muted-foreground">
                  <th className="w-16 pb-2 text-left font-medium" />
                  {DOW.map((d) => (
                    <th key={d} className="pb-2 text-left font-medium">
                      {d}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {p.preview.map((w) => (
                  <tr key={w.label}>
                    <td className="py-1 pr-2 text-muted-foreground">{w.label}</td>
                    {w.days.map((c, i) => (
                      <td key={i} className="py-1 pr-1">
                        <ShiftChip code={c} small showTime={false} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2 text-xs sm:grid-cols-4">
            <div>
              <dt className="text-muted-foreground">Work week</dt>
              <dd className="font-medium">{p.workWeek} days</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Rotation</dt>
              <dd className="font-medium">{p.rotation}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Holidays</dt>
              <dd className="font-medium">
                {p.observesHolidays ? "Off on public holidays" : "Works holidays"}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Effective from</dt>
              <dd className="font-medium">{fmtDate(p.effectiveFrom)}</dd>
            </div>
          </dl>
          <p className="mt-3 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            <MapPin className="h-3.5 w-3.5" />
            Used at{" "}
            {p.sites
              .map((s) => branchById(s)?.name)
              .filter(Boolean)
              .join(", ") || "no site yet"}
            {p.shortestDay
              ? `. Shortest workday: ${p.shortestDay}, for PP 35/2021 holiday overtime.`
              : "."}
          </p>
        </Panel>
      ))}
    </div>
  );
}
