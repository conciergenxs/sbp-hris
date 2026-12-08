import { useState } from "react";
import { Loader2, MoreHorizontal, Pencil, Plus, Power } from "lucide-react";
import { useApi, useMutation } from "@/lib/use-api";
import {
  listLocations,
  saveLocation,
  setLocationActive,
  type LocationInput,
  type LocationRow,
} from "@/lib/api/settings";
import {
  listStationsAdmin,
  setStationActive,
  type StationAdminRow,
} from "@/lib/api/settings-stations";
import { fmtDate, idr, num } from "@/lib/format";
import { useSession } from "@/lib/session";
import { entities } from "@/mocks/data/company";
import { EmptyState, LoadingBlock, Panel } from "@/components/app/page";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SettingsHeader } from "@/components/settings/nav";
import { ConfirmDialog, Field, attempt } from "@/components/settings/shared";
import {
  RegenerateQrDialog,
  StationNameDialog,
  StationSheet,
} from "@/components/settings/stations";
import { StoredImage } from "@/components/time/station-image";
import { cn } from "@/lib/utils";

const KIND_LABEL = {
  office: "Office",
  warehouse: "Warehouse",
  factory: "Factory",
  workshop: "Workshop",
} as const;

export function LocationsPage() {
  const { data, loading } = useApi(listLocations, []);
  const { data: stations } = useApi(listStationsAdmin, []);
  const session = useSession();
  const [editing, setEditing] = useState<LocationRow | "new" | null>(null);
  const [deactivating, setDeactivating] = useState<LocationRow | null>(null);
  const [adding, setAdding] = useState<LocationRow | null>(null);
  const [renaming, setRenaming] = useState<StationAdminRow | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [regenerating, setRegenerating] = useState<StationAdminRow | null>(null);
  const [stationOff, setStationOff] = useState<StationAdminRow | null>(null);
  const toggle = useMutation(setLocationActive);
  const toggleStation = useMutation(setStationActive);
  const rows = (data ?? []).filter((b) => session.entityIdsInView.includes(b.entityId));
  const open = stations?.find((s) => s.id === openId) ?? null;

  return (
    <div>
      <SettingsHeader
        title="Locations"
        description="Work sites, their QR clock-in stations and the UMK used in payroll."
        actions={
          <Button onClick={() => setEditing("new")}>
            <Plus /> Add location
          </Button>
        }
      />
      {loading && !data ? (
        <LoadingBlock />
      ) : (
        <div className="space-y-6">
          {rows.map((b) => {
            const list = (stations ?? []).filter((s) => s.branchId === b.id);
            return (
              <Panel
                key={b.id}
                flush
                className={cn(!b.meta.active && "opacity-70")}
                title={
                  <span className="flex flex-wrap items-center gap-2">
                    {b.name}
                    <span className="font-mono text-xs font-normal text-muted-foreground">
                      {b.meta.code}
                    </span>
                    {!b.meta.active ? <StatusBadge tone="neutral">Inactive</StatusBadge> : null}
                  </span>
                }
                description={`${KIND_LABEL[b.kind]}, ${entities.find((e) => e.id === b.entityId)?.legalName ?? ""}`}
                actions={
                  <>
                    <Button size="sm" variant="outline" onClick={() => setAdding(b)}>
                      <Plus /> Add station
                    </Button>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          aria-label={`Actions for ${b.name}`}
                        >
                          <MoreHorizontal />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onSelect={() => setEditing(b)}>
                          <Pencil /> Edit location
                        </DropdownMenuItem>
                        {b.meta.active ? (
                          <DropdownMenuItem onSelect={() => setDeactivating(b)}>
                            <Power /> Deactivate location
                          </DropdownMenuItem>
                        ) : (
                          <DropdownMenuItem
                            onSelect={() =>
                              void attempt(() => toggle.run(b.id, true), `${b.name} activated`)
                            }
                          >
                            <Power /> Activate location
                          </DropdownMenuItem>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </>
                }
              >
                <dl className="grid grid-cols-2 gap-x-6 gap-y-3 border-b px-6 py-3 text-sm md:grid-cols-4">
                  <div className="min-w-0">
                    <dt className="text-xs text-muted-foreground">Employees</dt>
                    <dd className="mt-0.5 font-medium tabular">{num(b.headcount)}</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-xs text-muted-foreground">
                      UMK {new Date().getFullYear()}
                    </dt>
                    <dd className="mt-0.5 font-medium tabular">{idr(b.umk)}</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-xs text-muted-foreground">Clock-in</dt>
                    <dd className="mt-0.5 font-medium">{b.meta.attendance}</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-xs text-muted-foreground">Selfie checks pass at</dt>
                    <dd className="mt-0.5 font-medium tabular">
                      Face {b.checks.face}%, background {b.checks.background}%
                    </dd>
                  </div>
                </dl>
                {list.length ? (
                  <ul className="divide-y">
                    {list.map((s) => (
                      <li
                        key={s.id}
                        className={cn(
                          "flex h-14 cursor-pointer items-center gap-3 px-6 hover:bg-accent/40",
                          !s.active && "text-muted-foreground",
                        )}
                        onClick={() => setOpenId(s.id)}
                      >
                        {s.photos[0] ? (
                          <StoredImage
                            path={s.photos[0].path}
                            alt=""
                            className="h-9 w-9 shrink-0 rounded-md border"
                          />
                        ) : (
                          <span className="h-9 w-9 shrink-0 rounded-md border border-dashed" />
                        )}
                        <span className="min-w-0 flex-1 truncate text-sm font-medium">
                          {s.name}
                          <span className="ml-2 font-mono text-xs font-normal text-muted-foreground">
                            {s.code}
                          </span>
                        </span>
                        <span className="hidden w-48 truncate text-sm text-muted-foreground md:block">
                          QR version {s.qrVersion}, {fmtDate(s.qrIssuedAt)}
                        </span>
                        <span className="hidden w-36 text-sm text-muted-foreground lg:block">
                          {s.photos.length === 0 ? (
                            <StatusBadge tone="warning">No reference photo</StatusBadge>
                          ) : s.photos.length === 1 ? (
                            "1 reference photo"
                          ) : (
                            `${s.photos.length} reference photos`
                          )}
                        </span>
                        {!s.active ? <StatusBadge tone="neutral">Inactive</StatusBadge> : null}
                        <a
                          href={s.posterPath}
                          onClick={(e) => e.stopPropagation()}
                          className={cn(
                            "hidden h-8 items-center rounded-md px-3 text-sm font-medium text-primary hover:bg-magenta-soft/60 sm:inline-flex",
                            !s.active && "pointer-events-none opacity-50",
                          )}
                        >
                          Print QR poster
                        </a>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 shrink-0"
                              aria-label={`Actions for ${s.name}`}
                            >
                              <MoreHorizontal />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
                            <DropdownMenuItem onSelect={() => setOpenId(s.id)}>
                              Open station
                            </DropdownMenuItem>
                            <DropdownMenuItem asChild disabled={!s.active}>
                              <a href={s.posterPath}>Print QR poster</a>
                            </DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => setRenaming(s)}>
                              Rename
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              disabled={!s.active}
                              onSelect={() => setRegenerating(s)}
                            >
                              Regenerate QR
                            </DropdownMenuItem>
                            {s.active ? (
                              <DropdownMenuItem onSelect={() => setStationOff(s)}>
                                Deactivate
                              </DropdownMenuItem>
                            ) : (
                              <DropdownMenuItem
                                onSelect={() =>
                                  void attempt(
                                    () => toggleStation.run(s.id, true),
                                    `${s.name} activated`,
                                  )
                                }
                              >
                                Activate
                              </DropdownMenuItem>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <EmptyState
                    title="No QR stations at this site yet."
                    action={
                      <Button size="sm" variant="outline" onClick={() => setAdding(b)}>
                        <Plus /> Add station
                      </Button>
                    }
                  />
                )}
              </Panel>
            );
          })}
        </div>
      )}
      <LocationSheet row={editing} onClose={() => setEditing(null)} />
      <ConfirmDialog
        open={!!deactivating}
        onOpenChange={(o) => !o && setDeactivating(null)}
        title={`Deactivate ${deactivating?.name}?`}
        description="Employees can no longer clock in here. Sites with active employees must be emptied by transfer first."
        confirmLabel="Deactivate"
        onConfirm={() => attempt(() => toggle.run(deactivating!.id, false), "Location deactivated")}
      />
      <StationNameDialog
        mode={adding ? { kind: "add", branchId: adding.id, siteName: adding.name } : null}
        onClose={() => setAdding(null)}
        onCreated={(s) => setOpenId(s.id)}
      />
      <StationNameDialog
        mode={renaming ? { kind: "rename", station: renaming } : null}
        onClose={() => setRenaming(null)}
      />
      <RegenerateQrDialog station={regenerating} onClose={() => setRegenerating(null)} />
      <ConfirmDialog
        open={!!stationOff}
        onOpenChange={(o) => !o && setStationOff(null)}
        title={`Deactivate ${stationOff?.name}?`}
        description="Its QR code stops working right away. Clock-ins already recorded there stay as they are."
        confirmLabel="Deactivate station"
        onConfirm={() =>
          attempt(() => toggleStation.run(stationOff!.id, false), `${stationOff?.name} deactivated`)
        }
      />
      <StationSheet
        station={open}
        onClose={() => setOpenId(null)}
        onRename={(s) => setRenaming(s)}
        onRegenerate={(s) => setRegenerating(s)}
        onDeactivate={(s) => setStationOff(s)}
      />
    </div>
  );
}

const EMPTY: LocationInput = {
  name: "",
  code: "",
  entityId: "ent-sbp",
  kind: "office",
  address: "",
  city: "",
  umk: 5_729_876,
  phone: "",
  attendance: "QR and selfie or face terminal",
  faceThreshold: 85,
  backgroundThreshold: 70,
};

function Threshold({
  id,
  label,
  value,
  min,
  onChange,
}: {
  id: string;
  label: string;
  value: number;
  min: number;
  onChange: (v: number) => void;
}) {
  return (
    <div className="grid gap-1.5">
      <div className="flex items-baseline justify-between">
        <label htmlFor={id} className="text-[0.875rem] font-medium">
          {label}
        </label>
        <span className="text-sm font-semibold tabular">{value}%</span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={99}
        step={1}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full cursor-pointer accent-[var(--magenta)]"
      />
    </div>
  );
}

function LocationSheet({ row, onClose }: { row: LocationRow | "new" | null; onClose: () => void }) {
  const [form, setForm] = useState<LocationInput>(EMPTY);
  const [seen, setSeen] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const key = row === null ? null : row === "new" ? "new" : row.id;
  if (key !== seen) {
    setSeen(key);
    setTouched(false);
    if (row && row !== "new") {
      setForm({
        id: row.id,
        name: row.name,
        code: row.meta.code,
        entityId: row.entityId,
        kind: row.kind,
        address: row.address,
        city: row.city,
        umk: row.umk,
        phone: row.meta.phone,
        attendance: row.meta.attendance,
        faceThreshold: row.checks.face,
        backgroundThreshold: row.checks.background,
      });
    } else if (row === "new") setForm(EMPTY);
  }
  const save = useMutation(saveLocation);
  const set = <K extends keyof LocationInput>(k: K, v: LocationInput[K]) =>
    setForm((f) => ({ ...f, [k]: v }));
  const errs = {
    name: form.name.trim().length < 3 ? "Enter the location name." : null,
    code: !/^[A-Z]{2}-[A-Z]{3}$/.test(form.code) ? "Use a code like FC-CKP." : null,
    address: !form.address.trim() ? "Enter the address." : null,
  };
  const valid = !Object.values(errs).some(Boolean);
  return (
    <Sheet open={row !== null} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-lg">
        <SheetHeader className="border-b px-6 py-4">
          <SheetTitle>{row === "new" ? "Add location" : "Edit location"}</SheetTitle>
          <SheetDescription>Threshold changes apply to the next clock-in.</SheetDescription>
        </SheetHeader>
        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
          <div className="grid grid-cols-[1fr_8rem] gap-3">
            <Field label="Location name" htmlFor="loc-name" error={touched ? errs.name : null}>
              <Input
                id="loc-name"
                value={form.name}
                onChange={(e) => set("name", e.target.value)}
                placeholder="Store Mall Taman Anggrek"
              />
            </Field>
            <Field label="Site code" htmlFor="loc-code" error={touched ? errs.code : null}>
              <Input
                id="loc-code"
                className="font-mono"
                value={form.code}
                onChange={(e) => set("code", e.target.value.toUpperCase())}
                placeholder="ST-MTA"
              />
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Company">
              <Select value={form.entityId} onValueChange={(v) => set("entityId", v)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {entities.map((e) => (
                    <SelectItem key={e.id} value={e.id}>
                      {e.legalName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Type">
              <Select
                value={form.kind}
                onValueChange={(v) => set("kind", v as LocationInput["kind"])}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(KIND_LABEL).map(([k, v]) => (
                    <SelectItem key={k} value={k}>
                      {v}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>
          <Field label="Address" htmlFor="loc-addr" error={touched ? errs.address : null}>
            <Textarea
              id="loc-addr"
              rows={2}
              value={form.address}
              onChange={(e) => set("address", e.target.value)}
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="City or regency" htmlFor="loc-city">
              <Input
                id="loc-city"
                value={form.city}
                onChange={(e) => set("city", e.target.value)}
              />
            </Field>
            <Field label="Phone" htmlFor="loc-phone" optional>
              <Input
                id="loc-phone"
                value={form.phone}
                onChange={(e) => set("phone", e.target.value)}
              />
            </Field>
          </div>

          <div className="grid gap-5 border-t pt-4">
            <p className="text-sm font-semibold">Clock-in</p>
            <Field label="Methods">
              <Select
                value={form.attendance}
                onValueChange={(v) => set("attendance", v as LocationInput["attendance"])}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="QR and selfie">QR and selfie</SelectItem>
                  <SelectItem value="QR and selfie or face terminal">
                    QR and selfie or face terminal
                  </SelectItem>
                  <SelectItem value="Face terminal only">Face terminal only</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Threshold
              id="loc-face"
              label="Face match to pass"
              value={form.faceThreshold}
              min={50}
              onChange={(v) => set("faceThreshold", v)}
            />
            <Threshold
              id="loc-bg"
              label="Background match to pass"
              value={form.backgroundThreshold}
              min={30}
              onChange={(v) => set("backgroundThreshold", v)}
            />
            <p className="-mt-1 text-xs text-muted-foreground">
              A selfie below either threshold goes to HR review.
            </p>
          </div>

          <Field
            label="UMK (regional minimum wage)"
            htmlFor="loc-umk"
            hint="Payroll warns when a basic salary at this site falls below it."
          >
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
                Rp
              </span>
              <Input
                id="loc-umk"
                inputMode="numeric"
                className="pl-9 tabular"
                value={form.umk ? num(form.umk) : ""}
                onChange={(e) => set("umk", Number(e.target.value.replace(/\D/g, "")) || 0)}
              />
            </div>
          </Field>
        </div>
        <SheetFooter className="border-t px-6 py-3">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={save.pending}
            onClick={async () => {
              setTouched(true);
              if (!valid) return;
              if (
                await attempt(
                  () => save.run(form),
                  row === "new" ? "Location added" : "Location saved",
                )
              )
                onClose();
            }}
          >
            {save.pending ? <Loader2 className="animate-spin" /> : null}{" "}
            {row === "new" ? "Add location" : "Save location"}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
