import type { MapType } from "../components/types";

export const ALTITUDE_BANDS = [0, 10_000, 20_000, 30_000, 40_000];

export interface MapPalette {
  /** One blue ramp, low to high, always moving away from the map's own tone. */
  altitude: string[];
  plain: string;
  ground: string;
  emergency: string;
  /** The one flight you are looking at, and its route. */
  selected: string;
  outline: string;
  label: string;
  halo: string;
}

const DAY: MapPalette = {
  altitude: ["#5aa6c9", "#3585ad", "#1f658c", "#144865", "#0b2c40"],
  plain: "#1f658c",
  ground: "#8b979e",
  emergency: "#b45309",
  selected: "#d93a40",
  outline: "#ffffff",
  label: "#15232d",
  halo: "rgba(255, 255, 255, 0.92)",
};

const NIGHT: MapPalette = {
  altitude: ["#3f7f9e", "#5ba3c2", "#83c1da", "#b0dcec", "#e6f6fc"],
  plain: "#83c1da",
  ground: "#7b8890",
  emergency: "#ffb224",
  selected: "#ff6b6b",
  outline: "#141e26",
  label: "#eef4f7",
  halo: "rgba(20, 30, 38, 0.92)",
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
