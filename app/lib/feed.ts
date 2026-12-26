import type { AircraftRow, FeedResponse, FeedSource, TrackPoint } from "../components/types";
import { fromOpenSky, fromReadsb, fromReadsbTrace, plausibleAltitude } from "./aircraft";

/*
 * Server-side aircraft feed.
 *
 * OpenSky covers the whole world but meters requests by daily credits and does
 * not answer some cloud hosts at all. adsb.lol is open and needs no key, but
 * only answers for a 250 nm circle and allows roughly ten calls a minute. So
 * OpenSky is used whenever it works, and adsb.lol fills in when it does not.
 */

const OPENSKY_API = "https://opensky-network.org/api";
const OPENSKY_TOKEN_URL =
  "https://auth.opensky-network.org/auth/realms/opensky-network/protocol/openid-connect/token";
const MAX_STALE_MS = 3 * 60_000;
const UNREACHABLE_PAUSE_MS = 5 * 60_000;

interface Snapshot {
  aircraft: AircraftRow[];
  fetchedAt: number;
}

class UpstreamError extends Error {
  readonly pauseMs: number;
  constructor(message: string, pauseMs: number) {
    super(message);
    this.pauseMs = pauseMs;
  }
}

let token: { value: string; expiresAt: number } | null = null;
let snapshot: Snapshot | null = null;
let pending: Promise<Snapshot> | null = null;
let openSkyPausedUntil = 0;
let creditsLeft: number | null = null;

/** Spread the remaining daily credits out instead of running dry. */
function snapshotLifetime() {
  if (creditsLeft == null || creditsLeft > 1_000) return 20_000;
  if (creditsLeft > 200) return 45_000;
  return 120_000;
}

