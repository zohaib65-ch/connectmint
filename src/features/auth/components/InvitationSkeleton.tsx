import { Skeleton } from "@/components/ui/skeleton";

/** AUTH-04 loading: logo circle, two text lines and a button. */
export function InvitationSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading your invitation"
      className="w-full space-y-4 rounded-card border bg-card p-4 md:p-6 lg:max-w-[440px] shadow-card"
    >
      <Skeleton className="size-12 rounded-full" />
      <Skeleton className="h-5 w-3/4" />
      <Skeleton className="h-4 w-1/2" />
      <Skeleton className="h-10 w-full" />
    </div>
  );
}
