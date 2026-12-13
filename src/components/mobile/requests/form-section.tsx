import type { ReactNode } from "react";

/** A labelled block of a form; the id is where a failed submit scrolls to. */
export function FormSection({
  id,
  label,
  hint,
  aside,
  error,
  children,
}: {
  id?: string;
  label: string;
  /** A quiet line under the label. */
  hint?: string;
  /** A figure on the right of the label, e.g. a total. */
  aside?: string;
  error?: string | null;
  children: ReactNode;
}) {
  return (
    <section id={id} className="flex scroll-mt-24 flex-col gap-2.5">
      <div className="px-1">
        <div className="flex items-baseline justify-between gap-3">
          <p className="min-w-0 text-[15px] font-semibold text-app-ink">{label}</p>
          {aside && (
            <span className="shrink-0 rounded-full whitespace-nowrap bg-app-magenta-tint px-2.5 py-0.5 text-[14px] font-bold text-app-magenta tabular-nums">
              {aside}
            </span>
          )}
        </div>
        {hint && <p className="mt-0.5 text-app-footnote text-app-ink-2">{hint}</p>}
      </div>
      {children}
      {error && (
        <p role="alert" className="px-1 text-app-footnote font-medium text-app-danger">
          {error}
        </p>
      )}
    </section>
  );
}
