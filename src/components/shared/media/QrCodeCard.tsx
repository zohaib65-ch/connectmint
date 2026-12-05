"use client";

// Shows a backend-generated QR image with copy and download. No QR generation in the browser.

import Image from "next/image";
import { CopyIcon, DownloadIcon } from "lucide-react";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";

export type QrCodeCardProps = { imageUrl: string; value: string; title: string; description?: string };

export function QrCodeCard({ imageUrl, value, title, description }: QrCodeCardProps) {
  const isLink = /^https?:\/\//.test(value);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      toast.add({ title: isLink ? "Link copied" : "Code copied", type: "success" });
    } catch {
      toast.add({ title: "Couldn't copy", description: "Select the text and copy it yourself.", type: "error" });
    }
  };
  return (
    <section aria-labelledby="qr-title" className="flex flex-col items-center gap-3 rounded-card border bg-card p-4 text-center shadow-card">
      <div>
        <h2 id="qr-title" className="text-base">
          {title}
        </h2>
        {description ? <p className="mt-1 text-sm text-muted-foreground">{description}</p> : null}
      </div>
      <Image
        src={imageUrl}
        alt={`QR code for ${title}`}
        width={224}
        height={224}
        unoptimized
        // eslint-disable-next-line no-restricted-syntax -- QR codes need a pure white quiet zone to scan
        className="rounded-control border bg-white p-2"
      />
      <p className="max-w-full font-mono text-sm break-all select-all">{value}</p>
      <div className="flex flex-wrap justify-center gap-2">
        <Button variant="outline" className="min-h-11" onClick={copy}>
          <CopyIcon aria-hidden />
          {isLink ? "Copy link" : "Copy code"}
        </Button>
        <ButtonLink variant="outline" className="min-h-11" href={imageUrl} download prefetch={false}>
          <DownloadIcon aria-hidden />
          Download QR code
        </ButtonLink>
      </div>
    </section>
  );
}
