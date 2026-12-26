"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import type { FeedResponse, FeedSource, Flight } from "../components/types";
import { extendHistory, toFlight, type FlightHistory } from "../lib/aircraft";

export interface MapView {
  lat: number;
  lon: number;
  zoom: number;
}

export interface LiveFeed {
  flights: Flight[];
  history: FlightHistory;
  source: FeedSource | null;
  /** When the snapshot being shown was taken, as a browser timestamp. */
  snapshotAt: number | null;
  stale: boolean;
  /** Set while the latest request failed; older flights stay on screen. */
  failed: boolean;
}

const EMPTY: LiveFeed = {
  flights: [],
  history: new Map(),
  source: null,
  snapshotAt: null,
  stale: false,
  failed: false,
};

const RETRY_MS = [5_000, 10_000, 20_000, 40_000];

export function useLiveFlights(view: RefObject<MapView | null>) {
  const [feed, setFeed] = useState(EMPTY);
  const [refreshing, setRefreshing] = useState(false);
  const loadRef = useRef<() => void>(() => {});

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let active: AbortController | null = null;
    let failures = 0;

    async function load() {
      clearTimeout(timer);
      active?.abort();
      const controller = new AbortController();
      active = controller;
      let wait: number;
      try {
        const params = new URLSearchParams();
        if (view.current) {
          params.set("lat", view.current.lat.toFixed(1));
          params.set("lon", view.current.lon.toFixed(1));
          params.set("zoom", String(Math.floor(view.current.zoom)));
        }
        const response = await fetch(`/api/aircraft?${params}`, {
          cache: "no-store",
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(30_000)]),
        });
        if (!response.ok) throw new Error(`Feed answered ${response.status}`);
        const data = (await response.json()) as FeedResponse;
        const snapshotAt = Date.now() - data.ageSeconds * 1000;
        const flights = data.aircraft.map((row) => toFlight(row, snapshotAt));
        setFeed((previous) => ({
          flights,
          history: extendHistory(previous.history, flights),
          source: data.source,
          snapshotAt,
          stale: data.stale,
          failed: false,
        }));
        failures = 0;
        wait = data.nextPollMs;
      } catch {
        if (controller.signal.aborted) return; // Replaced by a newer request.
        setFeed((previous) => ({ ...previous, failed: true }));
        wait = RETRY_MS[Math.min(failures++, RETRY_MS.length - 1)];
      }
      setRefreshing(false);
      // A background tab costs API credits for nobody; resume when it returns.
      if (!document.hidden) timer = setTimeout(load, wait);
    }

    function onVisibilityChange() {
      if (document.hidden) clearTimeout(timer);
      else void load();
    }

    loadRef.current = () => void load();
    void load();
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      clearTimeout(timer);
      active?.abort();
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [view]);

  const refresh = useCallback(() => {
    setRefreshing(true);
    loadRef.current();
  }, []);

  return { feed, refreshing, refresh };
}
