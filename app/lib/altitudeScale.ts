/** One amber scale from low (deep) to high (pale), so brightness means height. */
export const ALTITUDE_STEPS = [
  { from: 0, color: "#d9660a" },
  { from: 10_000, color: "#ef8e12" },
  { from: 20_000, color: "#f7b90f" },
  { from: 30_000, color: "#ffdc4d" },
  { from: 40_000, color: "#fff4bd" },
];

export const PLAIN_COLOR = "#f7ce00";
export const GROUND_COLOR = "#8d97a3";
export const SELECTED_COLOR = "#4cc2ff";
export const EMERGENCY_COLOR = "#ff5c52";

export function altitudeColor(feet: number | null) {
  if (feet == null) return GROUND_COLOR;
  return (ALTITUDE_STEPS.findLast((step) => feet >= step.from) ?? ALTITUDE_STEPS[0]).color;
}
