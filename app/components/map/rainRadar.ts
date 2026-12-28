import type { Map as MapLibreMap } from "maplibre-gl";
import { FIRST_LINE_LAYER } from "./mapStyle";

const RADAR_INDEX = "https://api.rainviewer.com/public/weather-maps.json";
const RADAR_REFRESH_MS = 5 * 60_000;
const ID = "rain";

/** Shows the latest rain radar and keeps it fresh; call the result to remove it. */
export function addRainRadar(map: MapLibreMap, onStatus: (status: string | null) => void) {
  const controller = new AbortController();
  let shown = false;

  function remove() {
    if (map.getLayer(ID)) map.removeLayer(ID);
    if (map.getSource(ID)) map.removeSource(ID);
  }

  async function load() {
    try {
      const response = await fetch(RADAR_INDEX, { signal: controller.signal });
      if (!response.ok) throw new Error(`Radar answered ${response.status}`);
      const index = (await response.json()) as {
        host: string;
        radar: { past: { time: number; path: string }[] };
      };
      const latest = index.radar.past.at(-1);
      if (!latest) throw new Error("No radar frames");
      if (controller.signal.aborted) return;
      remove();
      map.addSource(ID, {
        type: "raster",
        tiles: [`${index.host}${latest.path}/256/{z}/{x}/{y}/2/1_1.png`],
        tileSize: 256,
        maxzoom: 7,
        attribution: 'Radar: <a href="https://www.rainviewer.com">RainViewer</a>',
      });
      map.addLayer(
        { id: ID, type: "raster", source: ID, paint: { "raster-opacity": 0.6 } },
        FIRST_LINE_LAYER,
      );
      shown = true;
      const time = new Date(latest.time * 1000).toISOString().slice(11, 16);
      onStatus(`Rain radar from ${time} UTC`);
    } catch {
      if (!controller.signal.aborted && !shown) onStatus("Rain radar is unavailable right now");
    }
  }
  void load();
  const timer = setInterval(load, RADAR_REFRESH_MS);
  return () => {
    controller.abort();
    clearInterval(timer);
    // The map itself may already be gone when the page closes.
    if (map.style) remove();
    onStatus(null);
  };
}