async function authorization(): Promise<Record<string, string>> {
  const id = process.env.OPENSKY_CLIENT_ID;
  const secret = process.env.OPENSKY_CLIENT_SECRET;
  if (!id || !secret) return {}; // Anonymous access works, with fewer credits.
  if (!token || token.expiresAt < Date.now() + 30_000) {
    const response = await fetch(OPENSKY_TOKEN_URL, {
      method: "POST",
      body: new URLSearchParams({
        grant_type: "client_credentials",
        client_id: id,
        client_secret: secret,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) {
      console.warn(`OpenSky sign-in failed (${response.status}); continuing anonymously.`);
      return {};
    }
    const data = (await response.json()) as { access_token: string; expires_in?: number };
    token = {
      value: data.access_token,
      expiresAt: Date.now() + (data.expires_in ?? 300) * 1000,
    };
  }
  return { Authorization: `Bearer ${token.value}` };
}

async function openSky(path: string): Promise<Response> {
  const response = await fetch(`${OPENSKY_API}${path}`, {
    headers: await authorization(),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (response.status === 401) token = null;
  return response;
}

async function fetchOpenSkySnapshot(): Promise<Snapshot> {
  // `extended=1` is what makes OpenSky include the aircraft category.
  const response = await openSky("/states/all?extended=1");
  const remaining = response.headers.get("x-rate-limit-remaining");
  if (remaining != null) creditsLeft = Number(remaining);
  if (!response.ok) {
    const retry = Number(response.headers.get("x-rate-limit-retry-after-seconds"));
    throw new UpstreamError(
      `OpenSky answered ${response.status}`,
      response.status === 429 ? Math.min(retry || 300, 3_600) * 1000 : 30_000,
    );
  }
  const data = (await response.json()) as { time: number; states: unknown[] | null };
  const aircraft = (data.states ?? [])
    .map((state) => fromOpenSky(state, data.time))
    .filter((row) => row !== null);
  if (aircraft.length === 0) throw new UpstreamError("OpenSky sent no aircraft", 30_000);
  return { aircraft, fetchedAt: Date.now() };
}

function isOpenSkyAvailable() {
  return Date.now() >= openSkyPausedUntil;
}

async function refreshOpenSky(): Promise<Snapshot | null> {
  if (!isOpenSkyAvailable()) return null;
  // Visitors arriving together share a single upstream request.
  pending ??= fetchOpenSkySnapshot().finally(() => {
    pending = null;
  });
  try {
    snapshot = await pending;
    return snapshot;
  } catch (error) {
    const pause = error instanceof UpstreamError ? error.pauseMs : UNREACHABLE_PAUSE_MS;
    openSkyPausedUntil = Date.now() + pause;
    console.warn(`OpenSky unavailable, pausing ${Math.round(pause / 1000)}s:`, String(error));
    return null;
  }
}

/* ---------------------------------------------------------------- adsb.lol */

const HUBS: [lat: number, lon: number][] = [
  [50, 5],
  [40, -75],
  [34, -117],
  [25, 55],
  [22, 113],
  [-33, 150],
];
const HUB_LIFETIME_MS = 3 * 60_000;
const VIEW_LIFETIME_MS = 25_000;
const CALLS_PER_MINUTE = 10;
/** Hubs may not use these, so there is always room for the area in view. */
const CALLS_KEPT_FOR_VIEWS = 4;
const MAX_CELLS = 24;

const cells = new Map<string, Snapshot>();
const pendingCells = new Map<string, Promise<void>>();
let recentCalls: number[] = [];
let adsbLolPausedUntil = 0;

/** One rate-limited adsb.lol call; null when the allowance is used up. */
async function adsbLol(path: string, callLimit: number): Promise<unknown> {
  const now = Date.now();
  recentCalls = recentCalls.filter((time) => now - time < 60_000);
  if (now < adsbLolPausedUntil || recentCalls.length >= callLimit) return null;
  recentCalls.push(now);
  const response = await fetch(`https://api.adsb.lol${path}`, {
    cache: "no-store",
    signal: AbortSignal.timeout(8_000),
  });
  if (response.status === 429) {
    const retry = Number(response.headers.get("retry-after")) || 60;
    adsbLolPausedUntil = Date.now() + Math.min(retry, 300) * 1000;
  }
  if (!response.ok) throw new Error(`adsb.lol answered ${response.status}`);
  return response.json();
}

async function refreshCell(lat: number, lon: number, lifetime: number, callLimit: number) {
  const key = `${lat},${lon}`;
  const cached = cells.get(key);
  if (cached && Date.now() - cached.fetchedAt < lifetime) return;
  const running = pendingCells.get(key);
  if (running) return running;

  const task = (async () => {
    try {
      const data = (await adsbLol(`/v2/lat/${lat}/lon/${lon}/dist/250`, callLimit)) as {
        ac?: unknown[];
      } | null;
      if (!data) return;
      cells.delete(key);
      cells.set(key, {
        aircraft: (data.ac ?? []).map(fromReadsb).filter((row) => row !== null),
        fetchedAt: Date.now(),
      });
      if (cells.size > MAX_CELLS) cells.delete(cells.keys().next().value!);
    } catch (error) {
      console.warn("adsb.lol request failed:", String(error));
    } finally {
      pendingCells.delete(key);
    }
  })();
  pendingCells.set(key, task);
  return task;
}

async function adsbLolSnapshot(view: View | null): Promise<Snapshot | null> {
  // The area being looked at goes first so it is never the one rate-limited.
  const jobs: (Promise<void> | void)[] = [];
  if (view && view.zoom >= 5) {
    jobs.push(
      refreshCell(Math.round(view.lat), Math.round(view.lon), VIEW_LIFETIME_MS, CALLS_PER_MINUTE),
    );
  }
  for (const [lat, lon] of HUBS) {
    jobs.push(
      refreshCell(lat, lon, HUB_LIFETIME_MS, CALLS_PER_MINUTE - CALLS_KEPT_FOR_VIEWS),
    );
  }
  await Promise.all(jobs);

  const now = Date.now();
  const merged = new Map<string, AircraftRow>();
  for (const cell of cells.values()) {
    const cellAge = Math.round((now - cell.fetchedAt) / 1000);
    if (cellAge > 300) continue;
    for (const row of cell.aircraft) {
      const age = row[13] + cellAge;
      const known = merged.get(row[0]);
      if (known && known[13] <= age) continue;
      const aged = [...row] as AircraftRow;
      aged[13] = age;
      merged.set(row[0], aged);
    }
  }
  return merged.size ? { aircraft: [...merged.values()], fetchedAt: now } : null;
}

/* ------------------------------------------------------------- public API */

export interface View {
  lat: number;
  lon: number;
  zoom: number;
}

function respond(
  data: Snapshot,
  source: FeedSource,
  stale: boolean,
  nextPollMs: number,
): FeedResponse {
  return {
    source,
    stale,
    nextPollMs,
    ageSeconds: Math.round((Date.now() - data.fetchedAt) / 1000),
    aircraft: data.aircraft,
  };
}

export async function getFeed(view: View | null): Promise<FeedResponse | null> {
  const lifetime = snapshotLifetime();
  const age = snapshot ? Date.now() - snapshot.fetchedAt : Infinity;
  if (snapshot && age < lifetime) {
    return respond(snapshot, "opensky", false, Math.max(3_000, lifetime - age + 500));
  }
  const fresh = await refreshOpenSky();
  if (fresh) return respond(fresh, "opensky", false, snapshotLifetime() + 500);
  if (snapshot && Date.now() - snapshot.fetchedAt < MAX_STALE_MS) {
    return respond(snapshot, "opensky", true, 20_000);
  }
  const fallback = await adsbLolSnapshot(view);
  return fallback && respond(fallback, "adsblol", false, 30_000);
}

async function openSkyTrack(icao: string): Promise<TrackPoint[]> {
  let response: Response;
  try {
    response = await openSky(`/tracks/all?icao24=${icao}&time=0`);
  } catch (error) {
    openSkyPausedUntil = Date.now() + UNREACHABLE_PAUSE_MS;
    throw error;
  }
  if (!response.ok) return [];
  const data = (await response.json()) as { path?: unknown[] };
  const points: TrackPoint[] = [];
  for (const entry of data.path ?? []) {
    if (!Array.isArray(entry)) continue;
    const [time, latitude, longitude, altitude] = entry;
    if (typeof latitude !== "number" || typeof longitude !== "number") continue;
    points.push({
      time,
      latitude,
      longitude,
      altitudeFt: plausibleAltitude(altitude, 3.28084),
    });
  }
  return points;
}

/** The path flown so far, from whichever source is in use. May be empty. */
export async function getTrack(icao: string): Promise<TrackPoint[]> {
  // Use the same source as the map, so the first click never waits on OpenSky.
  if (snapshot && isOpenSkyAvailable()) return openSkyTrack(icao);
  const trace = await adsbLol(`/1/trace/full/${icao}`, CALLS_PER_MINUTE);
  // Throwing keeps the route from caching "no track" while calls are used up.
  if (trace === null) throw new Error("adsb.lol call allowance is used up");
  return fromReadsbTrace(trace);
}
