"use client";

import { usePathname } from "next/navigation";

/**
 * The committee name is the page's h1 on the dashboard and the tab pages. Deeper pages (edit, project detail)
 * render their own PageHeader h1, so the name becomes plain text there.
 */
export function WorkspaceHeading({ href, name }: { href: string; name: string }) {
  const pathname = usePathname();
  const rest = pathname.startsWith(href) ? pathname.slice(href.length).split("/").filter(Boolean) : [];
  const ownHeading = rest[0] === "edit" || rest.length > 1;
  const cls = "truncate text-2xl lg:text-[28px] lg:leading-[34px]";
  return ownHeading ? <p className={`${cls} font-semibold`}>{name}</p> : <h1 className={cls}>{name}</h1>;
}
