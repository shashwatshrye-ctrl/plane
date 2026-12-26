"use client";

import L from "leaflet";
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { mapPalette } from "../../lib/altitudeScale";
import type { Bounds, LatLng } from "../../lib/geo";
import type { RouteOverlay } from "../../lib/routeOverlay";
import type { Flight, Settings } from "../../lib/types";
import { AircraftCanvas } from "./AircraftCanvas";
import { addBaseLayers } from "./baseLayers";
import { centerFor, clearArea, nearestCopy } from "./clearArea";
import { addRainRadar } from "./rainRadar";

export interface ViewState {
  center: { lat: number; lon: number };
  zoom: number;
  bounds: Bounds;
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
    if (instance) return addBaseLayers(instance.map, mapType);
  }, [instance, mapType]);

  useEffect(() => {
    if (!instance || !showWeather) return;
    return addRainRadar(instance.map, (status) => handlers.current.onWeatherStatus(status));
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
      paddingTopLeft: [left + 50, 50],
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
          paddingTopLeft: [clearArea(instance.map).left + 60, 60],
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
