import L from "leaflet";

const RADAR_INDEX = "https://api.rainviewer.com/public/weather-maps.json";
const RADAR_REFRESH_MS = 5 * 60_000;

/** Shows the latest rain radar and keeps it fresh; call the result to remove it. */
export function addRainRadar(map: L.Map, onStatus: (status: string | null) => void) {
  const controller = new AbortController();
  let layer: L.TileLayer | null = null;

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
      const next = L.tileLayer(`${index.host}${latest.path}/256/{z}/{x}/{y}/2/1_1.png`, {
        opacity: 0.6,
        maxNativeZoom: 7,
        maxZoom: 16,
        pane: "rain",
        attribution: 'Radar: <a href="https://www.rainviewer.com">RainViewer</a>',
      }).addTo(map);
      layer?.remove();
      layer = next;
      const time = new Date(latest.time * 1000).toISOString().slice(11, 16);
      onStatus(`Rain radar from ${time} UTC`);
    } catch {
      if (!controller.signal.aborted && !layer) {
        onStatus("Rain radar is unavailable right now");
      }
    }
  }
  void load();
  const timer = setInterval(load, RADAR_REFRESH_MS);
  return () => {
    controller.abort();
    clearInterval(timer);
    layer?.remove();
    onStatus(null);
  };
}
