"use client";

import { SearchIcon, XIcon } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useId, useState, type ReactNode } from "react";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group";

/** Search box that writes `?q=` (and resets the page); the Server Component re-renders with the results. */
export function DirectorySearch({ placeholder, label, children }: { placeholder: string; label: string; children?: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const id = useId();
  const [value, setValue] = useState(params.get("q") ?? "");

  const go = (q: string) => {
    const next = new URLSearchParams(params);
    if (q.trim()) next.set("q", q.trim());
    else next.delete("q");
    next.delete("page");
    const s = next.toString();
    router.push(s ? `${pathname}?${s}` : pathname);
  };

  return (
    <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center">
      <form
        role="search"
        noValidate
        className="flex-1"
        onSubmit={(e) => {
          e.preventDefault();
          go(value);
        }}
      >
        <label htmlFor={id} className="sr-only">
          {label}
        </label>
        <InputGroup className="h-11 bg-card">
          <InputGroupAddon>
            <SearchIcon aria-hidden />
          </InputGroupAddon>
          <InputGroupInput
            id={id}
            type="search"
            value={value}
            maxLength={100}
            placeholder={placeholder}
            autoComplete="off"
            onChange={(e) => setValue(e.target.value)}
          />
          {value ? (
            <InputGroupAddon align="inline-end">
              <InputGroupButton
                aria-label="Clear search"
                className="size-9"
                onClick={() => {
                  setValue("");
                  go("");
                }}
              >
                <XIcon aria-hidden />
              </InputGroupButton>
            </InputGroupAddon>
          ) : null}
        </InputGroup>
      </form>
      {children ? <div className="flex flex-wrap gap-2">{children}</div> : null}
    </div>
  );
}
