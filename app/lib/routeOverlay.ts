import type { Airport, Flight, FlightRoute, TrackPoint } from "./types";
import { airportCode } from "./airports";
import { fillGaps, greatCircle, routeProgress, type LatLng } from "./geo";

/** What the map draws for the selected flight. */
export interface RouteOverlay {
  flown: { position: LatLng; altitudeFt: number | null }[];
  ahead: LatLng[];
  airports: { position: LatLng; label: string }[];
}

const at = (place: Airport | Flight | TrackPoint): LatLng => [place.latitude, place.longitude];

/** The listed route, or null when the aircraft is nowhere near it. */
export function plausibleRoute(route: FlightRoute, flight: Flight) {
  return routeProgress(at(route.origin), at(route.destination), at(flight)) && route;
}

/** Bends ocean gaps along the great circle and climbs evenly across them. */
function flownPath(track: TrackPoint[]): RouteOverlay["flown"] {
  return track.flatMap((point, index) => {
    const end = { position: at(point), altitudeFt: point.altitudeFt };
    const before = track[index - 1];
    if (!before) return [end];
    const between = fillGaps([at(before), at(point)]).slice(1, -1);
    const from = before.altitudeFt ?? point.altitudeFt;
    const rise = from === null || point.altitudeFt === null ? 0 : point.altitudeFt - from;
    const filled = between.map((position, step) => ({
      position,
      altitudeFt: from === null ? null : from + (rise * (step + 1)) / (between.length + 1),
    }));
    return [...filled, end];
  });
}

/** The lines and airports drawn on the map for one flight. */
export function routeOverlay(
  flight: Flight,
  route: FlightRoute | null,
  track: TrackPoint[],
): RouteOverlay {
  return {
    flown: flownPath(track),
    ahead: route ? greatCircle(at(flight), at(route.destination), 120) : [],
    airports: (route ? [route.origin, route.destination] : []).map((airport) => ({
      position: at(airport),
      label: airportCode(airport),
    })),
  };
}
