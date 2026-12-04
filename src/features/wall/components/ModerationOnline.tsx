"use client";

import type { ReactNode } from "react";
import { WifiOffIcon } from "lucide-react";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { useOnline } from "@/hooks/use-online";

/** WAL-03 is online only. */
export function ModerationOnline({ children }: { children: ReactNode }) {
  const online = useOnline();
  if (!online) return <EmptyState icon={WifiOffIcon} title="Moderation needs a connection" description="Connect to review reports." />;
  return <>{children}</>;
}
