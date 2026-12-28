import type { Map as MapLibreMap } from "maplibre-gl";
import type { LatLng } from "../../lib/geo";
import type { AircraftLayer } from "./AircraftLayer";

const JOIN_MS = 600;

/**
 * Keeps the selected aircraft in the middle once the approach under way is
 * over. Dragging the map lets go of it; `rejoin` picks it up again.
 */
export function followCamera(
  map: MapLibreMap,
  aircraft: AircraftLayer,
  onAdrift: (adrift: boolean) => void,
) {
  const zooms = [map.scrollZoom, map.touchZoomRotate];

  function zoomAround(center: boolean) {
    for (const zoom of zooms) {
      zoom.disable();
      zoom.enable(center ? { around: "center" } : undefined);
    }
  }

  function join() {
    // Ease out whatever distance there is instead of jumping.
    let joined: { at: number; behind: LatLng } | null = null;
    aircraft.onSelectedMove(([lat, lon]) => {
      if (map.isMoving()) {
        joined = null;
        return;
      }
      const center = map.getCenter();
      joined ??= { at: performance.now(), behind: [center.lat - lat, center.lng - lon] };
      const share = Math.max(0, 1 - (performance.now() - joined.at) / JOIN_MS) ** 2;
      map.setCenter([lon + joined.behind[1] * share, lat + joined.behind[0] * share]);
    });
  }

  function onArrival() {
    map.dragPan.enable();
    zoomAround(true);
    join();
  }

  function letGo() {
    aircraft.onSelectedMove(null);
    zoomAround(false);
    onAdrift(true);
  }

  // Any input would cut the approach short and leave the camera halfway.
  map.dragPan.disable();
  map.doubleClickZoom.disable();
  for (const zoom of zooms) zoom.disable();
  if (map.isMoving()) map.once("moveend", onArrival);
  else onArrival();
  map.on("dragstart", letGo);

  return {
    rejoin() {
      zoomAround(true);
      join();
      onAdrift(false);
    },
    release() {
      map.off("moveend", onArrival);
      map.off("dragstart", letGo);
      aircraft.onSelectedMove(null);
      map.dragPan.enable();
      map.doubleClickZoom.enable();
      zoomAround(false);
      onAdrift(false);
    },
  };
}
