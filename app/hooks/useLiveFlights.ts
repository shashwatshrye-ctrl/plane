"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import type { FeedResponse, Flight, RegionResponse } from "../lib/types";
import { extendHistory, mergeRegion, toFlight, type FlightHistory } from "../lib/aircraft";
import { distanceKm } from "../lib/geo";
import { REGIONS } from "../lib/regions";

export interface MapView {
  lat: number;
  lon: number;
  zoom: number;
}

export interface LiveFeed {
  flights: Flight[];
  history: FlightHistory;
  /** When the newest positions were collected, as a browser timestamp. */
  snapshotAt: number | null;
  stale: boolean;
  /** Set while the latest request failed; older flights stay on screen. */
  failed: boolean;
  /** Share of the world loaded so far, 0 to 1. */
  loaded: number;
}

const EMPTY: LiveFeed = {
  flights: [],
  history: new Map(),
  snapshotAt: null,
  stale: false,
  failed: false,
  loaded: 0,
};

const RETRY_MS = [5_000, 10_000, 20_000, 40_000];
/** Regions asked for at once while the shared cache is answering quickly. */
const PARALLEL = 4;
const QUICK_MS = 900;
/** One pass over the regions takes at least this long once they are loaded. */
const SWEEP_MS = 75_000;

const pause = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => {
      clearTimeout(timer);
      resolve();
    });
  });

async function getJson<T>(path: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(path, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(60_000)]),
  });
  if (!response.ok) throw new Error(`${path} answered ${response.status}`);
  return (await response.json()) as T;
}

/** Whatever is on screen first, then the rest from busiest to quietest. */
function regionOrder(view: MapView | null) {
  const order = REGIONS.map((_, index) => index);
  if (!view || view.zoom < 3) return order;
  const distance = (index: number) =>
    Math.min(...REGIONS[index].map((circle) => distanceKm(circle, [view.lat, view.lon])));
  const near = order.filter((index) => distance(index) < 1_500);
  near.sort((a, b) => distance(a) - distance(b));
  return [...near, ...order.filter((index) => !near.includes(index))];
}

export function useLiveFlights(view: RefObject<MapView | null>) {
  const [feed, setFeed] = useState(EMPTY);
  const [refreshing, setRefreshing] = useState(false);
  const loadRef = useRef<() => void>(() => {});

  useEffect(() => {
    let active = new AbortController();
    let failures = 0;
    const loadedRegions = new Set<number>();

    /** Collects every region once; false when none of them answered. */
    async function sweep(signal: AbortSignal) {
      let answered = 0;
      let misses = 0;
      const gap = loadedRegions.size === REGIONS.length ? SWEEP_MS / REGIONS.length : 0;

      async function load(index: number) {
        try {
          const region = await getJson<RegionResponse>(`/api/aircraft/region/${index}`, signal);
          if (signal.aborted) return;
          answered++;
          loadedRegions.add(index);
          const fetchedAt = Math.min(region.fetchedAt, Date.now());
          const flights = region.aircraft.map((row) => toFlight(row, fetchedAt));
          setFeed((previous) => {
            const merged = mergeRegion(previous.flights, flights, index, Date.now());
            return {
              flights: merged,
              history: extendHistory(previous.history, merged),
              snapshotAt: Math.max(previous.snapshotAt ?? 0, fetchedAt),
              stale: false,
              failed: false,
              loaded: loadedRegions.size / REGIONS.length,
            };
          });
          setRefreshing(false);
        } catch {
          misses++;
        }
      }

      const waiting = regionOrder(view.current);
      let atOnce = 1;
      while (waiting.length) {
        const started = performance.now();
        await Promise.all(waiting.splice(0, atOnce).map(load));
        if (signal.aborted) return true;
        // Three misses at the start mean the source is down.
        if (!answered && misses >= 3) return false;
        // A slow answer came from the source itself, which takes one at a time.
        atOnce = !gap && performance.now() - started < QUICK_MS ? PARALLEL : 1;
        await pause(gap, signal);
        if (signal.aborted) return true;
      }
      return answered > 0;
    }

    async function run() {
      active.abort();
      const controller = new AbortController();
      active = controller;
      const { signal } = controller;
      while (!signal.aborted) {
        let wait = 0;
        try {
          const data = await getJson<FeedResponse>("/api/aircraft", signal);
          if (data.source === "opensky") {
            const snapshotAt = Date.now() - data.ageSeconds * 1000;
            const flights = data.aircraft.map((row) => toFlight(row, snapshotAt));
            setFeed((previous) => ({
              flights,
              history: extendHistory(previous.history, flights),
              snapshotAt,
              stale: data.stale,
              failed: false,
              loaded: 1,
            }));
            wait = data.nextPollMs;
          } else if (!(await sweep(signal))) {
            throw new Error("No region answered");
          }
          failures = 0;
        } catch {
          if (signal.aborted) return; // Replaced by a newer run.
          setFeed((previous) => ({ ...previous, failed: true }));
          wait = RETRY_MS[Math.min(failures++, RETRY_MS.length - 1)];
        }
        if (signal.aborted) return;
        setRefreshing(false);
        await pause(wait, signal);
      }
    }

    function onVisibilityChange() {
      // A background tab costs API calls for nobody; resume when it returns.
      if (document.hidden) active.abort();
      else void run();
    }

    loadRef.current = () => void run();
    void run();
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      active.abort();
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [view]);

  const refresh = useCallback(() => {
    setRefreshing(true);
    loadRef.current();
  }, []);

  return { feed, refreshing, refresh };
}
