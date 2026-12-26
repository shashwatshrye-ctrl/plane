import type { AltitudeUnit, SpeedUnit } from "../components/types.ts";

const count = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

export const formatCount = (value: number) => count.format(value);

export function convertAltitude(feet: number, unit: AltitudeUnit) {
  return unit === "m" ? feet * 0.3048 : feet;
}

export function convertSpeed(knots: number, unit: SpeedUnit) {
  if (unit === "km/h") return knots * 1.852;
  if (unit === "mph") return knots * 1.15078;
  return knots;
}

export function formatAltitude(feet: number | null, unit: AltitudeUnit) {
  return feet == null ? "—" : `${formatCount(convertAltitude(feet, unit))} ${unit}`;
}

export function formatSpeed(knots: number | null, unit: SpeedUnit) {
  return knots == null ? "—" : `${formatCount(convertSpeed(knots, unit))} ${unit}`;
}

export function formatVerticalRate(fpm: number | null, unit: AltitudeUnit) {
  if (fpm == null) return "—";
  const value = unit === "m" ? fpm * 0.00508 : fpm;
  const shown = unit === "m" ? Math.abs(value).toFixed(1) : formatCount(Math.abs(value));
  if (Math.abs(fpm) < 100) return "Level";
  return `${fpm > 0 ? "+" : "−"}${shown} ${unit === "m" ? "m/s" : "ft/min"}`;
}

export function formatDistance(km: number, unit: SpeedUnit) {
  if (unit === "km/h") return `${formatCount(km)} km`;
  if (unit === "mph") return `${formatCount(km * 0.621371)} mi`;
  return `${formatCount(km * 0.539957)} nm`;
}

export function formatDuration(minutes: number) {
  const total = Math.max(0, Math.round(minutes));
  const hours = Math.floor(total / 60);
  return hours ? `${hours} h ${String(total % 60).padStart(2, "0")} min` : `${total} min`;
}

export function formatAge(seconds: number) {
  const value = Math.max(0, Math.round(seconds));
  if (value < 60) return `${value}s ago`;
  if (value < 3600) return `${Math.floor(value / 60)} min ago`;
  return `${Math.floor(value / 3600)} h ago`;
}
