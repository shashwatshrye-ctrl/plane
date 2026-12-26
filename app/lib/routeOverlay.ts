import type { Airport, Flight, FlightRoute, TrackPoint } from "./types";
import { airportCode } from "./airports";
import { fillGaps, greatCircle, routeProgress, type LatLng } from "./geo";

/** What the map draws for the selected flight. */
export interface RouteOverlay {
  flown: LatLng[];
  ahead: LatLng[];
  airports: { position: LatLng; label: string }[];
}

const at = (place: Airport | Flight | TrackPoint): LatLng => [place.latitude, place.longitude];

/** The listed route, or null when the aircraft is nowhere near it. */
export function plausibleRoute(route: FlightRoute, flight: Flight) {
  return routeProgress(at(route.origin), at(route.destination), at(flight)) && route;
}

/** The lines and airports drawn on the map for one flight. */
export function routeOverlay(
  flight: Flight,
  route: FlightRoute | null,
  track: TrackPoint[],
): RouteOverlay {
  return {
    flown: fillGaps(track.map(at)),
    ahead: route ? greatCircle(at(flight), at(route.destination)) : [],
    airports: (route ? [route.origin, route.destination] : []).map((airport) => ({
      position: at(airport),
      label: airportCode(airport),
    })),
  };
}
