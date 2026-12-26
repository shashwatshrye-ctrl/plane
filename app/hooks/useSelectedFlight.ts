"use client";

import { useCallback, useMemo, useState } from "react";
import type { Flight } from "../components/types";
import { dropSpikes, joinTrack } from "../lib/aircraft";
import { plausibleRoute, routeOverlay } from "../lib/routeOverlay";
import { useFlightDetails } from "./useFlightDetails";
import type { LiveFeed } from "./useLiveFlights";

const NO_TRACK: never[] = [];

function readSharedFlight() {
  const id = new URLSearchParams(window.location.search).get("flight")?.toLowerCase();
  return id && /^[0-9a-f]{6}$/.test(id) ? id : null;
}

function writeSharedFlight(id: string | null) {
  const url = new URL(window.location.href);
  if (id) url.searchParams.set("flight", id);
  else url.searchParams.delete("flight");
  window.history.replaceState(null, "", url);
}

/** The flight being looked at, kept in the address bar so it can be shared. */
export function useSelectedFlight(feed: LiveFeed) {
  const [id, setId] = useState(readSharedFlight);
  const [lastSeen, setLastSeen] = useState<Flight | null>(null);

  // Keep showing the last values when the aircraft drops out of the feed.
  const live = useMemo(
    () => feed.flights.find((flight) => flight.id === id) ?? null,
    [feed.flights, id],
  );
  if (live && live !== lastSeen) setLastSeen(live);
  const flight = live ?? (lastSeen?.id === id ? lastSeen : null);

  const { details, loading } = useFlightDetails(flight);
  const observed = id ? feed.history.get(id) : undefined;
  const track = useMemo(
    () => dropSpikes(joinTrack(details?.track ?? NO_TRACK, observed ?? NO_TRACK)),
    [details, observed],
  );
  const route = useMemo(
    () => (flight && details?.route ? plausibleRoute(details.route, flight) : null),
    [details, flight],
  );
  const overlay = useMemo(
    () => (flight ? routeOverlay(flight, route, track) : null),
    [flight, route, track],
  );

  const setSelected = useCallback((next: string | null) => {
    setId(next);
    writeSharedFlight(next);
  }, []);

  return {
    id,
    flight,
    isLive: live !== null,
    /** A shared link to an aircraft that the complete feed does not have. */
    missing: id !== null && flight === null && feed.loaded === 1,
    details,
    loading,
    route,
    track,
    overlay,
    setSelected,
  };
}

export type SelectedFlight = ReturnType<typeof useSelectedFlight>;
