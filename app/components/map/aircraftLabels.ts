import { emergencyLabel } from "../../lib/aircraft";
import { PALETTE } from "../../lib/altitudeScale";
import type { RouteOverlay } from "../../lib/routeOverlay";
import type { Flight } from "../../lib/types";
import type { PlacedFlight } from "./AircraftLayer";
import { mercatorX, mercatorY, toScreen, type CameraView } from "./cameraView";

interface Labels {
  /** Aircraft on screen, and where. */
  placed: PlacedFlight[];
  size: number;
  selectedSize: number;
  selectedId: string | null;
  hoveredId: string | null;
  /** Callsigns for every aircraft with room for one. */
  showAll: boolean;
  airports: RouteOverlay["airports"];
  /** Distance from the camera to the middle of the map. */
  centerDepth: number;
}

/** Read once: asking for the style on every frame is slow. */
let family: string | undefined;

/** Claims the grid cells a label covers; false if any is already taken. */
function reserve(taken: Set<string>, x: number, y: number) {
  const row = Math.round(y / 14);
  const column = Math.round(x / 28);
  const covered = [-1, 0, 1].flatMap((dx) => [0, 1].map((dy) => `${column + dx},${row + dy}`));
  if (covered.some((cell) => taken.has(cell))) return false;
  for (const cell of covered) taken.add(cell);
  return true;
}

/** Height and speed the way controllers write them: FL370 for 37,000 ft. */
function readout({ altitudeFt, speedKts, onGround }: Flight) {
  if (onGround) return "On ground";
  const level =
    altitudeFt === null
      ? null
      : altitudeFt >= 18_000
        ? `FL${Math.round(altitudeFt / 100)}`
        : `${Math.round(altitudeFt / 100) * 100} ft`;
  return [level, speedKts !== null && `${Math.round(speedKts)} kt`].filter(Boolean).join("  ");
}

/** Text goes on its own canvas over the map, where it stays sharp and upright. */
export function drawLabels(canvas: HTMLCanvasElement, view: CameraView, labels: Labels) {
  const ctx = canvas.getContext("2d")!;
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  const [width, height] = [Math.round(view.width * ratio), Math.round(view.height * ratio)];
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, view.width, view.height);
  family ??= getComputedStyle(canvas).fontFamily;
  const text = (value: string, x: number, y: number, color: string) => {
    ctx.lineJoin = "round";
    ctx.lineWidth = 3;
    ctx.strokeStyle = PALETTE.halo;
    ctx.strokeText(value, x, y);
    ctx.fillStyle = color;
    ctx.fillText(value, x, y);
  };

  const { placed, size, selectedId, hoveredId } = labels;
  const isTagged = ({ flight }: PlacedFlight) =>
    flight.id === selectedId || flight.id === hoveredId || emergencyLabel(flight.squawk) !== null;
  const tagged = placed.filter(isTagged);

  if (labels.showAll) {
    const taken = new Set<string>();
    for (const { x, y } of tagged) reserve(taken, x + 40, y - 20);
    ctx.font = `11px ${family}`;
    ctx.textAlign = "center";
    // On a tilted map, planes far behind the middle are too small to name.
    const farthest = labels.centerDepth * 1.7;
    const nearestFirst = placed.toSorted((a, b) => a.depth - b.depth);
    for (const item of nearestFirst) {
      if (item.depth > farthest) break;
      if (isTagged(item) || item.flight.onGround) continue;
      if (reserve(taken, item.x, item.y)) {
        text(item.flight.callsign, item.x, item.y + size / 2 + 12, PALETTE.label);
      }
    }
  }

  ctx.textAlign = "center";
  ctx.font = `700 13px ${family}`;
  for (const { position, label } of labels.airports) {
    const point = toScreen(view, mercatorX(position[1]), mercatorY(position[0]), 0);
    if (!point) continue;
    ctx.fillStyle = PALETTE.halo;
    ctx.strokeStyle = PALETTE.selected;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(point.x, point.y, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    text(label, point.x, point.y + 20, PALETTE.selected);
  }

  // A tag to the side of the plane, joined by a short line, as on a radar screen.
  ctx.textAlign = "left";
  for (const { flight, x, y } of tagged) {
    const emergency = emergencyLabel(flight.squawk);
    const isSelected = flight.id === selectedId;
    const color = emergency ? PALETTE.emergency : PALETTE.selected;
    const start = (isSelected ? labels.selectedSize : size * 1.3) * 0.38;
    const [tagX, tagY] = [x + start + 14, y - start - 12];
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + start * 0.7, y - start * 0.7);
    ctx.lineTo(tagX - 4, tagY);
    ctx.stroke();
    ctx.font = `700 12px ${family}`;
    text(flight.callsign, tagX, tagY, color);
    ctx.font = `11px ${family}`;
    text(emergency ?? readout(flight), tagX, tagY + 14, emergency ? color : PALETTE.label);
  }
}
