"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { AttributionControl, Map as MapLibreMap, setWorkerUrl, type CameraOptions, type MapMouseEvent } from "maplibre-gl";
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import type { Bounds, LatLng } from "../../lib/geo";
import type { RouteOverlay } from "../../lib/routeOverlay";
import type { Flight, Settings } from "../../lib/types";
import { AircraftLayer } from "./AircraftLayer";
import { Icon } from "../ui/Icon";
import { followCamera } from "./followCamera";
import GlobeOutline from "./GlobeOutline";
import { GROUND_LAYERS, mapStyle, SATELLITE_LAYER } from "./mapStyle";
import { addRainRadar } from "./rainRadar";

setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).href);

/** Low zoom levels tilt less, or half the screen would be empty sky. */
const tiltFor = (zoom: number) => Math.min(60, 38 + zoom * 3);

export interface ViewState {
  center: { lat: number; lon: number };
  zoom: number;
  bounds: Bounds;
}

export interface CameraAngle {
  bearing: number;
  tilted: boolean;
}

export type Cover = "panel" | "card" | null;

export interface FlightMapHandle {
  zoomIn(): void;
  zoomOut(): void;
  faceNorth(): void;
  toggleTilt(): void;
  goTo(center: LatLng, zoom: number): void;
  /** Back to the whole globe, sized to the screen. */
  showWorld(): void;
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
  /** Shows the selected flight alone, with the camera flying along. */
  following: boolean;
  /** What lies over the map: a list, or the small flight card. */
  covered: Cover;
  onSelect: (id: string | null) => void;
  onViewChange: (view: ViewState) => void;
  onAngleChange: (angle: CameraAngle) => void;
  onWeatherStatus: (status: string | null) => void;
}

const isWide = () => matchMedia("(min-width: 48rem)").matches;
const animate = () => !matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Keeps the middle of the map in the part that panels leave free. */
function paddingFor(covered: Cover) {
  const none = { top: 0, right: 0, bottom: 0, left: 0 };
  if (!covered) return none;
  if (!isWide()) return { ...none, bottom: 260 };
  return covered === "panel" ? { ...none, left: 368 } : none;
}

function worldZoom() {
  const shortest = Math.min(window.innerWidth, window.innerHeight - 56);
  // The zoom at which the globe fills most of the shorter side.
  return Math.log2((shortest * 0.98 * Math.PI) / 512);
}

const FLIGHT_VIEW = { zoom: 9.8, pitch: 55, side: 38 };

const WORLD_CENTER: [number, number] = [18, 32];

