import type { MapType } from "../components/types";

export const ALTITUDE_BANDS = [0, 10_000, 20_000, 30_000, 40_000];

export interface MapPalette {
  /** One warm ramp, low to high, always moving away from the map's own tone. */
  altitude: string[];
  plain: string;
  ground: string;
  emergency: string;
  outline: string;
  label: string;
  halo: string;
}

/** Selection looks the same on every map: a black plane on a yellow sign. */
export const SELECTED = { sign: "#ffd100", ink: "#161616" };

const DAY: MapPalette = {
  altitude: ["#d9822b", "#c05f1a", "#9a4214", "#6d2a10", "#3b1408"],
  plain: "#6d2a10",
  ground: "#85857f",
  emergency: "#c8102e",
  outline: "#ffffff",
  label: "#161616",
  halo: "rgba(255, 255, 255, 0.9)",
};

const NIGHT: MapPalette = {
  altitude: ["#8f5a2a", "#bb7a34", "#dd9f50", "#f0c98a", "#fff3dc"],
  plain: "#f0c98a",
  ground: "#85857f",
  emergency: "#ff5a48",
  outline: "#161616",
  label: "#f4f4f0",
  halo: "rgba(22, 22, 22, 0.9)",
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
