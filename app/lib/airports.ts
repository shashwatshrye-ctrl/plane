import type { Airport, AirportRow, Flight, RouteMatches } from "../components/types.ts";
import { routeProgress, type LatLng } from "./geo.ts";

export const toAirport = ([icao, iata, name, city, latitude, longitude]: AirportRow): Airport => ({
  icao, iata, name, city, latitude, longitude,
});

export const airportCode = (airport: Airport) => airport.iata ?? airport.icao;

/** "São Paulo" has to be findable by typing "sao paulo". */
const plain = (text: string) =>
  text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/** Codes first, then cities, then names. Keeps the list's order within each. */
export function searchAirports(airports: Airport[], input: string, limit = 7) {
  const query = plain(input.trim());
  if (!query) return [];
  const groups: Airport[][] = [[], [], [], []];
  for (const airport of airports) {
    const codes = [airport.iata, airport.icao].map((code) => (code ?? "").toLowerCase());
    const city = plain(airport.city);
    if (codes.includes(query)) groups[0].push(airport);
    else if (city.startsWith(query)) groups[1].push(airport);
    else if (codes.some((code) => code.startsWith(query))) groups[2].push(airport);
    else if (`${city} ${plain(airport.name)}`.includes(query)) groups[3].push(airport);
  }
  return groups.flat().slice(0, limit);
}

export interface RoutedFlight {
  flight: Flight;
  origin: Airport;
  destination: Airport;
}

/**
 * Live flights whose usual route matches. One that is nowhere near any leg of
 * that route is flying something else under the same callsign, so it is left out.
 */
export function flightsOnRoutes(
  flights: Flight[],
  matches: RouteMatches,
  airports: Map<string, Airport>,
): RoutedFlight[] {
  return flights.flatMap((flight) => {
    if (flight.onGround || !Object.hasOwn(matches, flight.callsign)) return [];
    const stops = matches[flight.callsign].map((code) => airports.get(code));
    const at = (place: Airport | Flight): LatLng => [place.latitude, place.longitude];
    for (let index = 1; index < stops.length; index++) {
      const origin = stops[index - 1];
      const destination = stops[index];
      if (origin && destination && routeProgress(at(origin), at(destination), at(flight))) {
        return [{ flight, origin, destination }];
      }
    }
    return [];
  });
}
