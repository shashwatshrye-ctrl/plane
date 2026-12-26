"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { Airport, AirportRow, Flight, RouteMatches } from "../components/types";
import { flightsOnRoutes, toAirport } from "../lib/airports";

async function getJson<T>(url: string, signal?: AbortSignal) {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return (await response.json()) as T;
}

/** Finds live flights by the airports they fly between. */
export function useRouteSearch(flights: Flight[]) {
  const [airports, setAirports] = useState<Airport[] | null>(null);
  const [airportsFailed, setAirportsFailed] = useState(false);
  const [wanted, setWanted] = useState(false);
  const [from, setFrom] = useState<Airport | null>(null);
  const [to, setTo] = useState<Airport | null>(null);
  const [found, setFound] = useState<{ key: string; matches: RouteMatches | null } | null>(null);

  // The airport list is only fetched once somebody opens the route search.
  useEffect(() => {
    if (!wanted || airports) return;
    const controller = new AbortController();
    getJson<AirportRow[]>("/api/airports", controller.signal)
      .then((rows) => {
        setAirports(rows.map(toAirport));
        setAirportsFailed(false);
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setAirportsFailed(true);
        setWanted(false);
      });
    return () => controller.abort();
  }, [wanted, airports]);

  const params = new URLSearchParams();
  if (from) params.set("from", from.icao);
  if (to) params.set("to", to.icao);
  const key = params.toString();

  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    getJson<RouteMatches>(`/api/routes?${key}`, controller.signal)
      .then((matches) => setFound({ key, matches }))
      .catch(() => {
        if (!controller.signal.aborted) setFound({ key, matches: null });
      });
    return () => controller.abort();
  }, [key]);

  const byCode = useMemo(
    () => new Map(airports?.map((airport) => [airport.icao, airport])),
    [airports],
  );
  const current = found?.key === key ? found : null;
  const results = useMemo(
    () => (current?.matches ? flightsOnRoutes(flights, current.matches, byCode) : []),
    [flights, current, byCode],
  );

  return {
    airports,
    airportsFailed,
    from,
    to,
    active: key !== "",
    loading: key !== "" && !current,
    failed: current !== null && current.matches === null,
    results,
    setFrom,
    setTo,
    /** Starts, or retries, loading the airport list. */
    open: useCallback(() => setWanted(true), []),
    clear: useCallback(() => {
      setFrom(null);
      setTo(null);
    }, []),
  };
}

export type RouteSearchState = ReturnType<typeof useRouteSearch>;
