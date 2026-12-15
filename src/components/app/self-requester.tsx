/**
 * Requests made in the dashboard are always for the person signed in;
 * requests for someone else start in their employee app. This is the
 * fixed "Employee" row such a form shows instead of a picker.
 */
import { PersonAvatar } from "@/components/app/person";
import { useSession } from "@/lib/session";

export function SelfRequester() {
  const { employee } = useSession();
  return (
    <div className="flex h-10 items-center gap-2.5 rounded-md border bg-muted/40 px-3 text-sm">
      <PersonAvatar id={employee.id} name={employee.fullName} hue={employee.avatarHue} size={24} />
      <span className="min-w-0 truncate font-medium">{employee.fullName}</span>
      <span className="ml-auto shrink-0 text-[13px] text-muted-foreground">You</span>
    </div>
  );
}
