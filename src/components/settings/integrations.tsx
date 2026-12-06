import { useState } from "react";
import {
  AlertTriangle,
  Banknote,
  BriefcaseBusiness,
  Calculator,
  CheckCircle2,
  Fingerprint,
  KeyRound,
  Landmark,
  Loader2,
  MessageCircle,
  Plug,
  RefreshCw,
  RotateCw,
  ScanFace,
  type LucideIcon,
} from "lucide-react";
import { useApi, useMutation } from "@/lib/use-api";
import {
  connectIntegration,
  disconnectIntegration,
  listIntegrations,
  restartDevice,
  syncDevice,
  syncIntegration,
  type AttendanceDevice,
  type Integration,
} from "@/lib/api/settings-workflow";
import { fmtRelative, num } from "@/lib/format";
import { useSession } from "@/lib/session";
import { branchById } from "@/mocks/data/company";
import { employeeById } from "@/mocks/data/employees";
import { LoadingBlock, Panel } from "@/components/app/page";
import { DataTable, type Column } from "@/components/app/data-table";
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
import { SettingsHeader } from "@/components/settings/nav";
import { ConfirmDialog, Field, attempt } from "@/components/settings/shared";
import { cn } from "@/lib/utils";

const ICONS: Record<string, LucideIcon> = {
  "int-jobstreet": BriefcaseBusiness,
  "int-devices": ScanFace,
  "int-bca": Banknote,
  "int-erp": Calculator,
  "int-ebupot": Landmark,
  "int-google": KeyRound,
  "int-whatsapp": MessageCircle,
  "int-bpjs": Fingerprint,
};

