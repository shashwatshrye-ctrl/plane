import type { Map as LeafletMap, ZoomAnimEvent } from "leaflet";
import { emergencyLabel } from "../lib/aircraft";
import { altitudeColor, mapPalette, SELECTED, type MapPalette } from "../lib/altitudeScale";
import { deadReckon, unwrapLine, type LatLng } from "../lib/geo";
import type { Flight } from "./types";

/** Straight-line prediction is only trusted this long after a report. */
const MAX_PREDICTION_S = 150;
const CORRECTION_MS = 1_200;


const PLANE = new Path2D(
  "M12 1.5c.9 0 1.5 1.2 1.5 2.7v5l8.5 5v2.1l-8.5-2.6v5.2l2.6 1.9v1.7L12 21.4l-4.1 1.1v-1.7l2.6-1.9v-5.2L2 16.3v-2.1l8.5-5v-5c0-1.5.6-2.7 1.5-2.7z",
);
const HELICOPTER = new Path2D(
  "M11 2h2v4.2l6.3-3.6 1 1.8L14 8v5l1 1v2l-2 .5V21h2v1.5H9V21h2v-4.5L9 16v-2l1-1V8L3.7 4.4l1-1.8L11 6.2z",
);
const GROUND = new Path2D("M12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10z");

export interface RouteOverlay {
  flown: LatLng[];
  ahead: LatLng[];
  airports: { position: LatLng; label: string }[];
}

interface Options {
  selectedId: string | null;
  colorByAltitude: boolean;
  showLabels: boolean;
  palette: MapPalette;
}

interface DrawnFlight {
  id: string;
  x: number;
  y: number;
}

const mercatorX = (lon: number) => lon / 360 + 0.5;
const mercatorY = (lat: number) => {
  const sin = Math.sin((Math.max(-85.05, Math.min(85.05, lat)) * Math.PI) / 180);
  return 0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI);
};

/** Claims the grid cells a label covers; false if any is already taken. */
function reserveLabel(taken: Set<string>, x: number, y: number) {
  const row = Math.round(y / 14);
  const column = Math.round(x / 28);
  const covered = [-1, 0, 1].flatMap((dx) => [0, 1].map((dy) => `${column + dx},${row + dy}`));
  if (covered.some((cell) => taken.has(cell))) return false;
  for (const cell of covered) taken.add(cell);
  return true;
}

function iconSize(zoom: number) {
  if (zoom < 4) return 12;
  if (zoom < 6) return 17;
  if (zoom < 9) return 23;
  return 30;
}

/**
 * Draws every aircraft on one canvas above the map. Separate DOM markers stop
 * being usable at a few hundred aircraft; this stays smooth with thousands and
 * lets them glide between position reports.
 */
export class AircraftCanvas {
  private readonly map: LeafletMap;
  private readonly canvas: HTMLCanvasElement;
  private readonly context: CanvasRenderingContext2D;
  private readonly font: string;
  private readonly sprites = new Map<string, HTMLCanvasElement>();
  private readonly reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  private flights: Flight[] = [];
  private corrections = new Map<string, LatLng>();
  private correctionStart = 0;
  private overlay: RouteOverlay | null = null;
  private options: Options = {
    selectedId: null,
    colorByAltitude: true,
    showLabels: true,
    palette: mapPalette("light"),
  };
  private drawn: DrawnFlight[] = [];
  private hoveredId: string | null = null;
  private frame = 0;
  private lastDraw = 0;
  private dirty = true;
  private zooming = false;
  private selectedMoved: ((position: LatLng) => void) | null = null;

  constructor(map: LeafletMap, canvas: HTMLCanvasElement) {
    this.map = map;
    this.canvas = canvas;
    this.context = canvas.getContext("2d")!;
    this.font = `600 13px ${getComputedStyle(canvas).fontFamily}`;
    map.on("move viewreset resize", this.invalidate);
    map.on("zoomanim", this.handleZoomAnimation);
    map.on("zoomend", this.handleZoomEnd);
    this.frame = requestAnimationFrame(this.tick);
  }

