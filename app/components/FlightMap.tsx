"use client";

import L from "leaflet";
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { mapPalette } from "../lib/altitudeScale";
import type { LatLng } from "../lib/geo";
import { AircraftCanvas, type RouteOverlay } from "./AircraftCanvas";
import { tintedTiles } from "./tintedTiles";
import type { Flight, MapType, Settings } from "./types";

const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services";
const ESRI_CREDIT = 'Map &copy; <a href="https://www.esri.com">Esri</a>';

const GREY = `${ESRI}/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}`;

const BASE_LAYERS: Record<MapType, { base: (options: L.GridLayerOptions) => L.GridLayer; labels: string }> = {
  light: {
    base: (options) => tintedTiles(GREY, "day", options),
    labels: `${ESRI}/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}`,
  },
  dark: {
    base: (options) => tintedTiles(GREY, "night", options),
    labels: `${ESRI}/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}`,
  },
  satellite: {
    base: (options) => L.tileLayer(`${ESRI}/World_Imagery/MapServer/tile/{z}/{y}/{x}`, options),
    labels: `${ESRI}/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}`,
  },
};

const RADAR_INDEX = "https://api.rainviewer.com/public/weather-maps.json";
const RADAR_REFRESH_MS = 5 * 60_000;

export interface ViewState {
  center: { lat: number; lon: number };
  zoom: number;
  bounds: { south: number; north: number; west: number; east: number };
}

export interface FlightMapHandle {
  zoomIn(): void;
  zoomOut(): void;
  goTo(center: LatLng, zoom: number): void;
  focusFlight(flight: Flight): void;
  /** Fits both places on screen. */
  showBoth(a: LatLng, b: LatLng): void;
}

interface FlightMapProps {
  ref: Ref<FlightMapHandle>;
  flights: Flight[];
  selectedId: string | null;
  overlay: RouteOverlay | null;
  settings: Settings;
  showWeather: boolean;
  following: boolean;
  onSelect: (id: string | null) => void;
  onViewChange: (view: ViewState) => void;
  onFollowEnd: () => void;
  onWeatherStatus: (status: string | null) => void;
}

/** Longitude of the world copy closest to what is on screen now. */
function nearestCopy(map: L.Map, lon: number) {
  return lon + 360 * Math.round((map.getCenter().lng - lon) / 360);
}

/** The part of the map the flight card leaves free. */
function clearArea(map: L.Map) {
  const { x, y } = map.getSize();
  const area = x < 768 ? { left: 0, bottom: 270 } : { left: 416, bottom: 0 };
  return { ...area, center: L.point((area.left + x) / 2, (y - area.bottom) / 2) };
}

/** Where the map has to be centred for a place to appear in the clear area. */
function centerFor(map: L.Map, position: LatLng, zoom: number) {
  const shift = map.getSize().divideBy(2).subtract(clearArea(map).center);
  return map.unproject(map.project(position, zoom).add(shift), zoom);
}

