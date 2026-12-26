import L from "leaflet";
import type { LatLng } from "../../lib/geo";

/** Longitude of the world copy closest to what is on screen now. */
export function nearestCopy(map: L.Map, lon: number) {
  return lon + 360 * Math.round((map.getCenter().lng - lon) / 360);
}

/** The part of the map the flight card leaves free. */
export function clearArea(map: L.Map) {
  const { x, y } = map.getSize();
  const area = x < 768 ? { left: 0, bottom: 270 } : { left: 416, bottom: 0 };
  return { ...area, center: L.point((area.left + x) / 2, (y - area.bottom) / 2) };
}

/** Where the map has to be centred for a place to appear in the clear area. */
export function centerFor(map: L.Map, position: LatLng, zoom: number) {
  const shift = map.getSize().divideBy(2).subtract(clearArea(map).center);
  return map.unproject(map.project(position, zoom).add(shift), zoom);
}
