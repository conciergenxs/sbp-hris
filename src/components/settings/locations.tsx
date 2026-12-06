import { useState } from "react";
import {
  Building,
  Factory,
  Loader2,
  MapPin,
  MoreHorizontal,
  Pencil,
  Plus,
  Power,
  Warehouse,
  Wrench,
} from "lucide-react";
import { useApi, useMutation } from "@/lib/use-api";
import {
  listLocations,
  saveLocation,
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
import { cn } from "@/lib/utils";

const KIND = {
  office: { label: "Office", icon: Building },
  warehouse: { label: "Warehouse", icon: Warehouse },
  factory: { label: "Factory", icon: Factory },
  workshop: { label: "Workshop", icon: Wrench },
} as const;

function seedOf(s: string) {
  let h = 7;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h;
}

/** Stylised site map with the live-attendance geofence drawn to scale. */
function GeofenceMap({
  id,
  radius,
  className,
}: {
  id: string;
  radius: number;
  className?: string;
}) {
  const s = seedOf(id);
  const streets = Array.from({ length: 5 }, (_, i) => ({
    horizontal: i % 2 === 0,
    pos: 12 + (((s >> (i * 3)) & 0x3f) % 76),
    w: 2 + ((s >> (i * 5)) & 3),
  }));
  // 120 px wide map ≈ 1.2 km across.
  const r = Math.max(6, (radius / 1200) * 120);
  return (
    <svg
      viewBox="0 0 240 120"
      preserveAspectRatio="xMidYMid slice"
      className={cn("block h-full w-full", className)}
      role="img"
      aria-label={`Geofence radius ${radius} metres`}
    >
      <defs>
        <pattern id={`g-${id}`} width="12" height="12" patternUnits="userSpaceOnUse">
          <path d="M 12 0 L 0 0 0 12" fill="none" stroke="#e9dfe6" strokeWidth="0.6" />
        </pattern>
      </defs>
      <rect width="240" height="120" fill="#f8f3f6" />
      <rect width="240" height="120" fill={`url(#g-${id})`} />
      {streets.map((st, i) =>
        st.horizontal ? (
          <rect
            key={i}
            x="0"
            y={st.pos}
            width="240"
            height={st.w}
            fill="#fff"
            stroke="#eadfe7"
            strokeWidth="0.5"
          />
        ) : (
          <rect
            key={i}
            x={st.pos * 2.4}
            y="0"
            width={st.w}
            height="120"
            fill="#fff"
            stroke="#eadfe7"
            strokeWidth="0.5"
          />
        ),
      )}
      <circle
        cx="120"
        cy="60"
        r={r}
        fill="rgba(196,0,122,0.10)"
        stroke="#C4007A"
        strokeWidth="1.2"
        strokeDasharray="3 2"
        style={{ transition: "r 200ms ease" }}
      />
      <circle cx="120" cy="60" r="4" fill="#652761" stroke="#fff" strokeWidth="1.5" />
    </svg>
  );
}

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
        description="Work sites with their address, live-attendance geofence and the UMK that sets the minimum wage check in payroll."
        actions={
          <Button onClick={() => setEditing("new")}>
            <Plus /> Add location
          </Button>
        }
      />
      {loading && !data ? (
        <LoadingBlock />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {rows.map((b) => {
            const K = KIND[b.kind];
            return (
              <Panel key={b.id} bodyClassName="p-0" className={cn(!b.meta.active && "opacity-70")}>
                <div className="relative h-32 overflow-hidden rounded-t-xl border-b">
                  <GeofenceMap id={b.id} radius={b.radius} />
                  <span className="absolute left-3 top-3 rounded-md bg-card/95 px-2 py-0.5 text-xs font-medium shadow-sm">
                    Geofence {num(b.radius)} m
                  </span>
                  <span className="absolute right-3 top-3 rounded-md bg-card/95 px-2 py-0.5 font-mono text-[11px] text-muted-foreground shadow-sm">
                    {b.lat.toFixed(4)}, {b.lng.toFixed(4)}
                  </span>
                </div>
                <div className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <K.icon className="h-4 w-4 text-plum" />
                        <h3 className="text-sm font-semibold">{b.name}</h3>
                        <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px]">
                          {b.meta.code}
                        </span>
                        {!b.meta.active ? (
                          <StatusBadge tone="neutral" dot={false}>
                            Inactive
                          </StatusBadge>
                        ) : null}
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {entities.find((e) => e.id === b.entityId)?.legalName}
                      </p>
                    </div>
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
                            <Power /> Deactivate
                          </DropdownMenuItem>
                        ) : (
                          <DropdownMenuItem
                            onSelect={() =>
                              void attempt(() => toggle.run(b.id, true), `${b.name} activated`)
                            }
                          >
                            <Power /> Activate
                          </DropdownMenuItem>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                  <p className="mt-2 flex gap-1.5 text-sm text-muted-foreground">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {b.address}
                  </p>
                  <dl className="mt-3 grid grid-cols-3 gap-2 border-t pt-3 text-xs">
                    <div>
                      <dt className="text-muted-foreground">Employees</dt>
                      <dd className="mt-0.5 text-sm font-semibold tabular">{num(b.headcount)}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">UMK {new Date().getFullYear()}</dt>
                      <dd className="mt-0.5 text-sm font-semibold tabular">{idr(b.umk)}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Clock-in</dt>
                      <dd className="mt-0.5 text-sm font-medium">
                        {b.meta.attendance === "GPS and face recognition"
                          ? "GPS and face"
                          : b.meta.attendance === "Face recognition"
                            ? "Face device"
                            : "GPS"}
                      </dd>
                    </div>
                  </dl>
                </div>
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
  lat: -6.2,
  lng: 106.8,
  radius: 100,
  umk: 5_729_876,
  phone: "",
  attendance: "GPS and face recognition",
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
        lat: row.lat,
        lng: row.lng,
        radius: row.radius,
        umk: row.umk,
        phone: row.meta.phone,
        attendance: row.meta.attendance,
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
    coords: !(form.lat >= -11 && form.lat <= 6 && form.lng >= 95 && form.lng <= 141)
      ? "The coordinates must be inside Indonesia."
      : null,
  };
  const valid = !Object.values(errs).some(Boolean);
  return (
    <Sheet open={row !== null} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-lg">
        <SheetHeader className="border-b px-6 py-4">
          <SheetTitle>{row === "new" ? "Add location" : "Edit location"}</SheetTitle>
          <SheetDescription>Changes to the geofence apply to the next clock-in.</SheetDescription>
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
                  {Object.entries(KIND).map(([k, v]) => (
                    <SelectItem key={k} value={k}>
                      {v.label}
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

          <div className="rounded-xl border">
            <div className="h-36 overflow-hidden rounded-t-xl border-b">
              <GeofenceMap id={form.id ?? "new"} radius={form.radius} />
            </div>
            <div className="grid gap-4 p-4">
              <div className="grid grid-cols-2 gap-3">
                <Field label="Latitude" htmlFor="loc-lat">
                  <Input
                    id="loc-lat"
                    type="number"
                    step="0.0001"
                    className="font-mono"
                    value={form.lat}
                    onChange={(e) => set("lat", Number(e.target.value))}
                  />
                </Field>
                <Field label="Longitude" htmlFor="loc-lng">
                  <Input
                    id="loc-lng"
                    type="number"
                    step="0.0001"
                    className="font-mono"
                    value={form.lng}
                    onChange={(e) => set("lng", Number(e.target.value))}
                  />
                </Field>
              </div>
              {touched && errs.coords ? (
                <p className="-mt-2 text-xs text-danger">{errs.coords}</p>
              ) : null}
              <div className="grid gap-1.5">
                <div className="flex items-baseline justify-between">
                  <label htmlFor="loc-radius" className="text-[0.8rem] font-medium">
                    Geofence radius
                  </label>
                  <span className="text-sm font-semibold tabular">{num(form.radius)} m</span>
                </div>
                <input
                  id="loc-radius"
                  type="range"
                  min={25}
                  max={1000}
                  step={5}
                  value={form.radius}
                  onChange={(e) => set("radius", Number(e.target.value))}
                  className="w-full cursor-pointer accent-[var(--magenta)]"
                />
                <div className="flex justify-between text-[11px] text-muted-foreground">
                  <span>25 m</span>
                  <span>Factories usually need 150 to 250 m</span>
                  <span>1 km</span>
                </div>
              </div>
              <Field label="Clock-in method">
                <Select
                  value={form.attendance}
                  onValueChange={(v) => set("attendance", v as LocationInput["attendance"])}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="GPS">GPS in the employee app</SelectItem>
                    <SelectItem value="Face recognition">Face recognition device</SelectItem>
                    <SelectItem value="GPS and face recognition">
                      GPS and face recognition
                    </SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            </div>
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
