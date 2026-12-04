import { LinkSkeleton } from "@/features/maintenance/components/Skeletons";

export default function Loading() {
  return (
    <main className="min-h-svh bg-background px-4">
      <LinkSkeleton />
    </main>
  );
}
