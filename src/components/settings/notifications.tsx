import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { Lock, Pencil } from "lucide-react";
import { useApi, useMutation } from "@/lib/use-api";
import {
  RECIPIENTS,
  listNotificationRules,
  updateNotificationRule,
  type NotificationRule,
  type Recipient,
} from "@/lib/api/settings-workflow";
import { LoadingBlock, Panel } from "@/components/app/page";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { SettingsHeader } from "@/components/settings/nav";
import { errorMessage } from "@/components/settings/shared";

type Channel = "email" | "app" | "whatsapp";

export function NotificationsPage() {
  const { data, loading } = useApi(listNotificationRules, []);
  const update = useMutation(updateNotificationRule);
  const [over, setOver] = useState<Record<string, Partial<NotificationRule>>>({});
  useEffect(() => setOver({}), [data]);

  const patch = async (
    r: NotificationRule,
    p: Partial<Pick<NotificationRule, Channel | "recipients">>,
    msg: string,
  ) => {
    setOver((o) => ({ ...o, [r.id]: { ...o[r.id], ...p } }));
    try {
      await update.run(r.id, p);
      toast.success(msg);
    } catch (e) {
      setOver((o) => ({ ...o, [r.id]: {} }));
      toast.error(errorMessage(e));
    }
  };

  const rules = (data?.rules ?? []).map((r) => ({ ...r, ...over[r.id] }));
  const groups = [...new Set(rules.map((r) => r.group))];

  return (
    <div>
      <SettingsHeader
        title="Notifications"
        description="Which events notify whom, and through which channel."
      />
      {!data && loading ? (
        <LoadingBlock />
      ) : data ? (
        <div className="grid gap-4">
          {!data.whatsappConnected ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-warning-soft px-4 py-3 text-sm">
              <span>WhatsApp is not connected, so WhatsApp delivery is off.</span>
              <Link
                to="/settings/integrations"
                className="font-medium text-primary hover:underline"
              >
                Connect WhatsApp
              </Link>
            </div>
          ) : null}
          {groups.map((g) => (
            <Panel key={g} title={g} flush>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] table-fixed text-sm">
                  <colgroup>
                    <col />
                    <col className="w-[13rem]" />
                    <col className="w-20" />
                    <col className="w-20" />
                    <col className="w-24" />
                  </colgroup>
                  <thead>
                    <tr className="border-b bg-muted/30 text-xs text-muted-foreground">
                      <th className="px-5 py-2.5 text-left font-medium">Event</th>
                      <th className="px-3 py-2.5 text-left font-medium">Who is notified</th>
                      <th className="px-2 py-2.5 text-center font-medium">Email</th>
                      <th className="px-2 py-2.5 text-center font-medium">App</th>
                      <th className="px-2 py-2.5 text-center font-medium">WhatsApp</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rules
                      .filter((r) => r.group === g)
                      .map((r) => (
                        <tr key={r.id} className="h-11 border-b last:border-b-0 hover:bg-muted/20">
                          <td className="px-5">
                            <div
                              className="flex min-w-0 items-center gap-1.5"
                              title={r.description}
                            >
                              <span className="shrink-0 font-medium">{r.event}</span>
                              {r.mandatory ? (
                                <Lock
                                  className="h-3 w-3 shrink-0 text-muted-foreground"
                                  aria-label="Required"
                                />
                              ) : null}
                              <span className="ml-1.5 hidden truncate text-muted-foreground lg:inline">
                                {r.description}
                              </span>
                            </div>
                          </td>
                          <td className="px-3">
                            <RecipientPicker
                              rule={r}
                              onChange={(rec) =>
                                patch(r, { recipients: rec }, "Recipients updated")
                              }
                            />
                          </td>
                          {(["email", "app", "whatsapp"] as Channel[]).map((c) => (
                            <td key={c} className="px-2 text-center">
                              <Switch
                                checked={r[c] && (c !== "whatsapp" || data.whatsappConnected)}
                                disabled={c === "whatsapp" && !data.whatsappConnected}
                                aria-label={`${r.event} by ${c}`}
                                onCheckedChange={(v) =>
                                  patch(
                                    r,
                                    { [c]: v },
                                    `${r.event}: ${c === "app" ? "in-app" : c === "email" ? "email" : "WhatsApp"} ${v ? "on" : "off"}`,
                                  )
                                }
                              />
                            </td>
                          ))}
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </Panel>
          ))}
          <p className="text-xs text-muted-foreground">
            <Lock className="mr-1 inline h-3 w-3" /> Security events always go out by email or in
            the app. At least one of the two stays on.
          </p>
        </div>
      ) : null}
    </div>
  );
}

function RecipientPicker({
  rule,
  onChange,
}: {
  rule: NotificationRule;
  onChange: (r: Recipient[]) => void;
}) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="group flex max-w-full cursor-pointer items-center gap-1.5 rounded-md text-left hover:text-primary"
        >
          <span className="truncate">
            {rule.recipients.length ? rule.recipients.join(", ") : "Nobody"}
          </span>
          <Pencil className="h-3 w-3 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-56 p-2">
        <p className="px-2 pb-1.5 text-xs font-medium text-muted-foreground">Notify</p>
        {RECIPIENTS.map((r) => {
          const on = rule.recipients.includes(r);
          return (
            <label
              key={r}
              className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted"
            >
              <Checkbox
                checked={on}
                onCheckedChange={(v) =>
                  onChange(v ? [...rule.recipients, r] : rule.recipients.filter((x) => x !== r))
                }
              />
              {r}
            </label>
          );
        })}
        <p className="mt-1 border-t px-2 pt-2 text-xs text-muted-foreground">
          Changes save automatically
        </p>
      </PopoverContent>
    </Popover>
  );
}