  destroy() {
    cancelAnimationFrame(this.frame);
    this.map.off("move viewreset resize", this.invalidate);
    this.map.off("zoomanim", this.handleZoomAnimation);
    this.map.off("zoomend", this.handleZoomEnd);
  }

  setFlights(flights: Flight[]) {
    // Ease from where each aircraft was drawn to where the new report puts it.
    const now = Date.now();
    const shown = new Map(this.flights.map((flight) => [flight.id, flight]));
    const corrections = new Map<string, LatLng>();
    for (const flight of flights) {
      const before = shown.get(flight.id);
      if (!before || before === flight) continue;
      const old = this.positionOf(before, now);
      const next = this.predict(flight, now);
      const offset: LatLng = [old[0] - next[0], old[1] - next[1]];
      if (Math.abs(offset[0]) < 0.5 && Math.abs(offset[1]) < 0.5) {
        corrections.set(flight.id, offset);
      }
    }
    this.flights = flights;
    this.corrections = corrections;
    this.correctionStart = now;
    this.dirty = true;
  }

  setOverlay(overlay: RouteOverlay | null) {
    this.overlay = overlay;
    this.dirty = true;
  }

  setOptions(options: Options) {
    this.options = options;
    this.dirty = true;
  }

  /** Calls back after each draw with the selected aircraft's drawn position. */
  onSelectedMove(callback: ((position: LatLng) => void) | null) {
    this.selectedMoved = callback;
    this.dirty = true;
  }

  setHovered(id: string | null) {
    if (id === this.hoveredId) return;
    this.hoveredId = id;
    this.dirty = true;
  }

  /** The aircraft nearest to a point on the map container, within reach. */
  hitTest(x: number, y: number, reach: number) {
    let best: string | null = null;
    let bestDistance = reach;
    for (const item of this.drawn) {
      const distance = Math.hypot(item.x - x, item.y - y);
      if (distance <= bestDistance) {
        best = item.id;
        bestDistance = distance;
      }
    }
    return best;
  }

  positionOf(flight: Flight, now = Date.now()): LatLng {
    const position = this.predict(flight, now);
    const offset = this.corrections.get(flight.id);
    const progress = (now - this.correctionStart) / CORRECTION_MS;
    if (!offset || progress >= 1) return position;
    const share = (1 - progress) ** 2;
    return [position[0] + offset[0] * share, position[1] + offset[1] * share];
  }

  /** Where the selected aircraft is drawn, or null when there is none. */
  selectedPosition(): LatLng | null {
    const flight = this.flights.find((item) => item.id === this.options.selectedId);
    return flight ? this.positionOf(flight) : null;
  }

  private predict(flight: Flight, now: number): LatLng {
    const { latitude, longitude, heading, speedKts, onGround, positionAt } = flight;
    if (onGround || heading == null || !speedKts) return [latitude, longitude];
    const seconds = Math.min(MAX_PREDICTION_S, Math.max(0, (now - positionAt) / 1000));
    return deadReckon([latitude, longitude], heading, speedKts, seconds);
  }

  private readonly invalidate = () => {
    this.dirty = true;
  };

  private readonly handleZoomAnimation = (event: ZoomAnimEvent) => {
    // Scale the finished picture in step with Leaflet's own tile animation.
    this.zooming = true;
    const scale = this.map.getZoomScale(event.zoom);
    const target = this.map.latLngToContainerPoint(event.center);
    const size = this.map.getSize();
    this.canvas.style.transition = "transform 0.25s cubic-bezier(0, 0, 0.25, 1)";
    this.canvas.style.transform = `translate(${size.x / 2 - target.x * scale}px, ${
      size.y / 2 - target.y * scale
    }px) scale(${scale})`;
  };

  private readonly handleZoomEnd = () => {
    this.zooming = false;
    this.canvas.style.transition = "none";
    this.canvas.style.transform = "none";
    this.draw();
  };

