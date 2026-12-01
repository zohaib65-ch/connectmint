import { CommunitiesSkeleton } from "@/features/auth/components/CommunitiesSkeleton";

export default function Loading() {
  return (
    <main id="main" className="w-full max-w-[672px] px-4 py-8 md:px-8 lg:py-10">
      <CommunitiesSkeleton />
    </main>
  );
}
