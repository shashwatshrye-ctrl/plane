"use client";

import { useMemo } from "react";
import { ALTITUDE_LIMIT, SPEED_LIMIT, type Filters, type Flight } from "../components/types";
import { flightsInBounds, matchesFilters } from "../lib/aircraft";
import type { Bounds } from "../lib/geo";
import type { RouteSearchState } from "./useRouteSearch";

const LIMITS = { altitude: ALTITUDE_LIMIT, speed: SPEED_LIMIT };

/** Works out which flights the map and the lists show. */
export function useVisibleFlights({
  flights,
  filters,
  routeSearch,
  selected,
  bounds,
}: {
  flights: Flight[];
  filters: Filters;
  routeSearch: RouteSearchState;
  selected: Flight | null;
  bounds: Bounds | null;
}) {
  // A finished route search takes the place of the filters.
  const routed = routeSearch.active && !routeSearch.loading ? routeSearch.results : null;
  const matching = useMemo(
    () =>
      routed?.map(({ flight }) => flight) ??
      flights.filter((flight) => matchesFilters(flight, filters, LIMITS)),
    [flights, filters, routed],
  );
  // The selected aircraft stays on the map even if a filter would hide it.
  const onMap = useMemo(
    () => (selected && !matching.includes(selected) ? [...matching, selected] : matching),
    [matching, selected],
  );
  const inView = useMemo(
    () => (bounds ? flightsInBounds(matching, bounds) : matching),
    [matching, bounds],
  );
  return { matching, onMap, inView };
}
