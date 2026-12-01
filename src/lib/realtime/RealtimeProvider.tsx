"use client";

// One real-time connection per tab per camp. Mock mode polls the in-process simulated event log through a Server
// Action; real mode opens a native WebSocket to NEXT_PUBLIC_WS_URL with a short-lived ticket from the backend. Both deliver the same envelope through subscribe(topic, cb).

import { createContext, useContext, useEffect, useMemo, useRef, type ReactNode } from "react";
import type { RealtimeEvent } from "@/lib/api/types";
import { pollRealtimeAction, realtimeTicketAction } from "./actions";

type Listener = (event: RealtimeEvent) => void;
type Realtime = { subscribe: (topic: string | ((topic: string) => boolean), listener: Listener) => () => void };

const RealtimeContext = createContext<Realtime | null>(null);

const POLL_MS = 3000;

export function RealtimeProvider({ campId, mode, children }: { campId: string; mode: "mock" | "real"; children: ReactNode }) {
  const listeners = useRef(new Set<{ match: (t: string) => boolean; listener: Listener }>());

  useEffect(() => {
    const dispatch = (event: RealtimeEvent) => {
      for (const l of listeners.current) if (l.match(event.topic)) l.listener(event);
    };
    let stopped = false;
    let cursor: string | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let socket: WebSocket | undefined;
    let backoff = 1000;

    if (mode === "mock") {
      const poll = async () => {
        try {
          const body = await pollRealtimeAction(campId, cursor);
          if (body) {
            // First poll only sets the cursor so old events aren't replayed as new.
            if (cursor !== null) body.events.forEach(dispatch);
            cursor = body.cursor;
          }
        } catch {
          // Offline or server restarting: try again on the next tick.
        }
        if (!stopped) timer = setTimeout(poll, POLL_MS);
      };
      void poll();
    } else {
      const connect = async () => {
        try {
          const url = process.env.NEXT_PUBLIC_WS_URL;
          const ticket = url ? await realtimeTicketAction(campId) : null;
          if (!url || !ticket) throw new Error("No real-time ticket");
          socket = new WebSocket(`${url}?camp=${encodeURIComponent(campId)}&ticket=${encodeURIComponent(ticket)}`);
          socket.onopen = () => {
            backoff = 1000;
          };
          socket.onmessage = (m) => {
            const event = JSON.parse(String(m.data)) as RealtimeEvent;
            cursor = event.id;
            dispatch(event);
          };
          socket.onclose = () => {
            if (stopped) return;
            timer = setTimeout(connect, backoff + Math.random() * 500);
            backoff = Math.min(backoff * 2, 30_000);
          };
        } catch {
          if (stopped) return;
          timer = setTimeout(connect, backoff);
          backoff = Math.min(backoff * 2, 30_000);
        }
      };
      void connect();
    }
    return () => {
      stopped = true;
      clearTimeout(timer);
      socket?.close();
    };
  }, [campId, mode]);

  const value = useMemo<Realtime>(
    () => ({
      subscribe(topic, listener) {
        const entry = { match: typeof topic === "string" ? (t: string) => t === topic : topic, listener };
        listeners.current.add(entry);
        return () => listeners.current.delete(entry);
      },
    }),
    [],
  );

  return <RealtimeContext value={value}>{children}</RealtimeContext>;
}

/** Subscribe to a topic (or a topic predicate) for the lifetime of the component. */
export function useRealtime(topic: string | ((topic: string) => boolean), listener: Listener) {
  const ctx = useContext(RealtimeContext);
  const latest = useRef(listener);
  useEffect(() => {
    latest.current = listener;
  });
  useEffect(() => {
    if (!ctx) return;
    return ctx.subscribe(topic, (e) => latest.current(e));
  }, [ctx, topic]);
}
