import type { AircraftInfo, Airport, FlightRoute } from "../components/types";

/* Aircraft and route lookups from adsbdb.com, a free community database. */

const API = "https://api.adsbdb.com/v0";

type Json = Record<string, unknown>;

const text = (value: unknown) =>
  typeof value === "string" && value.trim() ? value.trim() : null;

async function lookup(path: string): Promise<Json | null> {
  const response = await fetch(`${API}${path}`, {
    cache: "no-store",
    signal: AbortSignal.timeout(6_000),
  });
  if (response.status === 404 || response.status === 400) return null;
  if (!response.ok) throw new Error(`adsbdb answered ${response.status}`);
  const body = (await response.json()) as { response?: unknown };
  return typeof body.response === "object" ? (body.response as Json | null) : null;
}

function toAirport(input: unknown): Airport | null {
  if (typeof input !== "object" || input === null) return null;
  const airport = input as Json;
  const icao = text(airport.icao_code);
  if (!icao || typeof airport.latitude !== "number" || typeof airport.longitude !== "number") {
    return null;
  }
  return {
    icao,
    iata: text(airport.iata_code),
    name: text(airport.name) ?? icao,
    city: text(airport.municipality) ?? icao,
    latitude: airport.latitude,
    longitude: airport.longitude,
  };
}

export async function getRoute(callsign: string): Promise<FlightRoute | null> {
  const route = (await lookup(`/callsign/${callsign}`))?.flightroute as Json | undefined;
  const origin = toAirport(route?.origin);
  const destination = toAirport(route?.destination);
  if (!route || !origin || !destination) return null;
  return {
    origin,
    destination,
    airline: text((route.airline as Json | null)?.name),
    flightNumber: text(route.callsign_iata),
  };
}

export async function getAircraftInfo(icao: string): Promise<AircraftInfo | null> {
  const aircraft = (await lookup(`/aircraft/${icao}`))?.aircraft as Json | undefined;
  if (!aircraft) return null;
  const photo = text(aircraft.url_photo_thumbnail) ?? text(aircraft.url_photo);
  return {
    registration: text(aircraft.registration),
    type: text(aircraft.type),
    manufacturer: text(aircraft.manufacturer),
    owner: text(aircraft.registered_owner),
    photo: photo?.startsWith("https://") ? photo : null,
  };
}
