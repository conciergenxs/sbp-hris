import { cn } from "@/lib/app/cn";

/** Shimmering placeholder block. Show skeletons, not spinners, while loading. */
export function Skeleton({ className }: { className?: string }) {
  return <span aria-hidden className={cn("app-skeleton block rounded-[10px]", className)} />;
}

/** A card-shaped skeleton (hero / bento). */
export function SkeletonCard({ className }: { className?: string }) {
  return (
    <div className={cn("rounded-app-card bg-app-surface p-5 shadow-app-card", className)}>
      <Skeleton className="h-4 w-24" />
      <Skeleton className="mt-4 h-8 w-32" />
      <Skeleton className="mt-3 h-3.5 w-40" />
    </div>
  );
}

/** Skeleton of a ListGroup with `rows` rows. */
export function SkeletonList({ rows = 3, className }: { rows?: number; className?: string }) {
  return (
    <div
      aria-busy
      className={cn("overflow-hidden rounded-app-card bg-app-surface shadow-app-card", className)}
    >
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex h-16 items-center gap-3.5 px-4">
          <Skeleton className="h-10 w-10 rounded-[12px]" />
          <div className="flex-1">
            <Skeleton className="h-3.5 w-2/5" />
            <Skeleton className="mt-2 h-3 w-3/5" />
          </div>
        </div>
      ))}
    </div>
  );
}
