import { useEffect, useRef, useState } from "react";
import { ImagePlus, Loader2, MoreHorizontal, Printer, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { useMutation } from "@/lib/use-api";
import {
  addStationPhoto,
  createStation,
  regenerateStationQr,
  removeStationPhoto,
  renameStation,
  replaceStationPhoto,
  type StationAdminRow,
} from "@/lib/api/settings-stations";
import { fmtDate } from "@/lib/format";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { ConfirmDialog, Field, attempt, errorMessage } from "@/components/settings/shared";
import { QrCode, StoredImage } from "@/components/time/station-image";

type NameMode =
  | { kind: "add"; branchId: string; siteName: string }
  | { kind: "rename"; station: StationAdminRow }
  | null;

/** Add a station to a site, or rename one. */
export function StationNameDialog({
  mode,
  onClose,
  onCreated,
}: {
  mode: NameMode;
  onClose: () => void;
  onCreated?: (s: StationAdminRow) => void;
}) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const create = useMutation(createStation);
  const rename = useMutation(renameStation);
  const pending = create.pending || rename.pending;
  useEffect(() => {
    if (mode) {
      setName(mode.kind === "rename" ? mode.station.name : "");
      setError(null);
    }
  }, [mode]);
  const submit = async () => {
    if (!mode) return;
    if (name.trim().length < 3) {
      setError("Enter a station name of at least 3 characters.");
      return;
    }
    try {
      if (mode.kind === "add") {
        const s = await create.run(mode.branchId, name);
        toast.success(`${s.name} added. Add reference photos, then print its QR poster.`);
        onClose();
        onCreated?.(s);
      } else {
        await rename.run(mode.station.id, name);
        toast.success("Station renamed");
        onClose();
      }
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  return (
    <Dialog open={!!mode} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{mode?.kind === "rename" ? "Rename station" : "Add QR station"}</DialogTitle>
          <DialogDescription>
            {mode?.kind === "add"
              ? mode.siteName
              : mode?.kind === "rename"
                ? `${mode.station.siteName}, station ${mode.station.code}`
                : null}
          </DialogDescription>
        </DialogHeader>
        <Field
          label="Station name"
          htmlFor="station-name"
          error={error}
          hint="Printed on the poster, for example Main gate or Warehouse dock."
        >
          <Input
            id="station-name"
            value={name}
            autoFocus
            maxLength={40}
            onChange={(e) => {
              setName(e.target.value);
              setError(null);
            }}
            onKeyDown={(e) => e.key === "Enter" && void submit()}
          />
        </Field>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void submit()} disabled={pending}>
            {pending ? <Loader2 className="animate-spin" /> : null}
            {mode?.kind === "rename" ? "Save name" : "Add station"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function RegenerateQrDialog({
  station,
  onClose,
}: {
  station: StationAdminRow | null;
  onClose: () => void;
}) {
  const m = useMutation(regenerateStationQr);
  return (
    <ConfirmDialog
      open={!!station}
      onOpenChange={(o) => !o && onClose()}
      title={`Regenerate the QR code for ${station?.name}?`}
      description={
        <>
          The poster now posted at {station?.name}, {station?.siteName} stops working right away.
          Employees can&apos;t clock in there until you print and post the new poster.
        </>
      }
      confirmLabel="Regenerate QR"
      onConfirm={() =>
        attempt(
          () => m.run(station!.id),
          `New QR issued for ${station?.name}. Print the poster to replace the old one.`,
        )
      }
    />
  );
}

/** One station: its QR code and poster, and the reference photos. */
export function StationSheet({
  station,
  onClose,
  onRename,
  onRegenerate,
  onDeactivate,
}: {
  station: StationAdminRow | null;
  onClose: () => void;
  onRename: (s: StationAdminRow) => void;
  onRegenerate: (s: StationAdminRow) => void;
  onDeactivate: (s: StationAdminRow) => void;
}) {
  const add = useMutation(addStationPhoto);
  const replace = useMutation(replaceStationPhoto);
  const remove = useMutation(removeStationPhoto);
  const fileRef = useRef<HTMLInputElement>(null);
  const [target, setTarget] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const busy = add.pending || replace.pending;

  const pick = (photoId: string | null) => {
    setTarget(photoId);
    fileRef.current?.click();
  };
  const onFile = async (file: File | undefined) => {
    if (!file || !station) return;
    if (target)
      await attempt(() => replace.run(station.id, target, file), "Reference photo replaced");
    else await attempt(() => add.run(station.id, file), "Reference photo added");
  };

  return (
    <Sheet open={!!station} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-lg">
        {station ? (
          <>
            <SheetHeader className="border-b px-6 py-4">
              <SheetTitle className="flex items-center gap-2">
                {station.name}
                {!station.active ? <StatusBadge tone="neutral">Inactive</StatusBadge> : null}
              </SheetTitle>
              <SheetDescription>
                {station.siteName}, station {station.code}
              </SheetDescription>
            </SheetHeader>
            <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
              <section className="flex flex-col gap-4 sm:flex-row sm:items-start">
                <div className="self-start rounded-lg border bg-white p-2">
                  <QrCode value={station.qrPayload} size={132} />
                </div>
                <div className="min-w-0 flex-1 space-y-3">
                  <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                    <dt className="text-muted-foreground">QR version</dt>
                    <dd className="font-medium tabular">{station.qrVersion}</dd>
                    <dt className="text-muted-foreground">Issued</dt>
                    <dd className="font-medium">{fmtDate(station.qrIssuedAt)}</dd>
                  </dl>
                  <div className="flex flex-wrap gap-2">
                    <Button asChild size="sm" disabled={!station.active}>
                      <a
                        href={station.posterPath}
                        className={!station.active ? "pointer-events-none opacity-50" : undefined}
                      >
                        <Printer /> Print QR poster
                      </a>
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={!station.active}
                      onClick={() => onRegenerate(station)}
                    >
                      <RefreshCw /> Regenerate QR
                    </Button>
                  </div>
                </div>
              </section>

              <section>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold">Reference photos</p>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy || station.photos.length >= 4}
                    onClick={() => pick(null)}
                  >
                    {busy && !target ? <Loader2 className="animate-spin" /> : <ImagePlus />}
                    Add photo
                  </Button>
                </div>
                {station.photos.length ? (
                  <ul className="grid grid-cols-3 gap-3">
                    {station.photos.map((p) => (
                      <li key={p.id} className="relative min-w-0">
                        <StoredImage
                          path={p.path}
                          alt={`Reference photo of ${station.name}`}
                          className="aspect-[3/4] w-full rounded-lg border"
                        />
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              variant="secondary"
                              size="icon"
                              className="absolute right-1.5 top-1.5 h-7 w-7 bg-card/90 shadow-sm"
                              aria-label={`Actions for ${p.fileName}`}
                            >
                              {busy && target === p.id ? (
                                <Loader2 className="animate-spin" />
                              ) : (
                                <MoreHorizontal />
                              )}
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onSelect={() => pick(p.id)}>
                              Replace photo
                            </DropdownMenuItem>
                            <DropdownMenuItem asChild>
                              <a href={p.path}>Open full size</a>
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              disabled={station.photos.length <= 1}
                              onSelect={() => setRemoving(p.id)}
                            >
                              Remove
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                        <p className="mt-1 truncate text-xs text-muted-foreground">
                          {fmtDate(p.addedAt)}
                        </p>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <button
                    type="button"
                    onClick={() => pick(null)}
                    className="flex w-full cursor-pointer flex-col items-center gap-1 rounded-lg border border-dashed px-4 py-8 text-center text-sm hover:border-primary/40 hover:bg-muted/40"
                  >
                    <ImagePlus className="h-5 w-5 text-plum" />
                    <span className="font-medium">Add a reference photo</span>
                    <span className="text-xs text-muted-foreground">
                      The background check needs at least one.
                    </span>
                  </button>
                )}
                <p className="mt-3 text-xs text-muted-foreground">
                  Take photos from where employees stand for their selfie, at face height.
                </p>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    void onFile(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
              </section>
            </div>
            <SheetFooter className="flex-row justify-between border-t px-6 py-3 sm:justify-between">
              {station.active ? (
                <Button
                  variant="ghost"
                  className="text-danger"
                  onClick={() => onDeactivate(station)}
                >
                  Deactivate
                </Button>
              ) : (
                <span />
              )}
              <Button variant="outline" onClick={() => onRename(station)}>
                Rename
              </Button>
            </SheetFooter>
            <ConfirmDialog
              open={!!removing}
              onOpenChange={(o) => !o && setRemoving(null)}
              title="Remove this reference photo?"
              description={`Selfies at ${station.name} are no longer compared with it.`}
              confirmLabel="Remove photo"
              onConfirm={() =>
                attempt(() => remove.run(station.id, removing!), "Reference photo removed")
              }
            />
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
