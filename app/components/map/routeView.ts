import { distanceKm, greatCircle, type LatLng } from "../../lib/geo.ts";

/** The map's own limit is -2; no flight on Earth needs that much. */
const MIN_ZOOM = -2;
const MAX_ZOOM = 9.8;
const DEGREE_KM = 111.2;

const rad = (degrees: number) => (degrees * Math.PI) / 180;

export interface RouteView {
  center: LatLng;
  zoom: number;
  pitch: number;
}

/**
 * Where a place appears, in pixels from the middle of the view, or null when
 * it is behind the horizon. The Earth is a ball seen by the map's own camera,
 * which stands 1.5 screen heights away.
 */
export function placeInView([lat, lon]: LatLng, view: RouteView, screenHeight: number) {
  const [centerLat, centerLon] = view.center.map(rad);
  const [phi, turn] = [rad(lat), rad(lon) - centerLon];
  const radius = (512 * 2 ** view.zoom) / (2 * Math.PI) / Math.cos(centerLat);
  const camera = 1.5 * screenHeight;
  const [sin, cos] = [Math.sin(rad(view.pitch)), Math.cos(rad(view.pitch))];
  // The place as seen from the centre: eastwards, northwards and up.
  const east = Math.cos(phi) * Math.sin(turn);
  const north =
    Math.cos(centerLat) * Math.sin(phi) - Math.sin(centerLat) * Math.cos(phi) * Math.cos(turn);
  const up =
    Math.sin(centerLat) * Math.sin(phi) + Math.cos(centerLat) * Math.cos(phi) * Math.cos(turn);
  if (up * (radius + camera * cos) - north * camera * sin <= radius) return null;
  const drop = radius * (up - 1);
  const depth = camera + radius * north * sin - drop * cos;
  return {
    x: (camera * radius * east) / depth,
    y: -(camera * (radius * north * cos + drop * sin)) / depth,
  };
}

/** The closest view that shows both airports and the plane between them. */
export function routeView(
  origin: LatLng,
  destination: LatLng,
  plane: LatLng,
  area: { width: number; height: number; screenHeight: number },
): RouteView {
  const [midLat, midLon] = greatCircle(origin, destination, 2)[1];
  const degrees = distanceKm(origin, destination) / DEGREE_KM;
  const view: RouteView = {
    // Looking straight at a pole would leave no way up.
    center: [Math.max(-72, Math.min(72, midLat)), midLon],
    zoom: MIN_ZOOM,
    // Short trips are seen from the side. Long ones need the globe from above.
    pitch: 50 - 40 * Math.min(1, Math.max(0, (degrees - 8) / 50)),
  };
  const margin = Math.min(64, area.width * 0.15, area.height * 0.15);
  const fits = (zoom: number) =>
    [origin, destination, plane].every((place) => {
      const point = placeInView(place, { ...view, zoom }, area.screenHeight);
      return (
        point !== null &&
        Math.abs(point.x) <= area.width / 2 - margin &&
        Math.abs(point.y) <= area.height / 2 - margin
      );
    });
  let tooClose = MAX_ZOOM;
  if (fits(tooClose)) return { ...view, zoom: tooClose };
  for (let step = 0; step < 20; step++) {
    const middle = (view.zoom + tooClose) / 2;
    if (fits(middle)) view.zoom = middle;
    else tooClose = middle;
  }
  return view;
}
