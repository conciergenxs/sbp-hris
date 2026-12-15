import { SHOW_UMK } from "@/lib/features";
import { useState } from "react";
import { SheetActions } from "@/components/app/sheet-actions";
import { Loader2, MoreHorizontal, Pencil, Plus, Power } from "lucide-react";
import { useApi, useMutation } from "@/lib/use-api";
import {
  getMobileSetup,
  listLocations,
  saveLocation,
  updateMobileSetup,
  setLocationActive,
  type LocationInput,
  type LocationRow,
} from "@/lib/api/settings";
import { idr, num } from "@/lib/format";
import { useSession } from "@/lib/session";
import { entities } from "@/mocks/data/company";
import { LoadingBlock, Panel } from "@/components/app/page";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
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
import { SiteMap } from "@/components/geo/site-map";
import { siteCenter } from "@/mocks/time/geo";
import { cn } from "@/lib/utils";
import { titleNode } from "@/lib/title-case";

const KIND_LABEL = {
  office: "Office",
  warehouse: "Warehouse",
  factory: "Factory",
  workshop: "Workshop",
} as const;

export function LocationsPage() {
  const { data, loading } = useApi(listLocations, []);
  const session = useSession();
  const [editing, setEditing] = useState<LocationRow | "new" | null>(null);
  const [deactivating, setDeactivating] = useState<LocationRow | null>(null);
  const toggle = useMutation(setLocationActive);
  const rows = (data ?? []).filter((b) => session.entityIdsInView.includes(b.entityId));

  return (
    <div>
      <SettingsHeader
        title="Locations"
        description={
          SHOW_UMK
            ? "Work sites, the area employees clock in from, and the UMK used in payroll."
            : "Work sites and the area employees clock in from."
        }
        actions={
          <Button onClick={() => setEditing("new")}>
            <Plus /> Add location
          </Button>
        }
      />
      <MobileSetupCard />
      {loading && !data ? (
        <LoadingBlock />
      ) : (
        <div className="space-y-6">
          {rows.map((b) => {
            const pin = siteCenter(b.id);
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
                    <Button size="sm" variant="outline" onClick={() => setEditing(b)}>
                      <Pencil /> Edit area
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
                  {SHOW_UMK ? (
                    <div className="min-w-0">
                      <dt className="text-xs text-muted-foreground">
                        UMK {new Date().getFullYear()}
                      </dt>
                      <dd className="mt-0.5 font-medium tabular">{idr(b.umk)}</dd>
                    </div>
                  ) : null}
                  <div className="min-w-0">
                    <dt className="text-xs text-muted-foreground">Clock-in</dt>
                    <dd className="mt-0.5 font-medium">{b.meta.attendance}</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-xs text-muted-foreground">Attendance Area</dt>
                    <dd className="mt-0.5 font-medium tabular">{b.checks.radius} m radius</dd>
                  </div>
                </dl>
                <SiteMap
                  className="h-[220px] rounded-b-xl"
                  site={{ ...pin, radius: b.checks.radius }}
                  siteLabel={b.name}
                  fit
                  zoom={17}
                  padding={34}
                  label={`Attendance area of ${b.name}`}
                />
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
  attendance: "SBP People app",
  lat: -6.1754,
  lng: 106.8272,
  radius: 100,
  faceThreshold: 85,
};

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
        lat: siteCenter(row.id).lat,
        lng: siteCenter(row.id).lng,
        radius: row.checks.radius,
        faceThreshold: row.checks.face,
      });
    } else if (row === "new") setForm(EMPTY);
  }
  const save = useMutation(saveLocation);
  const set = <K extends keyof LocationInput>(k: K, v: LocationInput[K]) =>
    setForm((f) => ({ ...f, [k]: v }));
  const errs = {
    name: form.name.trim().length < 3 ? "Enter the location name." : null,
    code: !/^[A-Z]{2}-[A-Z]{3}$/.test(form.code) ? "Use a code like GD-DDP." : null,
    address: !form.address.trim() ? "Enter the address." : null,
  };
  const valid = !Object.values(errs).some(Boolean);
  return (
    <Sheet open={row !== null} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-lg">
        <SheetHeader className="border-b px-6 py-4">
          <SheetTitle>{row === "new" ? "Add location" : "Edit location"}</SheetTitle>
          <SheetDescription>Changes apply to the next clock-in.</SheetDescription>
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
            <p className="-mt-2 text-sm text-muted-foreground">
              Employees clock in with the SBP People app, inside the circle below.
            </p>
            <div className="grid gap-3">
              <div className="grid grid-cols-2 gap-3">
                <Field label="Pin latitude" htmlFor="loc-lat">
                  <Input
                    id="loc-lat"
                    type="number"
                    step="0.0001"
                    className="tabular"
                    value={form.lat}
                    onChange={(e) => set("lat", e.target.valueAsNumber || 0)}
                  />
                </Field>
                <Field label="Pin longitude" htmlFor="loc-lng">
                  <Input
                    id="loc-lng"
                    type="number"
                    step="0.0001"
                    className="tabular"
                    value={form.lng}
                    onChange={(e) => set("lng", e.target.valueAsNumber || 0)}
                  />
                </Field>
              </div>
              <div className="grid gap-1.5">
                <div className="flex items-baseline justify-between">
                  <label htmlFor="loc-radius" className="text-[0.875rem] font-medium">
                    Attendance Radius
                  </label>
                  <span className="text-sm font-semibold tabular">{form.radius} m</span>
                </div>
                <input
                  id="loc-radius"
                  type="range"
                  min={30}
                  max={1000}
                  step={10}
                  value={form.radius}
                  onChange={(e) => set("radius", Number(e.target.value))}
                  className="w-full cursor-pointer accent-[var(--magenta)]"
                />
              </div>
              <SiteMap
                className="h-[200px] rounded-lg border"
                site={{ lat: form.lat, lng: form.lng, radius: form.radius }}
                fit
                padding={28}
                label="Attendance area preview"
              />
              <p className="text-xs text-muted-foreground">
                Clock-ins outside the circle need a note and go to review. Inside it, nothing needs
                checking.
              </p>
            </div>
          </div>

          {SHOW_UMK ? (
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
          ) : null}
        </div>
        <SheetActions>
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
        </SheetActions>
      </SheetContent>
    </Sheet>
  );
}

/** Talenta's Mobile set up: the selfie and face recognition are optional. */
function MobileSetupCard() {
  const session = useSession();
  const { data } = useApi(getMobileSetup, []);
  const save = useMutation(updateMobileSetup);
  const canEdit = session.role.key === "super-admin";
  const row = (
    label: string,
    hint: string,
    checked: boolean,
    onChange: (v: boolean) => void,
    disabled?: boolean,
  ) => (
    <label
      className={cn("flex items-start justify-between gap-6 py-3.5", disabled && "opacity-60")}
    >
      <span>
        <span className="block text-sm font-medium">{titleNode(label)}</span>
        <span className="mt-0.5 block text-[13px] text-muted-foreground">{hint}</span>
      </span>
      <Switch
        checked={checked}
        disabled={disabled || !canEdit || save.pending}
        onCheckedChange={onChange}
        aria-label={label}
      />
    </label>
  );
  return (
    <Panel
      className="mb-6"
      title="Mobile set up"
      description="How employees clock in from the SBP People app. Only a clock-in outside the location's radius goes to review."
    >
      <div className="-my-3.5 divide-y">
        {row(
          "Selfie required",
          data?.selfieRequired
            ? "Every clock-in and clock-out needs a selfie."
            : "Off: employees can add a selfie, but they don't have to.",
          !!data?.selfieRequired,
          (v) =>
            void attempt(
              () => save.run({ selfieRequired: v }),
              v ? "Selfie is now required" : "Selfie is now optional",
            ),
        )}
        {row(
          "Face recognition",
          "Compares the selfie with the profile photo and shows the match on the record. It never blocks or flags a clock-in.",
          !!data?.faceRecognition,
          (v) =>
            void attempt(
              () => save.run({ faceRecognition: v }),
              v ? "Face recognition is on" : "Face recognition is off",
            ),
          !data?.selfieRequired,
        )}
      </div>
    </Panel>
  );
}
