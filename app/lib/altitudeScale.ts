export const ALTITUDE_BANDS = [0, 10_000, 20_000, 30_000, 40_000];

/** Colours drawn on the map, warm so they stand off the cold ground. */
export const PALETTE = {
  /** One orange ramp, low to high, getting lighter with height. */
  altitude: ["#b9532a", "#dd7430", "#f59a4a", "#fbc388", "#fff0dc"],
  plain: "#f59a4a",
  ground: "#77828a",
  emergency: "#ff5a52",
  /** The one flight you are looking at, and the way ahead of it. */
  selected: "#ffffff",
  ahead: "#aeb8be",
  shadow: "#04070a",
  label: "#c3cacf",
  halo: "rgba(10, 13, 16, 0.85)",
};

export function altitudeBand(feet: number) {
  return Math.max(0, ALTITUDE_BANDS.findLastIndex((from) => feet >= from));
}

export function altitudeColor(feet: number | null) {
  return feet === null ? PALETTE.ground : PALETTE.altitude[altitudeBand(feet)];
}
