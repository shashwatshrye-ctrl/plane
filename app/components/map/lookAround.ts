import type { Map as MapLibreMap } from "maplibre-gl";

/**
 * While the camera flies along, dragging turns it around the aircraft instead
 * of moving the map. Call the result to go back to normal.
 */
export function lookAround(map: MapLibreMap) {
  const surface = map.getCanvasContainer();
  const pointers = new Map<number, { x: number; y: number }>();

  function onDown(event: PointerEvent) {
    if (event.button === 0) pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  }
  function onMove(event: PointerEvent) {
    const last = pointers.get(event.pointerId);
    if (!last) return;
    // Two fingers are a pinch, which the map handles itself.
    if (pointers.size === 1) {
      map.jumpTo({
        bearing: map.getBearing() + (event.clientX - last.x) * 0.35,
        pitch: Math.min(75, Math.max(0, map.getPitch() - (event.clientY - last.y) * 0.25)),
      });
    }
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  }
  function onUp(event: PointerEvent) {
    pointers.delete(event.pointerId);
  }

  map.dragPan.disable();
  map.scrollZoom.disable();
  map.scrollZoom.enable({ around: "center" });
  map.touchZoomRotate.disable();
  map.touchZoomRotate.enable({ around: "center" });
  surface.style.touchAction = "none";
  surface.addEventListener("pointerdown", onDown);
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", onUp);

  return () => {
    map.dragPan.enable();
    map.scrollZoom.disable();
    map.scrollZoom.enable();
    map.touchZoomRotate.disable();
    map.touchZoomRotate.enable();
    surface.style.touchAction = "";
    surface.removeEventListener("pointerdown", onDown);
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("pointercancel", onUp);
  };
}
