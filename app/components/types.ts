export type FeedSource = "opensky" | "adsbfi";

/**
 * Compact wire format for one aircraft, shared by every upstream feed:
 * [hex, callsign, country, lat, lon, altitudeFt, speedKts, track, verticalFpm,
 *  squawk, onGround, positionSource, category, ageSeconds, geoAltitudeFt,
 *  registration, typeCode]
 */
export type AircraftRow = [
  string,
  string,
  string | null,
  number,
  number,
  number | null,
  number | null,
  number | null,
  number | null,
  string | null,
  0 | 1,
  string,
  number,
  number,
  number | null,
  string | null,
  string | null,
];

export type FeedResponse =
  | {
      source: "opensky";
      /** Seconds since the server received this snapshot from upstream. */
      ageSeconds: number;
      /** True when upstream failed and an older snapshot is being served. */
      stale: boolean;
      /** How long the browser should wait before asking again. */
      nextPollMs: number;
      aircraft: AircraftRow[];
    }
  /** The browser has to collect the world region by region instead. */
  | { source: "adsbfi" };

export interface RegionResponse {
  /** Server time. Responses are cached, so an age would go out of date. */
  fetchedAt: number;
  aircraft: AircraftRow[];
}

export interface Flight {
  /** Which region it was collected in, when the world is loaded in parts. */
  region?: number;
  id: string;
  callsign: string;
  hasCallsign: boolean;
  country: string | null;
  latitude: number;
  longitude: number;
  altitudeFt: number | null;
  geoAltitudeFt: number | null;
  speedKts: number | null;
  verticalRateFpm: number | null;
  heading: number | null;
  squawk: string | null;
  onGround: boolean;
  positionSource: string;
  category: number;
  registration: string | null;
  typeCode: string | null;
  /** Browser timestamp (ms) at which this position was measured. */
  positionAt: number;
}

export interface Airport {
  iata: string | null;
  icao: string;
  name: string;
  city: string;
  latitude: number;
  longitude: number;
}

/** Wire format for one airport: [icao, iata, name, city, latitude, longitude] */
export type AirportRow = [string, string | null, string, string, number, number];

/** Callsign to the airports it visits, in order. */
export type RouteMatches = Record<string, string[]>;

export interface FlightRoute {
  origin: Airport;
  destination: Airport;
  airline: string | null;
  flightNumber: string | null;
}

export interface AircraftInfo {
  registration: string | null;
  type: string | null;
  manufacturer: string | null;
  owner: string | null;
  photo: string | null;
}

export interface TrackPoint {
  /** Unix time in seconds. */
  time: number;
  latitude: number;
  longitude: number;
  altitudeFt: number | null;
}

export interface FlightDetails {
  route: FlightRoute | null;
  aircraft: AircraftInfo | null;
  track: TrackPoint[];
}

export type MapType = "dark" | "satellite" | "light";
export type AltitudeUnit = "ft" | "m";
export type SpeedUnit = "kts" | "km/h" | "mph";

export interface Settings {
  mapType: MapType;
  altitudeUnit: AltitudeUnit;
  speedUnit: SpeedUnit;
  colorByAltitude: boolean;
  showLabels: boolean;
}

export interface Filters {
  minAltitude: number;
  maxAltitude: number;
  maxSpeed: number;
  country: string;
  showGround: boolean;
  emergencyOnly: boolean;
}

/** At these slider ends the filter means "no limit". */
export const ALTITUDE_LIMIT = 45_000;
export const SPEED_LIMIT = 650;

export const DEFAULT_FILTERS: Filters = {
  minAltitude: 0,
  maxAltitude: ALTITUDE_LIMIT,
  maxSpeed: SPEED_LIMIT,
  country: "",
  showGround: false,
  emergencyOnly: false,
};
