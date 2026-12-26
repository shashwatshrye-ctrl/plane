"use client";

import { useEffect, useState } from "react";
import type { Flight, FlightDetails } from "../components/types";

/** Loads route, airframe and track once per selected flight. */
export function useFlightDetails(flight: Flight | null) {
  const icao = flight?.id ?? null;
  const callsign =
    flight?.hasCallsign && /^[A-Za-z0-9]{2,8}$/.test(flight.callsign) ? flight.callsign : "";
  const key = icao && `${icao}:${callsign}`;
  const [loaded, setLoaded] = useState<{ key: string; details: FlightDetails | null } | null>(
    null,
  );

  useEffect(() => {
    if (!icao || !key) return;
    const controller = new AbortController();
    const params = new URLSearchParams({ icao });
    if (callsign) params.set("callsign", callsign);
    fetch(`/api/flight?${params}`, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error(`Details answered ${response.status}`);
        return response.json() as Promise<FlightDetails>;
      })
      .then((details) => setLoaded({ key, details }))
      .catch(() => {
        if (!controller.signal.aborted) setLoaded({ key, details: null });
      });
    return () => controller.abort();
  }, [icao, callsign, key]);

  // Never show the previous flight's details while the next ones load.
  const current = loaded?.key === key ? loaded : null;
  return { details: current?.details ?? null, loading: key !== null && !current };
}
