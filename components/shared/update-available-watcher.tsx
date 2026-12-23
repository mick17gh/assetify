"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { API_ROUTES } from "@/constants";
import { useAdaptivePollInterval } from "@/hooks/use-adaptive-poll-interval";
import { useIntervalWhenVisible } from "@/hooks/use-interval-when-visible";
import { notifyUpdateAvailable } from "@/lib/update-available";

const POLL_MS = 2 * 60 * 1000;

async function fetchBuildId(): Promise<string | null> {
  try {
    const response = await fetch(API_ROUTES.VERSION, {
      cache: "no-store",
      headers: { Accept: "application/json" },
    });
    if (!response.ok) return null;
    const data = (await response.json()) as { buildId?: string };
    return typeof data.buildId === "string" && data.buildId.length > 0 ? data.buildId : null;
  } catch {
    return null;
  }
}

export function UpdateAvailableWatcher() {
  const initialBuildId = useRef<string | null>(null);
  const notified = useRef(false);
  const [watching, setWatching] = useState(true);
  const pollMs = useAdaptivePollInterval({ baseMs: POLL_MS });

  const check = useCallback(async () => {
    if (notified.current) return;
    const buildId = await fetchBuildId();
    if (!buildId) return;

    if (!initialBuildId.current) {
      initialBuildId.current = buildId;
      return;
    }

    if (buildId !== initialBuildId.current) {
      notified.current = true;
      setWatching(false);
      notifyUpdateAvailable();
    }
  }, []);

  useEffect(() => {
    void check();
  }, [check]);

  useIntervalWhenVisible(() => {
    void check();
  }, pollMs, watching);

  return null;
}
