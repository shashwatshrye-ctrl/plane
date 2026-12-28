import type { FlyToOptions, Map as MapLibreMap } from "maplibre-gl";
import type { LatLng } from "../../lib/geo";
import type { AircraftLayer } from "./AircraftLayer";

const JOIN_MS = 600;

/**
 * The camera while one aircraft is shown alone. It either rests on a view, such
 * as the whole route, or chases the aircraft until the map is dragged.
 */
export function soloCamera(
  map: MapLibreMap,
  aircraft: AircraftLayer,
  onChasing: (chasing: boolean) => void,
) {
  const zooms = [map.scrollZoom, map.touchZoomRotate];
  let chasing = false;
  let onArrival: (() => void) | null = null;

  function zoomAround(center: boolean) {
    for (const zoom of zooms) {
      zoom.disable();
      zoom.enable(center ? { around: "center" } : undefined);
    }
  }

  function setChasing(next: boolean) {
    chasing = next;
    onChasing(next);
  }

  function letGo() {
    if (!chasing) return;
    aircraft.onSelectedMove(null);
    zoomAround(false);
    setChasing(false);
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
      const behind = ((((center.lng - lon + 180) % 360) + 360) % 360) - 180;
      joined ??= { at: performance.now(), behind: [center.lat - lat, behind] };
      const share = Math.max(0, 1 - (performance.now() - joined.at) / JOIN_MS) ** 2;
      map.setCenter([lon + joined.behind[1] * share, lat + joined.behind[0] * share]);
    });
  }

  function fly(options: FlyToOptions, chase: boolean) {
    if (onArrival) map.off("moveend", onArrival);
    aircraft.onSelectedMove(null);
    setChasing(chase);
    // Any input would cut the flight short and leave the camera halfway.
    map.dragPan.disable();
    for (const zoom of zooms) zoom.disable();
    map.flyTo(options);
    onArrival = () => {
      onArrival = null;
      map.dragPan.enable();
      zoomAround(chase);
      if (chase) join();
    };
    if (map.isMoving()) map.once("moveend", onArrival);
    else onArrival();
  }

  // The second click on the aircraft must not zoom the map.
  map.doubleClickZoom.disable();
  map.on("dragstart", letGo);

  return {
    /** Goes to a view and stays there. */
    rest: (options: FlyToOptions) => fly(options, false),
    /** Goes to the aircraft and moves along with it. */
    chase: (options: FlyToOptions) => fly(options, true),
    release() {
      if (onArrival) map.off("moveend", onArrival);
      map.off("dragstart", letGo);
      aircraft.onSelectedMove(null);
      map.dragPan.enable();
      map.doubleClickZoom.enable();
      zoomAround(false);
      setChasing(false);
    },
  };
}
