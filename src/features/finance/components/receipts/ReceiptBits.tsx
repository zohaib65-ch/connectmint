"use client";

// ReceiptThumb, ReceiptPreview (image in MediaViewer, PDF page image plus "Open PDF") and DuplicateReceiptAlert.

import Image from "next/image";
import Link from "next/link";
import { CopyIcon, ExternalLinkIcon, FileTextIcon } from "lucide-react";
import { useState, type ReactNode } from "react";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { MediaViewer } from "@/components/shared/feeds/MediaViewer";
import { MoneyText } from "@/components/shared/display/MoneyText";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import type { PossibleDuplicate, Receipt, ReceiptSummary } from "@/lib/api/domains/finance/types";
import { receiptStatusBadge } from "../../labels";

const isPdf = (r: Pick<ReceiptSummary, "contentType">) => r.contentType === "application/pdf";

export function ReceiptThumb({ receipt }: { receipt: ReceiptSummary }) {
  return (
    <Avatar className="size-10 rounded-control after:rounded-control">
      {receipt.thumbnailUrl && !isPdf(receipt) ? <AvatarImage src={receipt.thumbnailUrl} alt="" className="rounded-control object-cover" /> : null}
      <AvatarFallback className="rounded-control">
        <FileTextIcon aria-hidden className="size-4" />
      </AvatarFallback>
    </Avatar>
  );
}

/** Status plus the possible-duplicate flag. */
export function ReceiptBadges({ receipt }: { receipt: ReceiptSummary }) {
  return (
    <span className="flex flex-wrap gap-1.5">
      <StatusBadge {...receiptStatusBadge[receipt.status]} size="sm" />
      {receipt.duplicate ? <StatusBadge status="revision" label="Possible duplicate" size="sm" /> : null}
    </span>
  );
}

export function ReceiptPreview({ receipt }: { receipt: Pick<Receipt, "id" | "fileName" | "contentType" | "vendor" | "url" | "previewImageUrl"> }) {
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  if (isPdf(receipt)) {
    return (
      <div className="flex flex-col gap-2">
        {receipt.previewImageUrl ? (
          <Image
            src={receipt.previewImageUrl}
            alt={`First page of ${receipt.fileName}`}
            width={480}
            height={640}
            unoptimized
            className="h-auto max-h-80 w-full rounded-control border bg-muted object-contain"
          />
        ) : (
          <div className="flex h-40 items-center justify-center rounded-control border bg-muted">
            <FileTextIcon aria-hidden className="size-8 text-muted-foreground" />
          </div>
        )}
        <ButtonLink href={receipt.url} target="_blank" rel="noreferrer" variant="outline" className="h-11">
          <ExternalLinkIcon aria-hidden />
          Open PDF
        </ButtonLink>
      </div>
    );
  }
  return (
    <>
      <Button
        type="button"
        variant="ghost"
        className="h-auto w-full p-0"
        aria-label={`View ${receipt.fileName} full size`}
        onClick={() => setOpen(true)}
      >
        <Image
          src={receipt.url}
          alt={`Receipt from ${receipt.vendor}`}
          width={480}
          height={640}
          unoptimized
          className="h-auto max-h-80 w-full rounded-control border bg-muted object-contain"
        />
      </Button>
      <MediaViewer
        items={[{ id: receipt.id, kind: "image", src: receipt.url, alt: `Receipt from ${receipt.vendor}`, downloadUrl: receipt.url }]}
        open={open}
        onOpenChange={setOpen}
        index={index}
        onIndexChange={setIndex}
        downloadable
      />
    </>
  );
}

/** Explains a possible duplicate and links to the earlier receipt (business rule 11: a warning, not a block). */
export function DuplicateReceiptAlert({
  earlierHref,
  matchedOn,
  reason,
  matches,
  actions,
}: {
  earlierHref?: string;
  matchedOn?: "file" | "details";
  reason?: string;
  matches?: PossibleDuplicate[];
  actions?: ReactNode;
}) {
  return (
    <Alert className="bg-attention-soft">
      <CopyIcon aria-hidden />
      <AlertTitle>Possible duplicate</AlertTitle>
      <AlertDescription className="flex flex-col gap-2 text-foreground">
        <p>
          {matchedOn === "details"
            ? "Another receipt has the same vendor, amount and date."
            : "This file is identical to a receipt that was already uploaded."}{" "}
          {earlierHref ? (
            <Link href={earlierHref} scroll={false} className="underline underline-offset-2">
              Open the earlier receipt
            </Link>
          ) : null}
        </p>
        {matches?.length ? (
          <ul className="flex flex-col gap-1 text-sm">
            {matches.map((m) => (
              <li key={m.receiptId}>
                {m.vendor}, <MoneyText value={m.amount} />
                {m.linkedReference ? `, linked to ${m.linkedReference}` : ""}
              </li>
            ))}
          </ul>
        ) : null}
        {reason ? <p className="text-sm">Kept because: {reason}</p> : null}
        {actions}
      </AlertDescription>
    </Alert>
  );
}
