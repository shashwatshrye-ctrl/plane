const EARTH_RADIUS_KM = 6371;
const METERS_PER_DEGREE = 111_320;
const KNOTS_TO_MPS = 0.514444;

const rad = (deg: number) => (deg * Math.PI) / 180;
const deg = (value: number) => (value * 180) / Math.PI;

export type LatLng = [latitude: number, longitude: number];

export function distanceKm([lat1, lon1]: LatLng, [lat2, lon2]: LatLng) {
  const dLat = rad(lat2 - lat1);
  const dLon = rad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** Where an aircraft should be after flying straight on for `seconds`. */
export function deadReckon(
  [lat, lon]: LatLng,
  headingDeg: number,
  speedKts: number,
  seconds: number,
): LatLng {
  const meters = speedKts * KNOTS_TO_MPS * seconds;
  const nextLat = lat + (meters * Math.cos(rad(headingDeg))) / METERS_PER_DEGREE;
  const shrink = Math.max(0.01, Math.cos(rad(lat)));
  const nextLon = lon + (meters * Math.sin(rad(headingDeg))) / (METERS_PER_DEGREE * shrink);
  return [Math.max(-89.9, Math.min(89.9, nextLat)), wrapLongitude(nextLon)];
}

function wrapLongitude(lon: number) {
  return ((((lon + 180) % 360) + 360) % 360) - 180;
}

/** Shifts longitudes so a line never jumps across the whole map at ±180°. */
export function unwrapLine(points: LatLng[]): LatLng[] {
  const out: LatLng[] = [];
  for (const [lat, lon] of points) {
    const previous = out.at(-1);
    if (!previous) {
      out.push([lat, lon]);
      continue;
    }
    out.push([lat, lon + 360 * Math.round((previous[1] - lon) / 360)]);
  }
  return out;
}

/** The point on the globe closest to the average of many. */
export function middleOf(points: LatLng[]): LatLng {
  const sum = [0, 0, 0];
  for (const [lat, lon] of points) {
    sum[0] += Math.cos(rad(lat)) * Math.cos(rad(lon));
    sum[1] += Math.cos(rad(lat)) * Math.sin(rad(lon));
    sum[2] += Math.sin(rad(lat));
  }
  return [deg(Math.atan2(sum[2], Math.hypot(sum[0], sum[1]))), deg(Math.atan2(sum[1], sum[0]))];
}

export function greatCircle(from: LatLng, to: LatLng, steps = 48): LatLng[] {
  const [lat1, lon1, lat2, lon2] = [...from, ...to].map(rad);
  const angle = distanceKm(from, to) / EARTH_RADIUS_KM;
  if (angle < 1e-6) return [from, to];
  const points: LatLng[] = [];
  for (let i = 0; i <= steps; i++) {
    const a = Math.sin((1 - i / steps) * angle) / Math.sin(angle);
    const b = Math.sin((i / steps) * angle) / Math.sin(angle);
    const x = a * Math.cos(lat1) * Math.cos(lon1) + b * Math.cos(lat2) * Math.cos(lon2);
    const y = a * Math.cos(lat1) * Math.sin(lon1) + b * Math.cos(lat2) * Math.sin(lon2);
    const z = a * Math.sin(lat1) + b * Math.sin(lat2);
    points.push([deg(Math.atan2(z, Math.hypot(x, y))), deg(Math.atan2(y, x))]);
  }
  return points;
}

/** Bends long stretches without data (oceans) along the great circle. */
export function fillGaps(points: LatLng[], longerThanKm = 300): LatLng[] {
  return points.flatMap((point, index) => {
    const previous = points[index - 1];
    if (!previous || distanceKm(previous, point) < longerThanKm) return [point];
    return [...greatCircle(previous, point, 24).slice(1, -1), point];
  });
}

interface RouteProgress {
  flownKm: number;
  remainingKm: number;
  fraction: number;
}

/**
 * Progress along a route, or null when the aircraft is nowhere near it.
 * Route databases are keyed by callsign and can be out of date, so a route the
 * aircraft clearly is not flying must not be shown.
 */
export function routeProgress(
  origin: LatLng,
  destination: LatLng,
  position: LatLng,
): RouteProgress | null {
  const direct = distanceKm(origin, destination);
  const flownKm = distanceKm(origin, position);
  const remainingKm = distanceKm(position, destination);
  if (direct < 1 || flownKm + remainingKm > direct * 1.35 + 250) return null;
  return { flownKm, remainingKm, fraction: flownKm / (flownKm + remainingKm) };
}

const COMPASS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];

export function compassPoint(heading: number) {
  return COMPASS[Math.round((((heading % 360) + 360) % 360) / 45) % 8];
}

/** Climb (+) or descent (−) angle over the ground, in degrees. */
export function flightPathAngle(verticalFpm: number | null, speedKts: number | null) {
  if (verticalFpm == null || !speedKts || speedKts < 30) return 0;
  return deg(Math.atan2(verticalFpm * 0.00508, speedKts * KNOTS_TO_MPS));
}

export interface Bounds {
  south: number;
  north: number;
  west: number;
  east: number;
}
