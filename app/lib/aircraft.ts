import type {
  AircraftRow,
  Filters,
  Flight,
  TrackPoint,
} from "../components/types.ts";
import { countryFromHex } from "./countries.ts";
import { distanceKm, type Bounds } from "./geo.ts";

const METERS_TO_FEET = 3.28084;
const MPS_TO_KNOTS = 1.94384;
const MPS_TO_FPM = 196.85;

const isNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);
const scaled = (value: unknown, factor = 1) =>
  isNumber(value) ? Math.round(value * factor) : null;
const HIGHEST_PLAUSIBLE_FT = 65_000;

// Pressure altitude reads slightly below zero near the ground on some days, and
// faulty transponders now and then report heights no airliner can reach.
export const plausibleAltitude = (value: unknown, factor = 1) => {
  const feet = scaled(value, factor);
  return feet === null || feet > HIGHEST_PLAUSIBLE_FT ? null : Math.max(0, feet);
};
const text = (value: unknown) =>
  typeof value === "string" && value.trim() ? value.trim() : null;
const coordinate = (value: number) => Math.round(value * 1e5) / 1e5;

const OPENSKY_SOURCES = ["ADS-B", "ASTERIX", "MLAT", "FLARM"];

/** Converts one OpenSky state vector; null if it has no position. */
export function fromOpenSky(state: unknown, nowSeconds: number): AircraftRow | null {
  if (!Array.isArray(state) || !text(state[0])) return null;
  const [longitude, latitude] = [state[5], state[6]];
  if (!isNumber(longitude) || !isNumber(latitude)) return null;
  const measuredAt = isNumber(state[3]) ? state[3] : state[4];
  return [
    state[0],
    text(state[1]) ?? "",
    text(state[2]),
    coordinate(latitude),
    coordinate(longitude),
    plausibleAltitude(state[7], METERS_TO_FEET),
    scaled(state[9], MPS_TO_KNOTS),
    scaled(state[10]),
    scaled(state[11], MPS_TO_FPM),
    text(state[14]),
    state[8] ? 1 : 0,
    OPENSKY_SOURCES[state[16]] ?? "Unknown",
    isNumber(state[17]) ? state[17] : 0,
    isNumber(measuredAt) ? Math.max(0, Math.round(nowSeconds - measuredAt)) : 0,
    plausibleAltitude(state[13], METERS_TO_FEET),
    null,
    null,
  ];
}

/** Maps readsb emitter categories ("A3") onto OpenSky's category numbers. */
const READSB_CATEGORIES: Record<string, number> = {
  A1: 2, A2: 3, A3: 4, A4: 5, A5: 6, A6: 7, A7: 8,
  B1: 9, B2: 10, B3: 11, B4: 12, B6: 14, B7: 15,
  C1: 16, C2: 17, C3: 18,
};

/** Converts one adsb.fi (readsb) aircraft; null if it has no position. */
export function fromReadsb(input: unknown): AircraftRow | null {
  if (typeof input !== "object" || input === null) return null;
  const aircraft = input as Record<string, unknown>;
  const hex = text(aircraft.hex)?.toLowerCase();
  // A leading "~" marks an anonymous, non-ICAO address.
  if (!hex || hex.startsWith("~")) return null;
  if (!isNumber(aircraft.lat) || !isNumber(aircraft.lon)) return null;
  const kind = text(aircraft.type) ?? "";
  return [
    hex,
    text(aircraft.flight) ?? "",
    countryFromHex(hex),
    coordinate(aircraft.lat),
    coordinate(aircraft.lon),
    plausibleAltitude(aircraft.alt_baro),
    scaled(aircraft.gs),
    scaled(aircraft.track ?? aircraft.true_heading),
    scaled(aircraft.baro_rate ?? aircraft.geom_rate),
    text(aircraft.squawk),
    aircraft.alt_baro === "ground" ? 1 : 0,
    kind.startsWith("mlat") ? "MLAT" : kind.startsWith("adsb") ? "ADS-B" : "Unknown",
    READSB_CATEGORIES[text(aircraft.category) ?? ""] ?? 0,
    scaled(aircraft.seen_pos) ?? 0,
    plausibleAltitude(aircraft.alt_geom),
    text(aircraft.r),
    text(aircraft.t),
  ];
}

const NEW_LEG = 2;
const MAX_TRACE_POINTS = 400;

