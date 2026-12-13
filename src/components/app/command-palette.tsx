import { useMemo } from "react";
import { useNavigate } from "@tanstack/react-router";
import { CornerDownLeft } from "lucide-react";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { NAV } from "@/lib/nav";
import { useScope, useSession } from "@/lib/session";
import { employees } from "@/mocks/data/employees";
import { positionById } from "@/mocks/data/company";
import { PersonAvatar } from "@/components/app/person";
import { titleNode } from "@/lib/title-case";

export function CommandPalette({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const navigate = useNavigate();
  const session = useSession();
  const scope = useScope();

  const pages = useMemo(
    () =>
      NAV.filter((g) => session.can(g.key)).flatMap((g) =>
        g.children
          ? g.children.map((c) => ({ label: `${g.label}: ${c.label}`, to: c.to, icon: g.icon }))
          : [{ label: g.label, to: g.to!, icon: g.icon }],
      ),
    [session],
  );
  const people = useMemo(
    () => employees.filter((e) => e.active && scope.visibleEmployee(e)),
    [scope],
  );

  const go = (to: string, params?: Record<string, string>) => {
    onOpenChange(false);
    navigate({ to, params });
  };

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <CommandInput placeholder="Search employees, IDs or pages" />
      <CommandList className="max-h-[420px]">
        <CommandEmpty>No matches. Try a name, employee ID or menu.</CommandEmpty>
        <CommandGroup heading="Pages">
          {pages.map((p) => (
            <CommandItem key={p.to} value={`page ${p.label}`} onSelect={() => go(p.to)}>
              <p.icon className="text-muted-foreground" />
              {titleNode(p.label)}
            </CommandItem>
          ))}
        </CommandGroup>
        <CommandGroup heading="Employees">
          {people.map((e) => (
            <CommandItem
              key={e.id}
              value={`${e.fullName} ${e.employeeId} ${positionById(e.positionId)?.name}`}
              onSelect={() => go("/employees/$employeeId", { employeeId: e.id })}
            >
              <PersonAvatar id={e.id} name={e.fullName} hue={e.avatarHue} size={26} />
              <span className="flex-1 truncate">
                {e.fullName}
                <span className="ml-2 text-xs text-muted-foreground">
                  {e.employeeId}, {positionById(e.positionId)?.name}
                </span>
              </span>
              <CornerDownLeft className="!h-3.5 !w-3.5 text-muted-foreground opacity-0 group-data-[selected=true]:opacity-100" />
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}
