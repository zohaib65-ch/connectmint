"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  BookOpenIcon,
  BusIcon,
  CalendarIcon,
  CheckSquareIcon,
  HomeIcon,
  MapIcon,
  MessagesSquareIcon,
  UsersIcon,
  WifiIcon,
  WifiOffIcon,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useOnline } from "@/hooks/use-online";
import { listOutbox, onOutboxChange } from "@/lib/offline/outbox";
import { BrandLogo } from "./BrandLogo";

const readable = [
  { icon: HomeIcon, label: "Home" },
  { icon: CalendarIcon, label: "Calendar" },
  { icon: BookOpenIcon, label: "Camp Guide" },
  { icon: UsersIcon, label: "Directory" },
  { icon: BusIcon, label: "Bus rides" },
  { icon: MessagesSquareIcon, label: "Recent messages" },
  { icon: CheckSquareIcon, label: "Checklists" },
  { icon: MapIcon, label: "Camp map" },
];

/** SYS-01: the service worker's fallback when a page isn't cached and there's no connection. */
export function OfflineScreen() {
  const router = useRouter();
  const online = useOnline();
  const [waiting, setWaiting] = useState<number | null>(null);

  useEffect(() => {
    const load = () =>
      void listOutbox().then(
        (items) => setWaiting(items.filter((i) => i.state !== "failed").length),
        () => setWaiting(null),
      );
    const t = setTimeout(load, 0);
    const off = onOutboxChange(load);
    return () => {
      clearTimeout(t);
      off();
    };
  }, []);

  const retry = () => (window.history.length > 1 ? window.history.back() : router.push("/"));

  return (
    <main id="main" className="mx-auto flex min-h-svh w-full max-w-xl flex-col gap-6 px-4 py-10 sm:py-16">
      <BrandLogo />
      {online ? (
        <Alert>
          <WifiIcon aria-hidden />
          <AlertTitle>You&apos;re back online</AlertTitle>
          <AlertDescription>Reload to open the page you wanted.</AlertDescription>
        </Alert>
      ) : null}
      <section aria-labelledby="offline-title" className="space-y-4 rounded-card border bg-card p-6 shadow-card">
        <span className="flex size-12 items-center justify-center rounded-full bg-muted">
          <WifiOffIcon aria-hidden className="size-6 text-muted-foreground" />
        </span>
        <div className="space-y-2">
          <h1 id="offline-title" className="text-xl font-semibold">
            {online ? "This page didn't load" : "You're offline"}
          </h1>
          <p className="text-muted-foreground">This page wasn&apos;t saved for offline use. Reconnect to load it.</p>
        </div>
        {waiting ? (
          <p className="text-sm" role="status">
            {waiting} {waiting === 1 ? "change is" : "changes are"} saved on this device and will sync when you reconnect.
          </p>
        ) : null}
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button className="h-11 flex-1" onClick={() => window.location.reload()}>
            Try again
          </Button>
          <Button variant="outline" className="h-11 flex-1" onClick={retry}>
            Go back
          </Button>
        </div>
      </section>
      <section aria-labelledby="offline-available" className="space-y-3">
        <h2 id="offline-available" className="text-base font-semibold">
          Open offline once you&apos;ve visited them
        </h2>
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {readable.map(({ icon: Icon, label }) => (
            <li key={label} className="flex items-center gap-2 rounded-control border bg-card px-3 py-2 text-sm">
              <Icon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
              {label}
            </li>
          ))}
        </ul>
        <p className="text-sm text-muted-foreground">
          Messages, posts and ticks you make offline are queued and sent when you reconnect. Payments, bookings and approvals need a
          connection.
        </p>
      </section>
    </main>
  );
}