export default function FlightMap({
  ref,
  flights,
  selectedId,
  overlay,
  settings,
  showWeather,
  following,
  covered,
  onSelect,
  onViewChange,
  onAngleChange,
  onWeatherStatus,
}: FlightMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const labelsRef = useRef<HTMLCanvasElement>(null);
  const flyingRef = useRef(false);
  const soloRef = useRef(false);
  const rejoinRef = useRef(() => {});
  /** The map was dragged away from the flight it was following. */
  const [adrift, setAdrift] = useState(false);
  /** Where the camera was before it joined a flight. */
  const cameraBefore = useRef<CameraOptions | null>(null);
  const coveredRef = useRef(covered);
  const [instance, setInstance] = useState<{ map: MapLibreMap; aircraft: AircraftLayer } | null>(null);
  const [unsupported, setUnsupported] = useState(false);
  const { mapType, colorByAltitude, showLabels } = settings;
  const firstMapType = useRef(mapType);

  const handlers = useRef({ onSelect, onViewChange, onAngleChange, onWeatherStatus });
  useEffect(() => {
    handlers.current = { onSelect, onViewChange, onAngleChange, onWeatherStatus };
  });

  useEffect(() => {
    let map: MapLibreMap;
    try {
      map = new MapLibreMap({
        container: containerRef.current!,
        style: mapStyle(firstMapType.current),
        center: WORLD_CENTER,
        zoom: worldZoom(),
        minZoom: 0.5,
        maxZoom: 14,
        maxPitch: 75,
        attributionControl: false,
        // Dense screens hide jagged edges, and drawing every one of their pixels is slow.
        pixelRatio: Math.min(1.5, window.devicePixelRatio),
        canvasContextAttributes: { antialias: window.devicePixelRatio < 2 },
      });
    } catch {
      // Only fails when the browser has no WebGL 2.
      queueMicrotask(() => setUnsupported(true));
      return;
    }
    map.addControl(
      new AttributionControl({
        compact: false,
        customAttribution:
          'Flights: <a href="https://opensky-network.org">OpenSky Network</a>, <a href="https://adsb.fi">adsb.fi</a>, <a href="https://adsb.lol">adsb.lol</a>, <a href="https://www.adsbdb.com">adsbdb</a>',
      }),
      "bottom-right",
    );
    map.touchZoomRotate.enable();
    const aircraft = new AircraftLayer(labelsRef.current!);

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
    map.on("moveend", () => {
      viewTimer ??= setTimeout(() => {
        viewTimer = undefined;
        reportView();
      }, 300);
    });
    const reportAngle = () =>
      handlers.current.onAngleChange({
        bearing: Math.round(map.getBearing()),
        tilted: map.getPitch() > 20,
      });
    map.on("rotate", reportAngle);
    map.on("pitch", reportAngle);

    const hit = (event: MapMouseEvent, reach: number) =>
      aircraft.hitTest(event.point.x, event.point.y, reach);
    map.on("mousemove", (event) => {
      if (map.isMoving()) return;
      const id = hit(event, 14);
      aircraft.setHovered(id);
      map.getCanvas().style.cursor = id && !soloRef.current ? "pointer" : "";
    });
    map.on("mouseout", () => aircraft.setHovered(null));
    map.on("click", (event) => {
      // The second half of a double click must not undo the first.
      if (event.originalEvent.detail > 1) return;
      if (soloRef.current) {
        // The aircraft itself picks up the camera again; anywhere else leads out.
        if (hit(event, 45)) rejoinRef.current();
        else handlers.current.onSelect(null);
        return;
      }
      const touch = (event.originalEvent as PointerEvent).pointerType === "touch";
      handlers.current.onSelect(hit(event, touch ? 26 : 16));
    });
    map.on("moveend", () => (flyingRef.current = false));
    map.once("style.load", () => {
      map.addLayer(aircraft);
      reportView();
      setInstance({ map, aircraft });
    });

    return () => {
      clearTimeout(viewTimer);
      setInstance(null);
      map.remove();
    };
  }, []);

  useEffect(() => {
    if (!instance) return;
    const { map } = instance;
    const show = (layer: string, shown: boolean) =>
      map.setLayoutProperty(layer, "visibility", shown ? "visible" : "none");
    show(SATELLITE_LAYER, mapType === "satellite");
    for (const layer of GROUND_LAYERS) show(layer, mapType !== "satellite");
  }, [instance, mapType]);

  useEffect(() => {
    if (!instance || !showWeather) return;
    return addRainRadar(instance.map, (status) => handlers.current.onWeatherStatus(status));
  }, [instance, showWeather]);

  useEffect(() => instance?.aircraft.setFlights(flights), [instance, flights]);
  useEffect(() => instance?.aircraft.setOverlay(overlay), [instance, overlay]);
  useEffect(
    () => instance?.aircraft.setOptions({ selectedId, colorByAltitude, showLabels, solo: following }),
    [instance, selectedId, colorByAltitude, showLabels, following],
  );

  useEffect(() => {
    coveredRef.current = covered;
    if (!instance || flyingRef.current) return;
    instance.map.easeTo({ padding: paddingFor(covered), duration: animate() ? 350 : 0 });
  }, [instance, covered]);

  useEffect(() => {
    soloRef.current = following;
    if (!instance) return;
    const { map, aircraft } = instance;
    if (!following) {
      // Go back to where the flight was picked, unless a move elsewhere is under way.
      if (cameraBefore.current && !flyingRef.current) {
        map.flyTo({
          ...cameraBefore.current,
          padding: paddingFor(coveredRef.current),
          duration: animate() ? 1_400 : 0,
        });
      }
      cameraBefore.current = null;
      return;
    }
    const flight = aircraft.motion.get(selectedId);
    const start = aircraft.selectedPosition();
    if (!flight || !start) return;
    cameraBefore.current ??= {
      center: map.getCenter(),
      zoom: map.getZoom(),
      pitch: map.getPitch(),
      bearing: map.getBearing(),
    };
    map.flyTo({
      center: [start[1], start[0]],
      zoom: FLIGHT_VIEW.zoom,
      pitch: FLIGHT_VIEW.pitch,
      // Off to one side, where the shape of the aircraft shows.
      bearing: (flight.heading ?? 0) - FLIGHT_VIEW.side,
      // The aircraft flies above the middle, so leave it room there.
      padding: { ...paddingFor(coveredRef.current), top: 150 },
      duration: animate() ? 1_800 : 0,
    });
    const camera = followCamera(map, aircraft, setAdrift);
    rejoinRef.current = camera.rejoin;
    return camera.release;
  }, [instance, following, selectedId]);

  useImperativeHandle(ref, () => {
    const map = instance?.map;
    return {
      zoomIn: () => void map?.zoomIn(),
      zoomOut: () => void map?.zoomOut(),
      faceNorth: () => void map?.easeTo({ bearing: 0 }),
      toggleTilt: () => void map?.easeTo({ pitch: map.getPitch() > 20 ? 0 : tiltFor(map.getZoom()), duration: 600 }),
      goTo(center, zoom) {
        map?.flyTo({
          center: [center[1], center[0]],
          zoom,
          padding: paddingFor(coveredRef.current),
          duration: animate() ? 1_400 : 0,
        });
        flyingRef.current = map?.isMoving() ?? false;
      },
      showWorld() {
        map?.flyTo({
          center: WORLD_CENTER,
          zoom: worldZoom(),
          pitch: 0,
          bearing: 0,
          padding: paddingFor(null),
          duration: animate() ? 1_400 : 0,
        });
        flyingRef.current = map?.isMoving() ?? false;
      },
      showBoth(a, b) {
        if (!map) return;
        const lon = b[1] + 360 * Math.round((a[1] - b[1]) / 360);
        map.setPadding(paddingFor(coveredRef.current));
        map.fitBounds(
          [
            [Math.min(a[1], lon), Math.min(a[0], b[0])],
            [Math.max(a[1], lon), Math.max(a[0], b[0])],
          ],
          { padding: 70, maxZoom: 8, duration: animate() ? 1_400 : 0 },
        );
        flyingRef.current = map?.isMoving() ?? false;
      },
    };
  }, [instance]);

  if (unsupported) {
    return (
      <div role="alert" className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-muted">
        <p className="max-w-sm">
          This browser can’t draw the 3D map. Turn on hardware acceleration in its settings, or open
          the page in a current version of Chrome, Edge, Firefox or Safari.
        </p>
      </div>
    );
  }
  return (
    <div className="absolute inset-0 isolate overflow-hidden">
      {!instance && <GlobeOutline />}
      <div ref={containerRef} className="absolute! inset-0" />
      <canvas ref={labelsRef} aria-hidden="true" className="pointer-events-none absolute inset-0 size-full" />
      {following && adrift && (
        <button
          type="button"
          onClick={() => rejoinRef.current()}
          aria-label="Follow the plane again"
          title="Follow the plane again"
          className="panel absolute right-3 top-16 grid size-11 place-items-center hover:text-accent"
        >
          <Icon name="locate" className="size-5" />
        </button>
      )}
    </div>
  );
}
