"use client";

import { useMemo } from "react";
import type { Filters, Flight } from "../lib/types";
import { flightsInBounds } from "../lib/aircraft";
import { applyFilters } from "../lib/trafficFilter";
import type { Bounds } from "../lib/geo";
import type { RouteSearchState } from "./useRouteSearch";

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
      applyFilters(flights, filters),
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
