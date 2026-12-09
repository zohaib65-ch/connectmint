import type { Metadata } from "next";
import { MessagesSquareIcon } from "lucide-react";
import { EmptyState } from "@/components/shared/states/EmptyState";

export const metadata: Metadata = { title: "Messages" };

/** MSG-01 right pane with no conversation selected (desktop). On mobile the layout shows the inbox instead. */
export default function MessagesPage() {
  return (
    <div className="flex h-full items-center justify-center p-6">
      <EmptyState icon={MessagesSquareIcon} title="No conversation open" description="Choose a conversation or start a new one." className="max-w-md" />
    </div>
  );
}
