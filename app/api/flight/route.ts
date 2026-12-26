import type { NextRequest } from "next/server";
import type { FlightDetails } from "../../components/types";
import { getTrack } from "../../lib/feed";
import { getAircraftInfo, getRoute } from "../../lib/registry";

const REGISTRY_LIFETIME_MS = 6 * 60 * 60_000;
const TRACK_LIFETIME_MS = 60_000;
const MAX_ENTRIES = 500;

const cache = new Map<string, { value: unknown; expiresAt: number }>();

/** Caches successful lookups, including "not found". Failures are retried. */
async function cached<T>(key: string, lifetime: number, load: () => Promise<T>, fallback: T) {
  const hit = cache.get(key);
  if (hit && hit.expiresAt > Date.now()) return hit.value as T;
  try {
    const value = await load();
    cache.delete(key);
    cache.set(key, { value, expiresAt: Date.now() + lifetime });
    if (cache.size > MAX_ENTRIES) cache.delete(cache.keys().next().value!);
    return value;
  } catch (error) {
    console.warn(`Lookup failed for ${key}:`, String(error));
    return fallback;
  }
}

export async function GET(request: NextRequest) {
  const icao = request.nextUrl.searchParams.get("icao")?.toLowerCase() ?? "";
  const callsign = request.nextUrl.searchParams.get("callsign")?.toUpperCase() ?? "";
  if (!/^[0-9a-f]{6}$/.test(icao)) {
    return Response.json({ error: "icao must be a 6-digit hex address." }, { status: 400 });
  }
  if (callsign && !/^[A-Z0-9]{2,8}$/.test(callsign)) {
    return Response.json({ error: "callsign is not valid." }, { status: 400 });
  }

  const [track, aircraft, route] = await Promise.all([
    cached(`track:${icao}`, TRACK_LIFETIME_MS, () => getTrack(icao), []),
    cached(`aircraft:${icao}`, REGISTRY_LIFETIME_MS, () => getAircraftInfo(icao), null),
    callsign
      ? cached(`route:${callsign}`, REGISTRY_LIFETIME_MS, () => getRoute(callsign), null)
      : null,
  ]);
  const details: FlightDetails = { track, aircraft, route };
  return Response.json(details, { headers: { "Cache-Control": "no-store" } });
}
