import type { MapType } from "../components/types";

export const ALTITUDE_BANDS = [0, 10_000, 20_000, 30_000, 40_000];

export interface MapPalette {
  /** One blue ramp, low to high, always moving away from the map's own tone. */
  altitude: string[];
  plain: string;
  ground: string;
  selected: string;
  emergency: string;
  outline: string;
  label: string;
  halo: string;
}

const DAY: MapPalette = {
  altitude: ["#6f9cc2", "#4a82b2", "#2f6599", "#1b477a", "#0d2a52"],
  plain: "#1b477a",
  ground: "#8a94a0",
  selected: "#c4146a",
  emergency: "#d9480f",
  outline: "#ffffff",
  label: "#12233d",
  halo: "rgba(255, 255, 255, 0.9)",
};

const NIGHT: MapPalette = {
  altitude: ["#4d7ba8", "#6b9bc6", "#93bbde", "#bfdaf0", "#f2f8fd"],
  plain: "#bfdaf0",
  ground: "#76869a",
  selected: "#ff7ab5",
  emergency: "#ff8a4c",
  outline: "#0a1320",
  label: "#e6edf5",
  halo: "rgba(10, 19, 32, 0.9)",
};

/** Satellite imagery is dark enough overall to share the night colours. */
export function mapPalette(mapType: MapType) {
  return mapType === "light" ? DAY : NIGHT;
}

export function altitudeBand(feet: number) {
  return Math.max(0, ALTITUDE_BANDS.findLastIndex((from) => feet >= from));
}

export function altitudeColor(feet: number | null, palette: MapPalette) {
  return feet === null ? palette.ground : palette.altitude[altitudeBand(feet)];
}
