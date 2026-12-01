"use client";

import { LinkIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";

export function CopyLinkButton() {
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href.split("#")[0]!);
      toast.add({ title: "Link copied", type: "success" });
    } catch {
      toast.add({ title: "Link not copied", description: "Copy the address from your browser's address bar.", type: "error" });
    }
  };
  return (
    <Button variant="outline" className="h-11" onClick={copy}>
      <LinkIcon aria-hidden />
      Copy link
    </Button>
  );
}