  private readonly tick = () => {
    this.frame = requestAnimationFrame(this.tick);
    if (this.zooming) return;
    const now = Date.now();
    const zoom = this.map.getZoom();
    // Redraw only as often as movement is visible at this zoom level.
    let interval = zoom < 6 ? 1_000 : zoom < 9 ? 200 : 33;
    if (this.reducedMotion.matches) interval = 1_000;
    else if (now - this.correctionStart < CORRECTION_MS) interval = 33;
    if (this.dirty || now - this.lastDraw >= interval) this.draw();
  };

  private draw() {
    const { map, canvas, context: ctx } = this;
    const { x: width, y: height } = map.getSize();
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);
    this.dirty = false;
    const now = Date.now();
    this.lastDraw = now;

    const zoom = map.getZoom();
    const world = 256 * 2 ** zoom;
    const origin = map.getPixelBounds().min!;
    const project = ([lat, lon]: LatLng) => ({
      x: mercatorX(lon) * world - origin.x,
      y: mercatorY(lat) * world - origin.y,
    });
    // At low zoom the map repeats sideways; draw on every visible copy.
    const firstCopy = Math.floor(origin.x / world);
    const lastCopy = Math.floor((origin.x + width) / world);
    const copies: number[] = [];
    for (let copy = firstCopy; copy <= lastCopy; copy++) copies.push(copy * world);

    const { selectedId, colorByAltitude, showLabels, palette } = this.options;
    const selected = this.flights.find((flight) => flight.id === selectedId);
    const selectedPosition = selected && this.positionOf(selected, now);
    if (this.overlay && selectedPosition) {
      // One copy either side covers routes that cross the antimeridian.
      for (const shift of [firstCopy - 1, ...copies.map((c) => c / world), lastCopy + 1]) {
        this.drawOverlay(this.overlay, selectedPosition, project, shift * world);
      }
    }

    this.drawn = [];
    const size = iconSize(zoom);
    const margin = size;
    const labels: { flight: Flight; x: number; y: number }[] = [];
    const last: { flight: Flight; x: number; y: number }[] = [];

    for (const flight of this.flights) {
      const point = project(this.positionOf(flight, now));
      if (point.y < -margin || point.y > height + margin) continue;
      for (const shift of copies) {
        const x = point.x + shift;
        if (x < -margin || x > width + margin) continue;
        this.drawn.push({ id: flight.id, x, y: point.y });
        const emergency = emergencyLabel(flight.squawk) !== null;
        if (flight.id === selectedId || flight.id === this.hoveredId || emergency) {
          last.push({ flight, x, y: point.y });
          continue;
        }
        const color = flight.onGround
          ? palette.ground
          : colorByAltitude
            ? altitudeColor(flight.altitudeFt, palette)
            : palette.plain;
        this.drawIcon(flight, x, point.y, size, color);
        labels.push({ flight, x, y: point.y });
      }
    }

