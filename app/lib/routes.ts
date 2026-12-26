import { gunzipSync } from "node:zlib";
import type { AirportRow, RouteMatches } from "../components/types.ts";

/*
 * Every callsign's usual route, from Virtual Radar Server's public domain data
 * (github.com/vradarserver/standing-data), which adsb.lol packs into one file.
 */

const DATA = "https://vrs-standing-data.adsb.lol";
const LIFETIME_MS = 24 * 60 * 60_000;

interface RouteBook {
  /** One "UAE59,OMDB-EDDH" per line; an object per route would take far more memory. */
  routes: string;
  airports: AirportRow[];
}

async function download(name: string) {
  const response = await fetch(`${DATA}/${name}.csv.gz`, {
    cache: "no-store",
    signal: AbortSignal.timeout(45_000),
  });
  if (!response.ok) throw new Error(`${name} answered ${response.status}`);
  return gunzipSync(Buffer.from(await response.arrayBuffer())).toString("utf8");
}

/** Keeps the callsign (first column) and the airports (last column). */
export function compactRoutes(csv: string) {
  return csv
    .slice(csv.indexOf("\n") + 1)
    .replace(/^([^,\r\n]+),[^\r\n]*,([^,\r\n]+)\r?$/gm, "$1,$2")
    .trimEnd();
}

/** Airports that at least one route uses, busiest first. */
export function parseAirports(csv: string, routes: string): AirportRow[] {
  const used = new Map<string, number>();
  for (const [stops] of routes.matchAll(/[^,\n]+$/gm)) {
    for (const code of stops.split("-")) used.set(code, (used.get(code) ?? 0) + 1);
  }
  const airports: AirportRow[] = [];
  for (const line of csv.split(/\r?\n/).slice(1)) {
    const cells = [...line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map(
      (cell) => cell[1]?.replaceAll('""', '"') ?? cell[2],
    );
    const [code, name, , iata, city, , latitude, longitude] = cells;
    if (!used.has(code) || !latitude || !longitude) continue;
    airports.push([code, iata || null, name, city || name, Number(latitude), Number(longitude)]);
  }
  return airports.sort((a, b) => used.get(b[0])! - used.get(a[0])!);
}

/**
 * Callsigns that visit `from` and later `to`. Leave one out to get everything
 * leaving, or everything arriving at, the other.
 */
export function findRoutes(routes: string, from: string | null, to: string | null): RouteMatches {
  const matches: RouteMatches = {};
  const needle = from ?? to;
  if (!needle) return matches;
  for (let at = routes.indexOf(needle); at !== -1; at = routes.indexOf(needle, at)) {
    const start = routes.lastIndexOf("\n", at) + 1;
    const end = routes.indexOf("\n", at);
    const line = routes.slice(start, end === -1 ? undefined : end);
    at = start + line.length;
    const [callsign, stops] = line.split(",");
    const codes = stops.split("-");
    const origin = from === null ? 0 : codes.indexOf(from);
    const destination = to === null ? codes.length - 1 : codes.lastIndexOf(to);
    if (origin !== -1 && destination > origin) matches[callsign] = codes;
  }
  return matches;
}

let book: { value: Promise<RouteBook>; expiresAt: number } | null = null;

async function load(): Promise<RouteBook> {
  const [routesCsv, airportsCsv] = await Promise.all([download("routes"), download("airports")]);
  const routes = compactRoutes(routesCsv);
  return { routes, airports: parseAirports(airportsCsv, routes) };
}

/** Downloaded once a day per server, and shared by requests that overlap. */
export function getRouteBook() {
  if (!book || book.expiresAt < Date.now()) {
    const value = load();
    const entry = { value, expiresAt: Date.now() + LIFETIME_MS };
    book = entry;
    value.catch(() => {
      if (book === entry) book = null;
    });
  }
  return book.value;
}
