/**
 * Talenta's "Select employee" side panel: the list of employees on the left,
 * the ones already picked ("Assigned employees") on the right. Used by mass
 * resign, prorate, PTKP adjustment and bulk update.
 */
import { SheetActions } from "@/components/app/sheet-actions";
import { useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PersonAvatar } from "@/components/app/person";
import { useScope } from "@/lib/session";
import { employees, type Employee } from "@/mocks/data/employees";
import { departments, entities, entityById } from "@/mocks/data/company";
import { positionName } from "@/mocks/employees/labels";
import { cn } from "@/lib/utils";
import { num } from "@/lib/format";
import { titleNode } from "@/lib/title-case";

const ALL = "__all";

export function EmployeeMultiPicker({
  open,
  onOpenChange,
  value,
  onChange,
  eligible = (e) => e.active,
  title = "Select employees",
  description,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  value: string[];
  onChange: (ids: string[]) => void;
  /** Who can be picked. Defaults to active employees. */
  eligible?: (e: Employee) => boolean;
  title?: string;
  description?: string;
}) {
  const scope = useScope();
  const [draft, setDraft] = useState<string[]>(value);
  const [q, setQ] = useState("");
  const [qPicked, setQPicked] = useState("");
  const [company, setCompany] = useState(ALL);
  const [dept, setDept] = useState(ALL);

  const pool = useMemo(
    () =>
      employees
        .filter((e) => scope.visibleEmployee(e) && eligible(e))
        .sort((a, b) => a.fullName.localeCompare(b.fullName)),
    [scope, eligible],
  );
  const picked = new Set(draft);
  const match = (e: Employee, needle: string) =>
    !needle ||
    `${e.fullName} ${e.employeeId} ${positionName(e.positionId)}`
      .toLowerCase()
      .includes(needle.toLowerCase());
  const left = pool.filter(
    (e) =>
      !picked.has(e.id) &&
      match(e, q) &&
      (company === ALL || e.entityId === company) &&
      (dept === ALL || e.departmentId === dept),
  );
  const right = pool.filter((e) => picked.has(e.id) && match(e, qPicked));
  const companyOpts = entities.filter((x) => scope.entityIds.includes(x.id));

  return (
    <Sheet
      open={open}
      onOpenChange={(v) => {
        if (v) setDraft(value);
        onOpenChange(v);
      }}
    >
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-[880px]">
        <SheetHeader className="border-b px-6 py-5">
          <SheetTitle>{titleNode(title)}</SheetTitle>
          <SheetDescription>
            {description ?? "Pick people on the left. They move to Assigned employees."}
          </SheetDescription>
        </SheetHeader>

        <div className="grid min-h-0 flex-1 grid-cols-1 divide-y md:grid-cols-2 md:divide-x md:divide-y-0">
          <section className="flex min-h-0 flex-col">
            <div className="space-y-2.5 border-b px-5 py-4">
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold">
                  Employees{" "}
                  <span className="font-normal text-muted-foreground">{num(left.length)}</span>
                </p>
                <button
                  type="button"
                  className="text-sm font-medium text-primary hover:underline disabled:opacity-40"
                  disabled={!left.length}
                  onClick={() => setDraft((d) => [...d, ...left.map((e) => e.id)])}
                >
                  Add All
                </button>
              </div>
              <SearchBox value={q} onChange={setQ} placeholder="Search name or ID" />
              <div className={cn("grid gap-2", companyOpts.length > 1 && "grid-cols-2")}>
                {companyOpts.length > 1 ? (
                  <Select value={company} onValueChange={setCompany}>
                    <SelectTrigger className="h-9">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={ALL}>All companies</SelectItem>
                      {companyOpts.map((x) => (
                        <SelectItem key={x.id} value={x.id}>
                          {x.legalName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : null}
                <Select value={dept} onValueChange={setDept}>
                  <SelectTrigger className="h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL}>All departments</SelectItem>
                    {departments.map((d) => (
                      <SelectItem key={d.id} value={d.id}>
                        {d.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <ul className="min-h-0 flex-1 overflow-y-auto p-2">
              {left.slice(0, 200).map((e) => (
                <li key={e.id}>
                  <label className="flex cursor-pointer items-center gap-3 rounded-md px-3 py-2 hover:bg-muted/60">
                    <Checkbox
                      checked={false}
                      onCheckedChange={() => setDraft((d) => [...d, e.id])}
                    />
                    <PersonRow e={e} />
                  </label>
                </li>
              ))}
              {!left.length ? (
                <li className="px-3 py-10 text-center text-sm text-muted-foreground">
                  No one else matches.
                </li>
              ) : null}
            </ul>
          </section>

          <section className="flex min-h-0 flex-col bg-muted/25">
            <div className="space-y-2.5 border-b px-5 py-4">
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold">
                  Assigned Employees{" "}
                  <span className="font-normal text-muted-foreground">{num(draft.length)}</span>
                </p>
                <button
                  type="button"
                  className="text-sm font-medium text-primary hover:underline disabled:opacity-40"
                  disabled={!draft.length}
                  onClick={() => setDraft([])}
                >
                  Clear Selection
                </button>
              </div>
              <SearchBox value={qPicked} onChange={setQPicked} placeholder="Search assigned" />
            </div>
            <ul className="min-h-0 flex-1 overflow-y-auto p-2">
              {right.map((e) => (
                <li
                  key={e.id}
                  className="flex items-center gap-3 rounded-md px-3 py-2 hover:bg-card"
                >
                  <PersonRow e={e} />
                  <button
                    type="button"
                    aria-label={`Remove ${e.fullName}`}
                    onClick={() => setDraft((d) => d.filter((x) => x !== e.id))}
                    className="ml-auto rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </li>
              ))}
              {!draft.length ? (
                <li className="px-3 py-10 text-center text-sm text-muted-foreground">
                  Nobody picked yet.
                </li>
              ) : null}
            </ul>
          </section>
        </div>

        <SheetActions>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={!draft.length}
            onClick={() => {
              onChange(draft);
              onOpenChange(false);
            }}
          >
            {draft.length ? `Select ${num(draft.length)} employees` : "Select employees"}
          </Button>
        </SheetActions>
      </SheetContent>
    </Sheet>
  );
}

function PersonRow({ e }: { e: Employee }) {
  return (
    <span className="flex min-w-0 items-center gap-3">
      <PersonAvatar id={e.id} name={e.fullName} hue={e.avatarHue} size={30} />
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium">{e.fullName}</span>
        <span className="block truncate text-[13px] text-muted-foreground">
          {e.employeeId}, {positionName(e.positionId)}, {entityById(e.entityId)?.legalName}
        </span>
      </span>
    </span>
  );
}

function SearchBox({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
}) {
  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="h-9 pl-8"
      />
    </div>
  );
}
