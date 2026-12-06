import { useState } from "react";
import { toast } from "sonner";
import {
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Link2,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Unplug,
} from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import { LoadingBlock } from "@/components/app/page";
import { useApi, useMutation } from "@/lib/use-api";
import { useSession } from "@/lib/session";
import { employeeById } from "@/mocks/data/employees";
import { fmtDateTime, fmtRelative, idr, num } from "@/lib/format";
import {
  buyAdCredits,
  connectJobStreet,
  disconnectJobStreet,
  getJobStreetAccount,
  syncJobStreet,
  updateJobStreetSettings,
  type AdType,
} from "@/lib/api/recruitment";
import { JobStreetMark } from "./shared";

const AD_TYPES: { type: AdType; blurb: string }[] = [
  { type: "Classic", blurb: "Standard listing for 30 days" },
  { type: "StandOut", blurb: "Logo, 3 selling points, highlighted" },
  { type: "Premium", blurb: "Top of search results for 7 days" },
];

export function JobStreetSheet({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const session = useSession();
  const { data: acc, loading } = useApi(() => getJobStreetAccount(), [open]);
  const settings = useMutation(updateJobStreetSettings);
  const sync = useMutation(syncJobStreet);
  const connect = useMutation(connectJobStreet);
  const disconnect = useMutation(disconnectJobStreet);
  const buy = useMutation(buyAdCredits);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const [hirerId, setHirerId] = useState("SEEK-HIRER-384217");
  const [buyType, setBuyType] = useState<AdType>("Classic");
  const [buyQty, setBuyQty] = useState("10");

  const runSync = async () => {
    try {
      const r = await sync.run();
      toast.success(
        r.imported
          ? `${r.imported} new applicant${r.imported === 1 ? "" : "s"} imported from JobStreet`
          : "JobStreet is up to date",
        {
          description: r.imported
            ? "AI screening is running on the new applicants."
            : "No new applications since the last sync.",
        },
      );
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto p-0 sm:max-w-lg">
        <SheetHeader className="border-b px-6 py-5">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#0d3880] text-lg font-black text-white">
              J
            </span>
            <div>
              <SheetTitle>JobStreet by SEEK</SheetTitle>
              <SheetDescription>
                Post jobs and import applicants through SEEK Job Posting and Optimised Apply.
              </SheetDescription>
            </div>
          </div>
        </SheetHeader>
        {loading && !acc ? (
          <LoadingBlock />
        ) : acc && !acc.connected ? (
          <div className="space-y-5 px-6 py-6">
            <div className="rounded-xl border bg-card p-4">
              <p className="text-sm font-semibold">Connect your SEEK Hirer account</p>
              <ol className="mt-3 space-y-2 text-sm text-muted-foreground">
                <li>
                  1. In SEEK Partner Link, choose SBP People as your provider and tick SEEK Job
                  Posting and Optimised Apply.
                </li>
                <li>2. SEEK emails your Hirer ID.</li>
                <li>3. Enter it below to enable posting and applicant import.</li>
              </ol>
            </div>
            <div>
              <Label htmlFor="hirer">SEEK Hirer ID</Label>
              <Input
                id="hirer"
                value={hirerId}
                onChange={(e) => setHirerId(e.target.value)}
                className="mt-1.5"
              />
            </div>
            <Button
              disabled={connect.pending}
              onClick={async () => {
                try {
                  await connect.run(hirerId, session.employee.id);
                  toast.success("JobStreet connected");
                } catch (e) {
                  toast.error((e as Error).message);
                }
              }}
            >
              {connect.pending ? <Loader2 className="animate-spin" /> : <Link2 />} Connect JobStreet
            </Button>
          </div>
        ) : acc ? (
          <div className="space-y-6 px-6 py-6">
            <div className="rounded-xl border bg-card p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-sm font-semibold text-success">
                    <CheckCircle2 className="h-4 w-4" /> Connected
                  </p>
                  <p className="mt-1 truncate text-sm font-medium">{acc.advertiserName}</p>
                  <p className="text-xs text-muted-foreground">Hirer ID {acc.hirerId}</p>
                </div>
                <Button variant="outline" size="sm" onClick={runSync} disabled={sync.pending}>
                  {sync.pending ? <Loader2 className="animate-spin" /> : <RefreshCw />} Sync now
                </Button>
              </div>
              <div className="mt-4 grid grid-cols-3 gap-3 border-t pt-4 text-center">
                <div>
                  <p className="text-lg font-bold tabular">{acc.liveAds}</p>
                  <p className="text-xs text-muted-foreground">Live ads</p>
                </div>
                <div>
                  <p className="text-lg font-bold tabular">{acc.pendingAds}</p>
                  <p className="text-xs text-muted-foreground">In review</p>
                </div>
                <div>
                  <p className="text-lg font-bold tabular">{fmtRelative(acc.lastSyncAt)}</p>
                  <p className="text-xs text-muted-foreground">Last sync</p>
                </div>
              </div>
              <p className="mt-3 text-xs text-muted-foreground">
                Connected by {employeeById(acc.connectedById)?.fullName} on{" "}
                {fmtDateTime(acc.connectedAt)}
              </p>
            </div>

            <section>
              <h3 className="mb-2 text-sm font-semibold">Ad credits</h3>
              <div className="grid gap-2">
                {AD_TYPES.map((a) => (
                  <div
                    key={a.type}
                    className="flex items-center justify-between rounded-lg border bg-card px-3 py-2.5"
                  >
                    <div>
                      <p className="text-sm font-medium">{a.type}</p>
                      <p className="text-xs text-muted-foreground">
                        {a.blurb}. {idr(acc.adCost[a.type])} per ad
                      </p>
                    </div>
                    <p className="text-right">
                      <span className="text-lg font-bold tabular">{num(acc.credits[a.type])}</span>
                      <span className="block text-xs text-muted-foreground">remaining</span>
                    </p>
                  </div>
                ))}
              </div>
              <div className="mt-3 flex flex-wrap items-end gap-2">
                <div>
                  <Label className="text-xs">Ad type</Label>
                  <Select value={buyType} onValueChange={(v) => setBuyType(v as AdType)}>
                    <SelectTrigger className="mt-1 h-9 w-32">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {AD_TYPES.map((a) => (
                        <SelectItem key={a.type} value={a.type}>
                          {a.type}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="text-xs">Quantity</Label>
                  <Input
                    type="number"
                    min={1}
                    value={buyQty}
                    onChange={(e) => setBuyQty(e.target.value)}
                    className="mt-1 h-9 w-20"
                  />
                </div>
                <Button
                  variant="outline"
                  className="h-9"
                  disabled={buy.pending}
                  onClick={async () => {
                    try {
                      await buy.run(buyType, Number(buyQty));
                      toast.success(`${buyQty} ${buyType} credits added`, {
                        description: `Invoiced to ${acc.advertiserName}`,
                      });
                    } catch (e) {
                      toast.error((e as Error).message);
                    }
                  }}
                >
                  {buy.pending ? <Loader2 className="animate-spin" /> : <CreditCard />} Buy credits
                </Button>
              </div>
            </section>

            <section className="space-y-3">
              <h3 className="text-sm font-semibold">Automation</h3>
              <label className="flex items-start justify-between gap-4 rounded-lg border bg-card px-3 py-3">
                <span>
                  <span className="block text-sm font-medium">Import applicants automatically</span>
                  <span className="block text-xs text-muted-foreground">
                    New applications from live ads are pulled in every 15 minutes.
                  </span>
                </span>
                <Switch
                  checked={acc.autoImport}
                  onCheckedChange={async (v) => {
                    await settings.run({ autoImport: v });
                    toast.success(v ? "Automatic import turned on" : "Automatic import turned off");
                  }}
                />
              </label>
              <label className="flex items-start justify-between gap-4 rounded-lg border bg-card px-3 py-3">
                <span>
                  <span className="block text-sm font-medium">Run AI screening on import</span>
                  <span className="block text-xs text-muted-foreground">
                    Scores every applicant against the job and applies each job's screening rules.
                  </span>
                </span>
                <Switch
                  checked={acc.autoScreen}
                  onCheckedChange={async (v) => {
                    await settings.run({ autoScreen: v });
                    toast.success(
                      v ? "AI screening on import turned on" : "AI screening on import turned off",
                    );
                  }}
                />
              </label>
            </section>

            <section>
              <h3 className="mb-2 text-sm font-semibold">Sync log</h3>
              <ul className="divide-y rounded-lg border bg-card">
                {acc.syncLog.map((s) => (
                  <li
                    key={s.id}
                    className="flex items-center justify-between gap-3 px-3 py-2 text-sm"
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{s.jobTitle}</span>
                      <span className="text-xs text-muted-foreground">{fmtRelative(s.at)}</span>
                    </span>
                    <span className="shrink-0 text-right text-xs text-muted-foreground tabular">
                      {s.imported} imported
                      {s.duplicates
                        ? `, ${s.duplicates} duplicate${s.duplicates > 1 ? "s" : ""} skipped`
                        : ""}
                    </span>
                  </li>
                ))}
              </ul>
            </section>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-4">
              <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                <ShieldCheck className="h-3.5 w-3.5" /> Applicant data is stored in SBP People under
                UU PDP consent.
              </span>
              <div className="flex gap-2">
                <Button variant="ghost" size="sm" asChild>
                  <a href="https://id.employer.seek.com" target="_blank" rel="noreferrer">
                    <JobStreetMark /> Employer site <ExternalLink />
                  </a>
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-danger hover:text-danger"
                  onClick={() => setConfirmDisconnect(true)}
                >
                  <Unplug /> Disconnect
                </Button>
              </div>
            </div>
          </div>
        ) : null}
      </SheetContent>
      <AlertDialog open={confirmDisconnect} onOpenChange={setConfirmDisconnect}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Disconnect JobStreet?</AlertDialogTitle>
            <AlertDialogDescription>
              Live ads stay on JobStreet until they expire, but new applicants won't be imported and
              you can't post new ads.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={async () => {
                await disconnect.run();
                toast.success("JobStreet disconnected");
              }}
            >
              Disconnect
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Sheet>
  );
}
