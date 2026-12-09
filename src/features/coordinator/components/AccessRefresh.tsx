"use client";

import { useRouter } from "next/navigation";
import { toast } from "@/components/ui/toast";
import { useRealtime } from "@/lib/realtime/RealtimeProvider";

/** Refreshes the page when the server says this person's access changed (delegation revoked or narrowed). */
export function AccessRefresh({ userId }: { userId: string }) {
  const router = useRouter();
  useRealtime(`user:${userId}`, (event) => {
    if (!event.type.startsWith("access") && event.type !== "user.access") return;
    toast.add({ title: "Your coordinator access changed", description: "We've updated what you can see.", type: "info" });
    router.refresh();
  });
  return null;
}
