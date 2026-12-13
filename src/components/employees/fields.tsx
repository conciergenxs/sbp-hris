import { cloneElement, isValidElement, useId, useMemo, useState, type ReactNode } from "react";
import { Check, ChevronsUpDown } from "lucide-react";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { PersonAvatar } from "@/components/app/person";
import { employeeById, employees, type Employee } from "@/mocks/data/employees";
import { positionById } from "@/mocks/data/company";
import { useScope } from "@/lib/session";
import { cn } from "@/lib/utils";
import { titleNode } from "@/lib/title-case";

/** Label + control + validation message. */
export function Field({
  label,
  htmlFor,
  required,
  error,
  hint,
  children,
  className,
}: {
  label: string;
  htmlFor?: string;
  required?: boolean;
  error?: string | null;
  hint?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const autoId = useId();
  // Tie the label to a single child control so clicking it focuses the input.
  const child = isValidElement<{ id?: string }>(children) && !htmlFor ? children : null;
  const id = htmlFor ?? child?.props.id ?? (child ? autoId : undefined);
  return (
    <div className={cn("grid min-w-0 content-start gap-1.5", className)}>
      <Label htmlFor={id} className="text-xs font-medium text-foreground">
        {titleNode(label)}
        {required ? <span className="ml-0.5 text-danger">*</span> : null}
      </Label>
      {child && !child.props.id ? cloneElement(child, { id }) : children}
      {error ? (
        <p className="text-xs text-danger">{error}</p>
      ) : hint ? (
        <p className="text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

export function SelectField({
  value,
  onChange,
  options,
  placeholder = "Select",
  id,
  invalid,
  disabled,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  placeholder?: string;
  id?: string;
  invalid?: boolean;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <Select value={value || undefined} onValueChange={onChange} disabled={disabled}>
      <SelectTrigger id={id} className={cn("h-9 w-full", invalid && "border-danger", className)}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent className="max-h-72">
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {titleNode(o.label)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** Searchable employee combobox, limited to what the session can see. */
export function EmployeePicker({
  value,
  onChange,
  placeholder = "Select employee",
  filter,
  invalid,
  disabled,
  includeInactive,
  id,
}: {
  value: string | null;
  onChange: (id: string | null) => void;
  placeholder?: string;
  filter?: (e: Employee) => boolean;
  invalid?: boolean;
  disabled?: boolean;
  includeInactive?: boolean;
  id?: string;
}) {
  const [open, setOpen] = useState(false);
  const scope = useScope();
  const list = useMemo(
    () =>
      employees
        .filter(
          (e) =>
            (includeInactive || e.active) && scope.visibleEmployee(e) && (!filter || filter(e)),
        )
        .sort((a, b) => a.fullName.localeCompare(b.fullName)),
    [scope, filter, includeInactive],
  );
  const selected = employeeById(value);
  return (
    <Popover open={open} onOpenChange={setOpen} modal>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          role="combobox"
          disabled={disabled}
          className={cn(
            "h-9 w-full justify-between px-3 font-normal",
            invalid && "border-danger",
            !selected && "text-muted-foreground",
          )}
        >
          {selected ? (
            <span className="flex min-w-0 items-center gap-2">
              <PersonAvatar
                id={selected.id}
                name={selected.fullName}
                hue={selected.avatarHue}
                size={20}
              />
              <span className="truncate text-foreground">{selected.fullName}</span>
              <span className="truncate text-xs text-muted-foreground">{selected.employeeId}</span>
            </span>
          ) : (
            placeholder
          )}
          <ChevronsUpDown className="opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className="w-[var(--radix-popover-trigger-width)] min-w-[18rem] p-0"
        align="start"
      >
        <Command>
          <CommandInput placeholder="Search name or employee ID" />
          <CommandList className="max-h-64">
            <CommandEmpty>No employees found.</CommandEmpty>
            <CommandGroup>
              {list.slice(0, 400).map((e) => (
                <CommandItem
                  key={e.id}
                  value={`${e.fullName} ${e.employeeId} ${e.id}`}
                  onSelect={() => {
                    onChange(e.id === value ? null : e.id);
                    setOpen(false);
                  }}
                >
                  <PersonAvatar id={e.id} name={e.fullName} hue={e.avatarHue} size={22} />
                  <span className="min-w-0 flex-1 truncate">
                    {e.fullName}
                    <span className="ml-1.5 text-xs text-muted-foreground">
                      {e.employeeId}, {positionById(e.positionId)?.name}
                    </span>
                  </span>
                  {e.id === value ? <Check className="text-primary" /> : null}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

/** Rupiah amount input with thousands separators. */
export function MoneyInput({
  value,
  onChange,
  id,
  invalid,
  disabled,
}: {
  value: number | "";
  onChange: (n: number | "") => void;
  id?: string;
  invalid?: boolean;
  disabled?: boolean;
}) {
  const text = value === "" ? "" : new Intl.NumberFormat("id-ID").format(value);
  return (
    <div
      className={cn(
        "flex h-9 items-center rounded-md border border-input bg-background shadow-sm focus-within:ring-1 focus-within:ring-ring",
        invalid && "border-danger",
        disabled && "opacity-50",
      )}
    >
      <span className="pl-3 pr-1 text-sm text-muted-foreground">Rp</span>
      <input
        id={id}
        inputMode="numeric"
        disabled={disabled}
        className="h-full min-w-0 flex-1 bg-transparent pr-3 text-sm tabular outline-none"
        value={text}
        onChange={(ev) => {
          const digits = ev.target.value.replace(/\D/g, "");
          onChange(digits ? Number(digits) : "");
        }}
      />
    </div>
  );
}

export function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : "Something went wrong. Try again.";
}