/** Reads a readsb trace, which covers a whole day, down to the current leg. */
export function fromReadsbTrace(input: unknown): TrackPoint[] {
  const { timestamp, trace } = (input ?? {}) as { timestamp?: unknown; trace?: unknown };
  if (!isNumber(timestamp) || !Array.isArray(trace)) return [];
  const legStart = trace.findLastIndex((entry) => (Number(entry?.[6]) & NEW_LEG) !== 0);
  const points: TrackPoint[] = [];
  for (const entry of trace.slice(Math.max(0, legStart))) {
    if (!isNumber(entry?.[0]) || !isNumber(entry[1]) || !isNumber(entry[2])) continue;
    points.push({
      time: Math.round(timestamp + entry[0]),
      latitude: coordinate(entry[1]),
      longitude: coordinate(entry[2]),
      altitudeFt: entry[3] === "ground" ? 0 : plausibleAltitude(entry[3]),
    });
  }
  // Start at the last point on the runway rather than hours at the gate.
  const airborne = points.findIndex((point) => point.altitudeFt !== 0);
  const flown = airborne > 0 ? points.slice(airborne - 1) : points;
  const every = Math.ceil(flown.length / MAX_TRACE_POINTS);
  return flown.filter((_, index) => index % every === 0 || index === flown.length - 1);
}

/** GPS jamming makes some aircraft report speeds they cannot be flying at. */
function plausibleSpeed(row: AircraftRow) {
  const altitude = row[5] ?? 0;
  const speed = row[6];
  if (speed === null || speed > 750) return null;
  const balloon = row[12] === 10;
  return speed < 50 && altitude > 20_000 && !balloon ? null : speed;
}

export function toFlight(row: AircraftRow, snapshotAt: number): Flight {
  return {
    id: row[0],
    callsign: row[1] || row[15] || row[0].toUpperCase(),
    hasCallsign: row[1] !== "",
    country: row[2],
    latitude: row[3],
    longitude: row[4],
    altitudeFt: row[5],
    speedKts: plausibleSpeed(row),
    heading: row[7],
    verticalRateFpm: row[8],
    squawk: row[9],
    onGround: row[10] === 1,
    positionSource: row[11],
    category: row[12],
    positionAt: snapshotAt - row[13] * 1000,
    geoAltitudeFt: row[14],
    registration: row[15],
    typeCode: row[16],
  };
}

const EMERGENCIES: Record<string, string> = {
  "7500": "Unlawful interference",
  "7600": "Radio failure",
  "7700": "General emergency",
};

export function emergencyLabel(squawk: string | null) {
  return squawk ? (EMERGENCIES[squawk] ?? null) : null;
}

const CATEGORY_NAMES: Record<number, string> = {
  2: "Light aircraft",
  3: "Small aircraft",
  4: "Large aircraft",
  5: "High-vortex large",
  6: "Heavy aircraft",
  7: "High performance",
  8: "Helicopter",
  9: "Glider",
  10: "Lighter than air",
  11: "Parachutist",
  12: "Ultralight",
  14: "Drone",
  15: "Space vehicle",
  16: "Emergency vehicle",
  17: "Service vehicle",
  18: "Obstacle",
};

export function categoryName(category: number) {
  return CATEGORY_NAMES[category] ?? null;
}

/** `limits` are the slider ends that stand for "no limit". */
export function matchesFilters(
  flight: Flight,
  filters: Filters,
  limits: { altitude: number; speed: number },
) {
  if (filters.emergencyOnly && !emergencyLabel(flight.squawk)) return false;
  if (filters.country && flight.country !== filters.country) return false;
  if (flight.onGround) return filters.showGround;
  // Aircraft with an unknown altitude or speed stay visible unless that
  // particular filter is actually in use.
  const { altitudeFt, speedKts } = flight;
  if (filters.minAltitude > 0 && (altitudeFt == null || altitudeFt < filters.minAltitude))
    return false;
  if (filters.maxAltitude < limits.altitude && (altitudeFt == null || altitudeFt > filters.maxAltitude))
    return false;
  if (filters.maxSpeed < limits.speed && (speedKts == null || speedKts > filters.maxSpeed))
    return false;
  return true;
}