export default function FlightMap({
  ref,
  flights,
  selectedId,
  overlay,
  settings,
  showWeather,
  following,
  onSelect,
  onViewChange,
  onFollowEnd,
  onWeatherStatus,
}: FlightMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const flyingRef = useRef(false);
  const [instance, setInstance] = useState<{ map: L.Map; aircraft: AircraftCanvas } | null>(null);
  const { mapType, colorByAltitude, showLabels } = settings;

  const handlers = useRef({ onSelect, onViewChange, onFollowEnd, onWeatherStatus });
  useEffect(() => {
    handlers.current = { onSelect, onViewChange, onFollowEnd, onWeatherStatus };
  });

  useEffect(() => {
    const map = L.map(containerRef.current!, {
      center: [35, 15],
      zoom: window.innerWidth < 768 ? 2 : 3,
      minZoom: 2,
      maxZoom: 16,
      zoomControl: false,
      attributionControl: false,
      // With fading on, Leaflet can leave old, blurry tiles behind after flyTo().
      fadeAnimation: false,
      worldCopyJump: true,
      maxBounds: [
        [-85, -Infinity],
        [85, Infinity],
      ],
      maxBoundsViscosity: 1,
    });
    L.control
      .attribution({ position: "bottomright", prefix: false })
      .addAttribution(
        'Flights: <a href="https://opensky-network.org">OpenSky Network</a>, <a href="https://adsb.fi">adsb.fi</a>, <a href="https://adsb.lol">adsb.lol</a>, <a href="https://www.adsbdb.com">adsbdb</a>',
      )
      .addTo(map);
    const aircraft = new AircraftCanvas(map, canvasRef.current!);

    const reportView = () => {
      const center = map.getCenter().wrap();
      const bounds = map.getBounds();
      handlers.current.onViewChange({
        center: { lat: center.lat, lon: center.lng },
        zoom: map.getZoom(),
        bounds: {
          south: bounds.getSouth(),
          north: bounds.getNorth(),
          west: bounds.getWest(),
          east: bounds.getEast(),
        },
      });
    };
    // Following an aircraft moves the map constantly; report at a calm pace.
    let viewTimer: ReturnType<typeof setTimeout> | undefined;
    map.on("moveend resize", () => {
      viewTimer ??= setTimeout(() => {
        viewTimer = undefined;
        reportView();
      }, 300);
    });
    reportView();

    const reach = (event: L.LeafletMouseEvent) =>
      (event.originalEvent as PointerEvent).pointerType === "touch" ? 26 : 16;
    map.on("mousemove", (event) => {
      const id = aircraft.hitTest(event.containerPoint.x, event.containerPoint.y, 14);
      aircraft.setHovered(id);
      map.getContainer().style.cursor = id ? "pointer" : "";
    });
    map.on("mouseout", () => aircraft.setHovered(null));
    map.on("click", (event) => {
      handlers.current.onSelect(
        aircraft.hitTest(event.containerPoint.x, event.containerPoint.y, reach(event)),
      );
    });
    map.on("dragstart", () => handlers.current.onFollowEnd());

    // Rain gets its own pane so the chart tint does not change its colours.
    map.createPane("rain").style.zIndex = "250";

    map.on("zoomend dragstart", () => (flyingRef.current = false));
    const observer = new ResizeObserver(() => map.invalidateSize({ pan: false }));
    observer.observe(containerRef.current!);
    setInstance({ map, aircraft });

    return () => {
      clearTimeout(viewTimer);
      observer.disconnect();
      aircraft.destroy();
      map.remove();
    };
  }, []);

  useEffect(() => {
    if (!instance) return;
    const { base, labels } = BASE_LAYERS[mapType];
    const options = { maxZoom: 16, maxNativeZoom: 16, attribution: ESRI_CREDIT };
    const layers = [base({ ...options, zIndex: 1 }), L.tileLayer(labels, { ...options, zIndex: 2 })];
    layers.forEach((layer) => layer.addTo(instance.map));
    return () => layers.forEach((layer) => layer.remove());
  }, [instance, mapType]);

  useEffect(() => {
    if (!instance || !showWeather) return;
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
        }).addTo(instance!.map);
        layer?.remove();
        layer = next;
        const time = new Date(latest.time * 1000).toISOString().slice(11, 16);
        handlers.current.onWeatherStatus(`Rain radar from ${time} UTC`);
      } catch {
        if (!controller.signal.aborted && !layer) {
          handlers.current.onWeatherStatus("Rain radar is unavailable right now");
        }
      }
    }
    void load();
    const timer = setInterval(load, RADAR_REFRESH_MS);
    return () => {
      controller.abort();
      clearInterval(timer);
      layer?.remove();
      handlers.current.onWeatherStatus(null);
    };
  }, [instance, showWeather]);

  useEffect(() => instance?.aircraft.setFlights(flights), [instance, flights]);
  useEffect(() => instance?.aircraft.setOverlay(overlay), [instance, overlay]);
  useEffect(
    () =>
      instance?.aircraft.setOptions({
        selectedId,
        colorByAltitude,
        showLabels,
        palette: mapPalette(mapType),
      }),
    [instance, selectedId, colorByAltitude, showLabels, mapType],
  );

  // A flight picked on the map may be where its card opens; move it clear.
  useEffect(() => {
    if (!instance || !selectedId || flyingRef.current) return;
    const { map, aircraft } = instance;
    const position = aircraft.selectedPosition();
    if (!position) return;
    const { left, bottom } = clearArea(map);
    map.panInside([position[0], nearestCopy(map, position[1])], {
      paddingTopLeft: [left + 50, 90],
      paddingBottomRight: [80, bottom + 60],
    });
  }, [instance, selectedId]);

  useEffect(() => {
    if (!instance || !following) return;
    const { map, aircraft } = instance;
    let zooming = false;
    const zoomStart = () => (zooming = true);
    const zoomEnd = () => (zooming = false);
    map.on("zoomstart", zoomStart);
    map.on("zoomend", zoomEnd);
    aircraft.onSelectedMove(([lat, lon]) => {
      if (zooming) return;
      const target = map.latLngToContainerPoint([lat, nearestCopy(map, lon)]);
      const offset = target.subtract(clearArea(map).center);
      if (Math.abs(offset.x) >= 1 || Math.abs(offset.y) >= 1) {
        map.panBy(offset, { animate: false });
      }
    });
    return () => {
      aircraft.onSelectedMove(null);
      map.off("zoomstart", zoomStart);
      map.off("zoomend", zoomEnd);
    };
  }, [instance, following]);

  useImperativeHandle(ref, () => {
    const animate = !matchMedia("(prefers-reduced-motion: reduce)").matches;
    return {
      zoomIn: () => instance?.map.zoomIn(),
      zoomOut: () => instance?.map.zoomOut(),
      goTo(center, zoom) {
        flyingRef.current = animate;
        instance?.map.flyTo(center, zoom, { animate, duration: 1 });
      },
      showBoth(a, b) {
        if (!instance) return;
        flyingRef.current = animate;
        const lon = b[1] + 360 * Math.round((a[1] - b[1]) / 360);
        instance.map.flyToBounds([a, [b[0], lon]], {
          paddingTopLeft: [clearArea(instance.map).left + 60, 100],
          paddingBottomRight: [90, 60],
          maxZoom: 9,
          animate,
          duration: 1,
        });
      },
      focusFlight(flight) {
        if (!instance) return;
        const { map, aircraft } = instance;
        const [lat, lon] = aircraft.positionOf(flight);
        const zoom = Math.max(map.getZoom(), 7);
        flyingRef.current = animate;
        map.flyTo(centerFor(map, [lat, nearestCopy(map, lon)], zoom), zoom, { animate, duration: 0.9 });
      },
    };
  }, [instance]);

  return (
    <div className="absolute inset-0 isolate overflow-hidden">
      <div ref={containerRef} className="absolute! inset-0" />
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute left-0 top-0 z-[450] origin-top-left"
      />
    </div>
  );
}
