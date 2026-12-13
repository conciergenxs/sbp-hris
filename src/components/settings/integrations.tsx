import { companyColumn } from "@/components/app/company";
import { useState } from "react";
import {
  Banknote,
  BriefcaseBusiness,
  AtSign,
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
  Share2,
  ShoppingBag,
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
import { titleCase, titleNode } from "@/lib/title-case";

const ICONS: Record<string, LucideIcon> = {
  "int-jobstreet": BriefcaseBusiness,
  "int-linkedin": Share2,
  "int-threads": AtSign,
  "int-ecommurz": ShoppingBag,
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
        description="Systems SBP People exchanges data with. Credentials are stored encrypted."
      />
      {loading && !data ? (
        <LoadingBlock />
      ) : data ? (
        <>
          <div className="mb-6 grid gap-5 md:grid-cols-2 2xl:grid-cols-3">
            {data.integrations.map((i) => {
              const Icon = ICONS[i.id] ?? Plug;
              return (
                <Panel key={i.id} bodyClassName="flex h-full flex-col p-5">
                  <div className="flex items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-secondary text-plum">
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="truncate text-[16px] font-semibold">{titleCase(i.name)}</h3>
                        {i.status === "Needs attention" ? (
                          <StatusBadge tone="warning">Needs attention</StatusBadge>
                        ) : (
                          <StatusBadge tone={i.status === "Connected" ? "success" : "neutral"}>
                            {i.status}
                          </StatusBadge>
                        )}
                      </div>
                      <p className="text-[14px] text-muted-foreground">{i.category}</p>
                    </div>
                  </div>
                  <p className="mt-3 text-sm text-muted-foreground">{i.description}</p>
                  {i.status !== "Not connected" ? (
                    <dl className="mt-4 grid gap-2 border-t pt-4 text-[14px]">
                      <div className="flex justify-between gap-3">
                        <dt className="text-muted-foreground">Account</dt>
                        <dd className="truncate text-right">{i.account}</dd>
                      </div>
                      {i.details.map((d) => (
                        <div key={d.label} className="flex justify-between gap-3">
                          <dt className="text-muted-foreground">{titleNode(d.label)}</dt>
                          <dd className="text-right">{d.value}</dd>
                        </div>
                      ))}
                      <div className="flex justify-between gap-3">
                        <dt className="text-muted-foreground">Last Sync</dt>
                        <dd className="text-right">
                          {i.lastSyncAt ? fmtRelative(i.lastSyncAt) : "-"}
                        </dd>
                      </div>
                    </dl>
                  ) : (
                    <ul className="mt-4 space-y-1.5 border-t pt-4 text-[14px] text-muted-foreground">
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
                      <span className="ml-auto text-xs text-muted-foreground">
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
        <div className="grid gap-5">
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
      cell: (d) => <span className="whitespace-nowrap font-medium">{d.name}</span>,
      sort: (d) => d.name,
      csv: (d) => d.name,
      maxWidth: 180,
    },
    companyColumn((d) => branchById(d.branchId)?.entityId),
    {
      key: "model",
      header: "Model",
      cell: (d) => <span className="whitespace-nowrap text-muted-foreground">{d.model}</span>,
      csv: (d) => `${d.model} (${d.serial})`,
      headClassName: "hidden 2xl:table-cell",
      className: "hidden 2xl:table-cell",
    },
    {
      key: "ip",
      header: "IP address",
      cell: (d) => <span className="font-mono text-[14px]">{d.ip}</span>,
      csv: (d) => d.ip,
      headClassName: "hidden 2xl:table-cell",
      className: "hidden 2xl:table-cell",
    },
    {
      key: "status",
      header: "Status",
      cell: (d) =>
        d.status === "Online" ? (
          <span className="flex items-center gap-2 whitespace-nowrap">
            <StatusBadge tone="success">Online</StatusBadge>
            <span className="text-muted-foreground">{fmtRelative(d.lastSyncAt)}</span>
          </span>
        ) : (
          <span className="flex items-center gap-2 whitespace-nowrap">
            <StatusBadge tone="danger">Offline</StatusBadge>
            <span className="text-muted-foreground">{fmtRelative(d.lastSyncAt)}</span>
          </span>
        ),
      sort: (d) => d.status,
      csv: (d) => `${d.status}, last sync ${fmtRelative(d.lastSyncAt)}`,
    },
    {
      key: "enrolled",
      header: "Faces",
      align: "right",
      cell: (d) => num(d.enrolled),
      sort: (d) => d.enrolled,
      hideOnMobile: true,
    },
    {
      key: "punches",
      header: "Punches",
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
            variant="outline"
            disabled={busy === d.id}
            onClick={() => run(d.id, () => sync.run(d.id), `${d.name} synced`)}
          >
            {busy === d.id ? <Loader2 className="animate-spin" /> : null} Sync
          </Button>
        ),
    },
  ];
  return (
    <Panel
      flush
      title="Face recognition devices"
      description="Clock-ins are pulled every 5 minutes."
      actions={
        offline.length ? (
          <StatusBadge tone="danger">{`${offline.length} offline`}</StatusBadge>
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