    ctx.font = this.font;
    if (showLabels && zoom >= 8) {
      // Skip any label that would land on one already drawn.
      const taken = new Set<string>();
      for (const { x, y } of last) reserveLabel(taken, x, y);
      for (const { flight, x, y } of labels) {
        if (flight.onGround || !reserveLabel(taken, x, y)) continue;
        this.drawText(flight.callsign, x, y + size / 2 + 11);
      }
    }
    for (const { flight, x, y } of last) {
      const isSelected = flight.id === selectedId;
      const emergency = emergencyLabel(flight.squawk) !== null;
      const color = isSelected
        ? SELECTED.ink
        : emergency
          ? palette.emergency
          : altitudeColor(flight.altitudeFt, palette);
      if (emergency) {
        ctx.beginPath();
        ctx.arc(x, y, size, 0, Math.PI * 2);
        ctx.strokeStyle = palette.emergency;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      if (isSelected) {
        ctx.beginPath();
        ctx.arc(x, y, size, 0, Math.PI * 2);
        ctx.fillStyle = SELECTED.sign;
        ctx.fill();
        ctx.strokeStyle = SELECTED.ink;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      this.drawIcon(flight, x, y, size * (isSelected ? 1.4 : 1.3), color, isSelected);
      this.drawText(flight.callsign, x, y + size + 14);
    }
    if (selectedPosition) this.selectedMoved?.(selectedPosition);
  }

  private drawOverlay(
    overlay: RouteOverlay,
    position: LatLng,
    project: (position: LatLng) => { x: number; y: number },
    shift: number,
  ) {
    const { context: ctx } = this;
    const stroke = (points: LatLng[], dash: number[]) => {
      if (points.length < 2) return;
      ctx.beginPath();
      points.forEach((point, index) => {
        const { x, y } = project(point);
        if (index) ctx.lineTo(x + shift, y);
        else ctx.moveTo(x + shift, y);
      });
      ctx.lineJoin = "round";
      ctx.setLineDash(dash);
      // A casing keeps the line readable over busy imagery.
      ctx.strokeStyle = SELECTED.ink;
      ctx.lineWidth = 5.5;
      ctx.stroke();
      ctx.strokeStyle = SELECTED.sign;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.setLineDash([]);
    };
    // Anchor both halves on the aircraft so they meet at any longitude.
    const flown = unwrapLine([position, ...overlay.flown.toReversed()]);
    const ahead = unwrapLine([position, ...overlay.ahead]);
    stroke(ahead, [8, 6]);
    stroke(flown, []);
    ctx.font = this.font;
    for (const airport of overlay.airports) {
      const [, anchored] = unwrapLine([position, airport.position]);
      const { x, y } = project(anchored);
      ctx.fillStyle = SELECTED.sign;
      ctx.strokeStyle = SELECTED.ink;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x + shift, y, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      this.drawText(airport.label, x + shift, y + 18);
    }
  }

  private drawText(text: string, x: number, y: number) {
    const { context: ctx } = this;
    const { label, halo } = this.options.palette;
    ctx.textAlign = "center";
    ctx.lineJoin = "round";
    ctx.lineWidth = 3;
    ctx.strokeStyle = halo;
    ctx.strokeText(text, x, y);
    ctx.fillStyle = label;
    ctx.fillText(text, x, y);
  }

  private drawIcon(flight: Flight, x: number, y: number, size: number, color: string, plain = false) {
    const isVehicle = flight.category >= 16;
    const kind = isVehicle || (flight.onGround && flight.heading == null)
      ? "ground"
      : flight.category === 8
        ? "helicopter"
        : "plane";
    const sprite = this.sprite(kind, size, color, plain);
    const { context: ctx } = this;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(((flight.heading ?? 0) * Math.PI) / 180);
    ctx.drawImage(sprite, -size / 2 - 2, -size / 2 - 2, size + 4, size + 4);
    ctx.restore();
  }

  private sprite(kind: "plane" | "helicopter" | "ground", size: number, color: string, plain: boolean) {
    const outline = plain ? "transparent" : this.options.palette.outline;
    const key = `${kind}|${size}|${color}|${outline}`;
    let sprite = this.sprites.get(key);
    if (!sprite) {
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      sprite = document.createElement("canvas");
      sprite.width = sprite.height = Math.ceil((size + 4) * ratio);
      const ctx = sprite.getContext("2d")!;
      ctx.scale(ratio, ratio);
      ctx.translate(2, 2);
      ctx.scale(size / 24, size / 24);
      const path = kind === "plane" ? PLANE : kind === "helicopter" ? HELICOPTER : GROUND;
      ctx.lineJoin = "round";
      // Thinner on small icons, or crowded areas turn into outline.
      ctx.lineWidth = ((size < 16 ? 1 : 2) * 24) / size;
      ctx.strokeStyle = outline;
      ctx.stroke(path);
      ctx.fillStyle = color;
      ctx.fill(path);
      this.sprites.set(key, sprite);
    }
    return sprite;
  }
}
