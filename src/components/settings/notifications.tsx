import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { Bell, Lock, Mail, MessageCircle, Pencil } from "lucide-react";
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
        description="Which events notify whom, and through which channel. Employees without a company email are reached in the app and on WhatsApp."
      />
      {!data && loading ? (
        <LoadingBlock />
      ) : data ? (
        <div className="grid gap-4">
          {!data.whatsappConnected ? (
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-warning/20 bg-warning-soft px-4 py-3 text-sm text-warning">
              <MessageCircle className="h-4 w-4" /> WhatsApp is not connected, so WhatsApp delivery
              is off.
              <Link
                to="/settings/integrations"
                className="font-medium underline underline-offset-2"
              >
                Connect WhatsApp
              </Link>
            </div>
          ) : null}
          {groups.map((g) => (
            <Panel key={g} title={g} flush>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-sm">
                  <thead>
                    <tr className="border-b bg-muted/30 text-xs text-muted-foreground">
                      <th className="px-5 py-2.5 text-left font-medium">Event</th>
                      <th className="px-3 py-2.5 text-left font-medium">Who is notified</th>
                      <th className="w-20 px-2 py-2.5 text-center font-medium">
                        <span className="inline-flex items-center gap-1">
                          <Mail className="h-3.5 w-3.5" /> Email
                        </span>
                      </th>
                      <th className="w-20 px-2 py-2.5 text-center font-medium">
                        <span className="inline-flex items-center gap-1">
                          <Bell className="h-3.5 w-3.5" /> App
                        </span>
                      </th>
                      <th className="w-24 px-2 py-2.5 text-center font-medium">
                        <span className="inline-flex items-center gap-1">
                          <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
                        </span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {rules
                      .filter((r) => r.group === g)
                      .map((r) => (
                        <tr key={r.id} className="border-b last:border-b-0 hover:bg-muted/20">
                          <td className="px-5 py-3">
                            <div className="flex items-center gap-1.5 font-medium">
                              {r.event}
                              {r.mandatory ? (
                                <Lock
                                  className="h-3 w-3 text-muted-foreground"
                                  aria-label="Required"
                                />
                              ) : null}
                            </div>
                            <div className="text-xs text-muted-foreground">{r.description}</div>
                          </td>
                          <td className="px-3 py-3">
                            <RecipientPicker
                              rule={r}
                              onChange={(rec) =>
                                patch(r, { recipients: rec }, "Recipients updated")
                              }
                            />
                          </td>
                          {(["email", "app", "whatsapp"] as Channel[]).map((c) => (
                            <td key={c} className="px-2 py-3 text-center">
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
            the app; at least one of the two stays on.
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
          className="group flex cursor-pointer flex-wrap items-center gap-1 text-left"
        >
          {rule.recipients.map((r) => (
            <span
              key={r}
              className="rounded-full bg-secondary px-2 py-0.5 text-xs font-medium text-plum"
            >
              {r}
            </span>
          ))}
          <Pencil className="ml-0.5 h-3 w-3 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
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
