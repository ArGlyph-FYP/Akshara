import { Skeleton } from "@/components/ui/skeleton";

/** Shown at once while a survey page loads from the server. */
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading survey">
      <Skeleton className="mb-3 h-4 w-40" />
      <Skeleton className="mb-2 h-8 w-80" />
      <Skeleton className="mb-6 h-4 w-96 max-w-full" />
      <div className="mb-4 grid gap-4 sm:grid-cols-3">
        <Skeleton className="h-24 rounded-xl" />
        <Skeleton className="h-24 rounded-xl" />
        <Skeleton className="h-24 rounded-xl" />
      </div>
      <Skeleton className="h-72 rounded-xl" />
    </div>
  );
}
