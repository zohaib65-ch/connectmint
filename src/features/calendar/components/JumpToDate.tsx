"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** Jump to date: keeps view and filters, replaces ?date=. */
export function JumpToDate({ date }: { date: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [value, setValue] = useState(date);
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      noValidate
      className="hidden items-start gap-2 md:flex"
      onSubmit={(e) => {
        e.preventDefault();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
          setError("Choose a date.");
          return;
        }
        setError(null);
        const next = new URLSearchParams(params);
        next.set("date", value);
        next.delete("item");
        router.push(`${pathname}?${next.toString()}`);
      }}
    >
      <div>
        <Label htmlFor="jump-date" className="sr-only">
          Jump to date
        </Label>
        <Input
          id="jump-date"
          type="date"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          aria-invalid={!!error}
          aria-describedby={error ? "jump-date-error" : undefined}
          className="h-11 w-40"
        />
        {error ? (
          <p id="jump-date-error" className="mt-1 text-sm text-destructive">
            {error}
          </p>
        ) : null}
      </div>
      <Button type="submit" variant="outline" className="h-11">
        Jump to date
      </Button>
    </form>
  );
}
