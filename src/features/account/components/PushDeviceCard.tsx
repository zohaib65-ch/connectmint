"use client";

import { BellIcon, BellOffIcon } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Spinner } from "@/components/ui/spinner";
import { useOnline } from "@/hooks/use-online";
import { addPushSubscriptionAction, removePushSubscriptionAction } from "../actions";
import { failure, success } from "./toast";

type PushState = "checking" | "on" | "off" | "blocked" | "unsupported" | "needs_install";

const DEVICE_KEY = "cm_push_endpoint";

function readEndpoint(): string | null {
  try {
    return localStorage.getItem(DEVICE_KEY);
  } catch {
    return null;
  }
}
function writeEndpoint(value: string | null) {
  try {
    if (value) localStorage.setItem(DEVICE_KEY, value);
    else localStorage.removeItem(DEVICE_KEY);
  } catch {
    // storage blocked: the server still has the subscription
  }
}

function detect(): PushState {
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  const standalone = window.matchMedia("(display-mode: standalone)").matches;
  if (ios && !standalone) return "needs_install";
  if (!("Notification" in window) || !("serviceWorker" in navigator)) return "unsupported";
  if (Notification.permission === "denied") return "blocked";
  return Notification.permission === "granted" && readEndpoint() ? "on" : "off";
}

/** Subscribes with the VAPID key when one is configured; otherwise (demo mode) registers this device by id. */
async function subscribe(): Promise<{ endpoint: string; p256dh?: string; auth?: string }> {
  const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  if (key && "PushManager" in window) {
    const registration = await navigator.serviceWorker.ready;
    const sub = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    const json = sub.toJSON();
    return { endpoint: sub.endpoint, p256dh: json.keys?.p256dh, auth: json.keys?.auth };
  }
  return { endpoint: `device:${crypto.randomUUID()}` };
}

const copy: Record<PushState, string> = {
  checking: "Checking this device…",
  on: "Push is on for this device",
  off: "Push is off",
  blocked: "Blocked in your browser settings",
  unsupported: "Not supported in this browser",
  needs_install: "Add ConnectMint to your home screen to get push notifications.",
};

export function PushDeviceCard() {
  const online = useOnline();
  const [state, setState] = useState<PushState>("checking");
  const [denied, setDenied] = useState(false);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    // Browser-only APIs: read once after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState(detect());
  }, []);

  const turnOn = () =>
    startTransition(async () => {
      setDenied(false);
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setDenied(true);
        setState(permission === "denied" ? "blocked" : "off");
        return;
      }
      try {
        const sub = await subscribe();
        const result = await addPushSubscriptionAction(sub);
        if (!result.ok) throw new Error(result.problem.detail);
        writeEndpoint(sub.endpoint);
        setState("on");
        success("Push turned on for this device");
      } catch {
        failure("Push didn't turn on", "Your browser couldn't set up push. Try again.");
      }
    });

  const turnOff = () =>
    startTransition(async () => {
      const endpoint = readEndpoint();
      if (endpoint) await removePushSubscriptionAction(endpoint);
      try {
        const registration = await navigator.serviceWorker.getRegistration();
        await (await registration?.pushManager?.getSubscription())?.unsubscribe();
      } catch {
        // nothing to unsubscribe
      }
      writeEndpoint(null);
      setState("off");
      success("Push turned off for this device");
    });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          {state === "on" ? <BellIcon aria-hidden className="size-4" /> : <BellOffIcon aria-hidden className="size-4" />}
          This device
        </CardTitle>
        <CardDescription data-testid="push-state">{copy[state]}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {denied ? (
          <Alert className="border-attention bg-attention-soft">
            <AlertDescription className="text-foreground">
              Your browser blocked notifications. Allow them in your browser settings, then try again.
            </AlertDescription>
          </Alert>
        ) : null}
        {state === "off" ? (
          <Button onClick={turnOn} disabled={!online || pending} aria-busy={pending}>
            {pending ? <Spinner aria-hidden /> : null}
            Turn on push notifications
          </Button>
        ) : null}
        {state === "on" ? (
          <Button variant="outline" onClick={turnOff} disabled={!online || pending} aria-busy={pending}>
            {pending ? <Spinner aria-hidden /> : null}
            Turn off push on this device
          </Button>
        ) : null}
      </CardContent>
    </Card>
  );
}
