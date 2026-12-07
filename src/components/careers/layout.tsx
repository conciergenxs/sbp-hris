import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { AlertCircle, ArrowLeft, Loader2, MapPin } from "lucide-react";
import { useAuth } from "@/lib/session";
import { cn } from "@/lib/utils";

export interface CareersContext {
  candidateId: string;
  recruitmentId: string | null;
}

/** Slim bar shown to signed-in SBP People users previewing a candidate page. */
function StaffBar({ ctx }: { ctx: CareersContext | null }) {
  const { session } = useAuth();
  if (!session) return null;
  const cls =
    "inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-white/90 hover:bg-white/10 hover:text-white";
  return (
    <div className="bg-plum-900 text-white">
      <div className="mx-auto flex h-9 max-w-3xl items-center justify-between gap-3 px-4">
        {ctx?.recruitmentId ? (
          <Link
            to="/recruitment/jobs/$jobId"
            params={{ jobId: ctx.recruitmentId }}
            search={{ candidate: ctx.candidateId }}
            className={cls}
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to SBP People
          </Link>
        ) : (
          <Link to="/recruitment" className={cls}>
            <ArrowLeft className="h-3.5 w-3.5" /> Back to SBP People
          </Link>
        )}
        <span className="truncate text-[11px] text-white/60">Viewing as the candidate</span>
      </div>
    </div>
  );
}

export function CareersShell({
  ctx,
  children,
}: {
  ctx: CareersContext | null;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <StaffBar ctx={ctx} />
      <header className="border-b bg-card">
        <div className="mx-auto flex h-14 max-w-3xl items-center gap-3 px-4">
          <img src="/brand/sbp-logo.png" alt="SBP Group" className="h-7 w-auto" />
          <span className="h-5 w-px bg-border" aria-hidden />
          <span className="text-sm font-semibold text-plum">Careers</span>
          <span className="ml-auto hidden text-xs text-muted-foreground sm:block">
            karir.sbpgroup.id
          </span>
        </div>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6 sm:py-8">{children}</main>
      <footer className="border-t bg-card">
        <div className="mx-auto flex max-w-3xl flex-col gap-1 px-4 py-5 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <span>© SBP Group. Ciptakan Cantikmu.</span>
          <span>Questions? Email careers@sbpgroup.id</span>
        </div>
      </footer>
    </div>
  );
}

/** The role banner at the top of every candidate page. */
export function RoleHero({
  eyebrow,
  role,
  company,
  site,
  children,
}: {
  eyebrow: string;
  role: string;
  company: string;
  site?: string;
  children?: ReactNode;
}) {
  return (
    <section className="relative mb-6 overflow-hidden rounded-2xl bg-plum p-5 text-white sm:p-7">
      <div
        className="pointer-events-none absolute -right-12 -top-16 h-48 w-48 rounded-full bg-primary/50"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute -bottom-16 right-20 h-32 w-32 rounded-full bg-amber/25"
        aria-hidden
      />
      <p className="relative text-sm text-white/80">{eyebrow}</p>
      <h1 className="relative mt-1 text-2xl font-bold leading-tight tracking-[-0.02em] sm:text-3xl">
        {role}
      </h1>
      <p className="relative mt-1.5 text-sm text-white/85">{company}</p>
      {site ? (
        <p className="relative mt-0.5 flex items-center gap-1 text-sm text-white/75">
          <MapPin className="h-3.5 w-3.5" /> {site}
        </p>
      ) : null}
      {children ? <div className="relative mt-4">{children}</div> : null}
    </section>
  );
}

export function CareersCard({
  title,
  description,
  children,
  className,
}: {
  title?: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        "rounded-2xl border bg-card p-5 shadow-[0_1px_2px_rgba(58,18,54,0.04)] sm:p-6",
        className,
      )}
    >
      {title ? <h2 className="text-base font-semibold">{title}</h2> : null}
      {description ? <p className="mt-1 text-sm text-muted-foreground">{description}</p> : null}
      <div className={title || description ? "mt-4" : ""}>{children}</div>
    </section>
  );
}

export function CareersLoading() {
  return (
    <div className="flex items-center justify-center gap-2 py-24 text-sm text-muted-foreground">
      <Loader2 className="h-4 w-4 animate-spin" /> Loading
    </div>
  );
}

export function CareersError({ message }: { message: string }) {
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-magenta-soft text-primary">
        <AlertCircle className="h-6 w-6" />
      </div>
      <h1 className="mt-4 text-xl font-bold">This link isn't available</h1>
      <p className="mt-2 text-sm text-muted-foreground">{message}</p>
    </div>
  );
}

export function Done({
  icon,
  title,
  children,
}: {
  icon: ReactNode;
  title: string;
  children: ReactNode;
}) {
  return (
    <CareersCard className="text-center">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-success-soft text-success [&>svg]:h-7 [&>svg]:w-7">
        {icon}
      </div>
      <h2 className="mt-4 text-xl font-bold">{title}</h2>
      <div className="mx-auto mt-2 max-w-md space-y-3 text-sm text-muted-foreground">
        {children}
      </div>
    </CareersCard>
  );
}

export function FieldLabel({
  htmlFor,
  children,
  required,
  help,
}: {
  htmlFor?: string;
  children: ReactNode;
  required?: boolean;
  help?: ReactNode;
}) {
  return (
    <div className="mb-1.5">
      <label htmlFor={htmlFor} className="text-sm font-medium text-foreground">
        {children}
        {required ? <span className="ml-0.5 text-primary">*</span> : null}
      </label>
      {help ? <p className="mt-0.5 text-xs text-muted-foreground">{help}</p> : null}
    </div>
  );
}
