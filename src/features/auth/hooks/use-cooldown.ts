"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Counts down from `start(seconds)` (or `initial`) to 0, once a second. The clock is read only in effects and
 * callbacks, never during render, so prerendering stays deterministic.
 */
export function useCooldown(initial = 0) {
  const [remaining, setRemaining] = useState(Math.max(0, initial));
  const until = useRef<number | null>(null);

  useEffect(() => {
    if (remaining <= 0) {
      until.current = null;
      return;
    }
    until.current ??= Date.now() + remaining * 1000;
    const id = window.setTimeout(() => {
      // Always move down by at least one, so a timer that fires early can't stall the countdown.
      const left = Math.ceil(((until.current ?? 0) - Date.now()) / 1000);
      setRemaining((r) => Math.max(0, Math.min(r - 1, left)));
    }, 1000);
    return () => window.clearTimeout(id);
  }, [remaining]);

  const start = useCallback((seconds: number) => {
    until.current = Date.now() + seconds * 1000;
    setRemaining(Math.max(0, seconds));
  }, []);

  return { remaining, start };
}

export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