export function flightsInBounds(flights: Flight[], { south, north, west, east }: Bounds) {
  return flights.filter(({ latitude, longitude }) => {
    if (latitude < south || latitude > north) return false;
    // Bounds may run past ±180° when the map has been dragged around.
    const shifted = longitude + 360 * Math.ceil((west - longitude) / 360);
    return shifted <= east;
  });
}

export const countAirborne = (flights: Flight[]) =>
  flights.filter((flight) => !flight.onGround).length;

/** Countries of registration in alphabetical order, with their totals. */
export function countByCountry(flights: Flight[]) {
  const counts = new Map<string, number>();
  for (const { country } of flights) {
    if (country) counts.set(country, (counts.get(country) ?? 0) + 1);
  }
  return [...counts].sort(([a], [b]) => a.localeCompare(b));
}

/** Best matches first: exact, then prefix, then anywhere in the text. */
export function searchFlights(flights: Flight[], input: string, limit = 8) {
  const query = input.trim().toLowerCase();
  // Registrations are often typed without their hyphen.
  const code = query.replaceAll("-", "");
  if (!code) return [];
  const ranked: { flight: Flight; rank: number }[] = [];
  for (const flight of flights) {
    const keys = [flight.callsign, flight.id, flight.registration, flight.typeCode].map((key) =>
      (key ?? "").toLowerCase().replaceAll("-", ""),
    );
    const country = flight.country?.toLowerCase() ?? "";
    let rank = -1;
    if (keys.includes(code)) rank = 0;
    else if (keys.some((key) => key.startsWith(code))) rank = 1;
    else if (keys.some((key) => key.includes(code))) rank = 2;
    else if (country.startsWith(query)) rank = 3;
    else if (country.includes(query)) rank = 4;
    if (rank >= 0) ranked.push({ flight, rank });
  }
  return ranked
    .sort((a, b) => a.rank - b.rank || a.flight.callsign.localeCompare(b.flight.callsign))
    .slice(0, limit)
    .map((entry) => entry.flight);
}

export type FlightHistory = Map<string, TrackPoint[]>;
const HISTORY_LENGTH = 40;

/** Remembers recent positions so every aircraft has a trail of its own. */
export function extendHistory(history: FlightHistory, flights: Flight[]): FlightHistory {
  const next: FlightHistory = new Map();
  for (const flight of flights) {
    const past = history.get(flight.id) ?? [];
    const last = past.at(-1);
    const time = Math.round(flight.positionAt / 1000);
    const moved =
      !last || last.latitude !== flight.latitude || last.longitude !== flight.longitude;
    if (!moved || (last && time <= last.time)) {
      next.set(flight.id, past);
      continue;
    }
    next.set(flight.id, [
      ...past.slice(1 - HISTORY_LENGTH),
      {
        time,
        latitude: flight.latitude,
        longitude: flight.longitude,
        altitudeFt: flight.altitudeFt,
      },
    ]);
  }
  return next;
}

const REGION_MAX_AGE_MS = 6 * 60_000;

/** Replaces one region's flights, keeping whichever report of each is newest. */
export function mergeRegion(known: Flight[], fresh: Flight[], region: number, now: number) {
  const merged = new Map<string, Flight>();
  for (const flight of known) {
    if (flight.region !== region) merged.set(flight.id, flight);
  }
  for (const flight of fresh) {
    const other = merged.get(flight.id);
    if (!other || other.positionAt < flight.positionAt) merged.set(flight.id, { ...flight, region });
  }
  return [...merged.values()].filter((flight) => now - flight.positionAt < REGION_MAX_AGE_MS);
}

/** Joins the recorded track with newer positions seen in this session. */
export function joinTrack(recorded: TrackPoint[], observed: TrackPoint[]) {
  const lastRecorded = recorded.at(-1)?.time ?? -Infinity;
  return [...recorded, ...observed.filter((point) => point.time > lastRecorded)];
}

const IMPOSSIBLE_KMH = 2_500;

function isJump(from: TrackPoint, to: TrackPoint) {
  const km = distanceKm([from.latitude, from.longitude], [to.latitude, to.longitude]);
  const hours = Math.max(1, to.time - from.time) / 3600;
  return km > 5 && km / hours > IMPOSSIBLE_KMH;
}

/** Removes single bad positions that jump far away and straight back. */
export function dropSpikes(track: TrackPoint[]) {
  return track.filter((point, index) => {
    const before = track[index - 1];
    const after = track[index + 1];
    return !(before && after && isJump(before, point) && isJump(point, after));
  });
}
