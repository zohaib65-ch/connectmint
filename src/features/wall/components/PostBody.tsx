import Link from "next/link";
import { Fragment } from "react";
import type { PersonRef } from "@/lib/api/domains/wall/types";
import { profileHref, type WallCtx } from "../context";

/** Body text with "@Name" mentions linked to the person's profile (DIR-04). */
export function PostBody({
  ctx,
  body,
  mentions,
  className,
}: {
  ctx: Pick<WallCtx, "slug">;
  body: string;
  mentions: PersonRef[];
  className?: string;
}) {
  if (!body) return null;
  const names = mentions.filter((m) => body.includes(`@${m.name}`)).sort((a, b) => b.name.length - a.name.length);
  if (names.length === 0) return <p className={className ?? "measure whitespace-pre-wrap text-sm"}>{body}</p>;
  const pattern = new RegExp(`(${names.map((m) => `@${m.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`).join("|")})`, "g");
  return (
    <p className={className ?? "measure whitespace-pre-wrap text-sm"}>
      {body.split(pattern).map((part, i) => {
        const person = names.find((m) => `@${m.name}` === part);
        return person ? (
          <Link key={i} href={profileHref(ctx, person.id)} className="font-medium text-primary underline-offset-2 hover:underline">
            {part}
          </Link>
        ) : (
          <Fragment key={i}>{part}</Fragment>
        );
      })}
    </p>
  );
}