export function IntegrationsPage() {
  const { data, loading } = useApi(listIntegrations, []);
  const session = useSession();
  const [connecting, setConnecting] = useState<Integration | null>(null);
  const [disconnecting, setDisconnecting] = useState<Integration | null>(null);
  const [syncing, setSyncing] = useState<string | null>(null);
  const sync = useMutation(syncIntegration);
  const disconnect = useMutation(disconnectIntegration);

  const devices = (data?.devices ?? []).filter((d) =>
    session.entityIdsInView.includes(branchById(d.branchId)?.entityId ?? ""),
  );

  return (
    <div>
      <SettingsHeader
        title="Integrations"
        description="Systems SBP People exchanges data with. Credentials are encrypted and every connection change is written to the audit log."
      />
      {loading && !data ? (
        <LoadingBlock />
      ) : data ? (
        <>
          <div className="mb-6 grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
            {data.integrations.map((i) => {
              const Icon = ICONS[i.id] ?? Plug;
              return (
                <Panel key={i.id} bodyClassName="flex h-full flex-col p-4">
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-secondary text-plum">
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-sm font-semibold">{i.name}</h3>
                        <StatusBadge
                          tone={
                            i.status === "Connected"
                              ? "success"
                              : i.status === "Needs attention"
                                ? "warning"
                                : "neutral"
                          }
                        >
                          {i.status}
                        </StatusBadge>
                      </div>
                      <p className="text-xs text-muted-foreground">{i.category}</p>
                    </div>
                  </div>
                  <p className="mt-3 text-sm text-muted-foreground">{i.description}</p>
                  {i.status !== "Not connected" ? (
                    <dl className="mt-3 grid gap-1.5 rounded-lg bg-muted/40 p-3 text-xs">
                      <div className="flex justify-between gap-3">
                        <dt className="text-muted-foreground">Account</dt>
                        <dd className="truncate text-right font-medium">{i.account}</dd>
                      </div>
                      {i.details.map((d) => (
                        <div key={d.label} className="flex justify-between gap-3">
                          <dt className="text-muted-foreground">{d.label}</dt>
                          <dd className="text-right font-medium">{d.value}</dd>
                        </div>
                      ))}
                      <div className="flex justify-between gap-3">
                        <dt className="text-muted-foreground">Last sync</dt>
                        <dd className="text-right font-medium">
                          {i.lastSyncAt ? fmtRelative(i.lastSyncAt) : "-"}
                        </dd>
                      </div>
                    </dl>
                  ) : (
                    <ul className="mt-3 space-y-1 text-xs text-muted-foreground">
                      {i.scopes.map((s) => (
                        <li key={s} className="flex items-center gap-1.5">
                          <CheckCircle2 className="h-3 w-3" /> {s}
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="mt-auto flex flex-wrap items-center gap-2 pt-4">
                    {i.status === "Not connected" ? (
                      <Button size="sm" onClick={() => setConnecting(i)}>
                        <Plug /> Connect
                      </Button>
                    ) : (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={syncing === i.id}
                          onClick={async () => {
                            setSyncing(i.id);
                            await attempt(() => sync.run(i.id), `${i.name} synced`);
                            setSyncing(null);
                          }}
                        >
                          {syncing === i.id ? <Loader2 className="animate-spin" /> : <RefreshCw />}{" "}
                          Sync now
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-muted-foreground"
                          onClick={() => setDisconnecting(i)}
                        >
                          Disconnect
                        </Button>
                      </>
                    )}
                    {i.connectedById ? (
                      <span className="ml-auto text-[11px] text-muted-foreground">
                        by {employeeById(i.connectedById)?.fullName}
                      </span>
                    ) : null}
                  </div>
                </Panel>
              );
            })}
          </div>
          <Devices devices={devices} />
        </>
      ) : null}
      <ConnectDialog target={connecting} onClose={() => setConnecting(null)} />
      <ConfirmDialog
        open={!!disconnecting}
        onOpenChange={(o) => !o && setDisconnecting(null)}
        title={`Disconnect ${disconnecting?.name}?`}
        description={
          disconnecting?.id === "int-google"
            ? "Google sign-in is turned off. Admins must sign in with a password and two-factor code."
            : "Stored credentials are revoked and data stops syncing. Data already imported stays in SBP People."
        }
        confirmLabel="Disconnect"
        onConfirm={() =>
          attempt(() => disconnect.run(disconnecting!.id), `${disconnecting!.name} disconnected`)
        }
      />
    </div>
  );
}

function ConnectDialog({ target, onClose }: { target: Integration | null; onClose: () => void }) {
  const [account, setAccount] = useState("");
  const [secret, setSecret] = useState("");
  const [touched, setTouched] = useState(false);
  const connect = useMutation(connectIntegration);
  const close = () => {
    setAccount("");
    setSecret("");
    setTouched(false);
    onClose();
  };
  return (
    <Dialog open={!!target} onOpenChange={(o) => !o && close()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Connect {target?.name}</DialogTitle>
          <DialogDescription>
            SBP People will be able to: {target?.scopes.join(", ").toLowerCase()}.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <Field
            label="Account ID"
            htmlFor="int-acc"
            error={touched && !account.trim() ? "Enter the account ID." : null}
          >
            <Input
              id="int-acc"
              value={account}
              onChange={(e) => setAccount(e.target.value)}
              placeholder="NPP or company account ID"
            />
          </Field>
          <Field
            label="API key"
            htmlFor="int-key"
            error={touched && secret.length < 8 ? "Enter the API key from the provider." : null}
            hint="Stored encrypted. It is never shown again after saving."
          >
            <Input
              id="int-key"
              type="password"
              value={secret}
              onChange={(e) => setSecret(e.target.value)}
              autoComplete="off"
            />
          </Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={close}>
            Cancel
          </Button>
          <Button
            disabled={connect.pending}
            onClick={async () => {
              setTouched(true);
              if (!account.trim() || secret.length < 8) return;
              if (
                await attempt(() => connect.run(target!.id, account), `${target!.name} connected`)
              )
                close();
            }}
          >
            {connect.pending ? <Loader2 className="animate-spin" /> : null} Connect
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Devices({ devices }: { devices: AttendanceDevice[] }) {
  const [busy, setBusy] = useState<string | null>(null);
  const sync = useMutation(syncDevice);
  const restart = useMutation(restartDevice);
  const offline = devices.filter((d) => d.status === "Offline");
  const run = async (id: string, fn: () => Promise<unknown>, msg: string) => {
    setBusy(id);
    await attempt(fn, msg);
    setBusy(null);
  };
  const columns: Column<AttendanceDevice>[] = [
    {
      key: "name",
      header: "Device",
      cell: (d) => (
        <div className="leading-tight">
          <div className="font-medium">{d.name}</div>
          <div className="text-xs text-muted-foreground">{branchById(d.branchId)?.name}</div>
        </div>
      ),
      sort: (d) => `${branchById(d.branchId)?.name} ${d.name}`,
      csv: (d) => `${branchById(d.branchId)?.name} ${d.name}`,
    },
    {
      key: "model",
      header: "Model",
      cell: (d) => (
        <div className="leading-tight">
          <div className="text-sm">{d.model}</div>
          <div className="font-mono text-xs text-muted-foreground">
            {d.serial}, {d.ip}
          </div>
        </div>
      ),
      csv: (d) => d.model,
      hideOnMobile: true,
    },
    {
      key: "status",
      header: "Status",
      cell: (d) => (
        <StatusBadge tone={d.status === "Online" ? "success" : "danger"}>{d.status}</StatusBadge>
      ),
      sort: (d) => d.status,
    },
    {
      key: "sync",
      header: "Last sync",
      cell: (d) => (
        <span className={cn("text-sm", d.status === "Offline" && "font-medium text-danger")}>
          {fmtRelative(d.lastSyncAt)}
        </span>
      ),
      sort: (d) => d.lastSyncAt,
    },
    {
      key: "enrolled",
      header: "Faces enrolled",
      align: "right",
      cell: (d) => num(d.enrolled),
      sort: (d) => d.enrolled,
      hideOnMobile: true,
    },
    {
      key: "punches",
      header: "Punches today",
      align: "right",
      cell: (d) => num(d.punchesToday),
      sort: (d) => d.punchesToday,
    },
    {
      key: "actions",
      header: "",
      align: "right",
      cell: (d) =>
        d.status === "Offline" ? (
          <Button
            size="sm"
            variant="outline"
            disabled={busy === d.id}
            onClick={() => run(d.id, () => restart.run(d.id), `${d.name} is back online`)}
          >
            {busy === d.id ? <Loader2 className="animate-spin" /> : <RotateCw />} Restart
          </Button>
        ) : (
          <Button
            size="sm"
            variant="ghost"
            disabled={busy === d.id}
            onClick={() => run(d.id, () => sync.run(d.id), `${d.name} synced`)}
          >
            {busy === d.id ? <Loader2 className="animate-spin" /> : <RefreshCw />} Sync
          </Button>
        ),
    },
  ];
  return (
    <Panel
      flush
      title="Face recognition devices"
      description="Clock-ins are pulled every 5 minutes. Face templates stay on the device and in SBP People, encrypted."
      actions={
        offline.length ? (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-danger">
            <AlertTriangle className="h-3.5 w-3.5" /> {offline.length} offline
          </span>
        ) : null
      }
    >
      <DataTable
        rows={devices}
        columns={columns}
        rowKey={(d) => d.id}
        exportName="attendance-devices"
        initialSort={{ key: "name", dir: "asc" }}
        emptyTitle="No devices at the selected company"
      />
    </Panel>
  );
}
