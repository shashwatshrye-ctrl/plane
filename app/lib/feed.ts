import type { AircraftRow, FeedResponse, RegionResponse, TrackPoint } from "../components/types";
import { fromOpenSky, fromReadsb, fromReadsbTrace, plausibleAltitude } from "./aircraft";
import { REGIONS } from "./regions";

/*
 * Server-side aircraft feed.
 *
 * OpenSky answers for the whole world in one request but does not answer
 * Vercel's servers. adsb.fi does, for one 250 nm circle a second, so there the
 * browser collects the world region by region from CDN-cached responses.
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
  // Asking from Vercel only costs every visitor a ten-second timeout.
  return !process.env.VERCEL && Date.now() >= openSkyPausedUntil;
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

/* ----------------------------------------------------------------- adsb.fi */

/** adsb.fi allows one request a second; the rest is slack for jitter. */
const CIRCLE_SPACING_MS = 1_200;
const REGION_LIFETIME_MS = 45_000;

const regions = new Map<number, RegionResponse>();
const pendingRegions = new Map<number, Promise<RegionResponse | null>>();
let lastCircle: Promise<unknown> = Promise.resolve();
let adsbFiPausedUntil = 0;

/** Registration and type by ICAO address; these practically never change. */
const airframes = new Map<string, [registration: string | null, typeCode: string | null]>();
let nextAirframeRegion: number | null = null;

/** Queues behind every other caller, keeping to one request at a time. */
function fetchCircle(circle: [number, number]): Promise<Snapshot> {
  const turn = lastCircle;
  const spacing = turn.then(() => new Promise((resolve) => setTimeout(resolve, CIRCLE_SPACING_MS)));
  const result = turn.then(() => requestCircle(circle));
  lastCircle = Promise.all([spacing, result.catch(() => {})]);
  return result;
}

async function requestCircle([lat, lon]: [number, number]): Promise<Snapshot> {
  if (Date.now() < adsbFiPausedUntil) throw new Error("adsb.fi is paused");

  const response = await fetch(
    `https://opendata.adsb.fi/api/v3/lat/${lat}/lon/${lon}/dist/250`,
    { cache: "no-store", signal: AbortSignal.timeout(10_000) },
  );
  if (response.status === 429 || response.status === 403) {
    adsbFiPausedUntil = Date.now() + 60_000;
  }
  if (!response.ok) throw new Error(`adsb.fi answered ${response.status}`);
  const data = (await response.json()) as { ac?: unknown[] };
  return {
    aircraft: (data.ac ?? []).map(fromReadsb).filter((row) => row !== null),
    fetchedAt: Date.now(),
  };
}

async function fetchRegion(index: number): Promise<RegionResponse | null> {
  const results = await Promise.allSettled(REGIONS[index].map(fetchCircle));
  const circles = results.flatMap((result) =>
    result.status === "fulfilled" ? [result.value] : [],
  );
  // A partial answer would be cached and leave a hole in the map.
  if (circles.length < results.length) {
    const failure = results.find((result) => result.status === "rejected");
    console.warn(`Region ${index} failed:`, String(failure?.reason));
    return null;
  }
  const fetchedAt = Date.now();
  const merged = new Map<string, AircraftRow>();
  for (const circle of circles) {
    const waited = Math.round((fetchedAt - circle.fetchedAt) / 1000);
    for (const row of circle.aircraft) {
      row[13] += waited;
      const known = merged.get(row[0]);
      if (!known || row[13] < known[13]) merged.set(row[0], row);
    }
  }
  return { fetchedAt, aircraft: [...merged.values()] };
}

/** One group of neighbouring circles, or null when adsb.fi is not answering. */
export async function getRegion(index: number): Promise<RegionResponse | null> {
  const recent = regions.get(index);
  if (recent && Date.now() - recent.fetchedAt < REGION_LIFETIME_MS) return recent;
  let task = pendingRegions.get(index);
  if (!task) {
    task = fetchRegion(index).finally(() => pendingRegions.delete(index));
    pendingRegions.set(index, task);
  }
  const region = await task;
  if (region) {
    regions.set(index, region);
    for (const row of region.aircraft) {
      if (row[15] || row[16]) airframes.set(row[0], [row[15], row[16]]);
    }
  }
  return region;
}

/**
 * OpenSky leaves out registrations and types, so copy them from adsb.fi. The
 * first call asks for the whole world, which takes about two minutes in the
 * background; each later one looks up a single region again.
 */
function addAirframes(aircraft: AircraftRow[]) {
  if (nextAirframeRegion === null) {
    REGIONS.forEach((_, index) => void getRegion(index));
    nextAirframeRegion = 0;
  } else {
    void getRegion(nextAirframeRegion);
    nextAirframeRegion = (nextAirframeRegion + 1) % REGIONS.length;
  }
  copyAirframes(aircraft);
}

function copyAirframes(aircraft: AircraftRow[]) {
  for (const row of aircraft) {
    const known = airframes.get(row[0]);
    if (known) [row[15], row[16]] = known;
  }
}

/* ------------------------------------------------- adsb.lol, for tracks only */

const CALLS_PER_MINUTE = 10;
let recentCalls: number[] = [];
let adsbLolPausedUntil = 0;

/** One rate-limited adsb.lol call; null when the allowance is used up. */
async function adsbLol(path: string): Promise<unknown> {
  const now = Date.now();
  recentCalls = recentCalls.filter((time) => now - time < 60_000);
  if (now < adsbLolPausedUntil || recentCalls.length >= CALLS_PER_MINUTE) return null;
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

/* ------------------------------------------------------------- public API */

function respond(data: Snapshot, stale: boolean, nextPollMs: number): FeedResponse {
  return {
    source: "opensky",
    stale,
    nextPollMs,
    ageSeconds: Math.round((Date.now() - data.fetchedAt) / 1000),
    aircraft: data.aircraft,
  };
}

/** The whole world at once, or a pointer to the regions when that fails. */
export async function getFeed(): Promise<FeedResponse> {
  const lifetime = snapshotLifetime();
  const age = snapshot ? Date.now() - snapshot.fetchedAt : Infinity;
  if (snapshot && age < lifetime) {
    return respond(snapshot, false, Math.max(3_000, lifetime - age + 500));
  }
  const fresh = await refreshOpenSky();
  if (fresh) {
    addAirframes(fresh.aircraft);
    return respond(fresh, false, snapshotLifetime() + 500);
  }
  if (snapshot && Date.now() - snapshot.fetchedAt < MAX_STALE_MS) {
    copyAirframes(snapshot.aircraft);
    return respond(snapshot, true, 20_000);
  }
  return { source: "adsbfi" };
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
  const trace = await adsbLol(`/1/trace/full/${icao}`);
  // Throwing keeps the route from caching "no track" while calls are used up.
  if (trace === null) throw new Error("adsb.lol call allowance is used up");
  return fromReadsbTrace(trace);
}
