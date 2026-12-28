import { matchesFilters } from "./aircraft.ts";
import { ALTITUDE_BANDS } from "./altitudeScale.ts";
import { convertAltitude, formatAltitude, formatCount, formatSpeed } from "./format.ts";
import { trafficStats } from "./traffic.ts";
import { ALTITUDE_LIMIT, SPEED_LIMIT, type Filters, type Flight, type Settings } from "./types.ts";

const LIMITS = { altitude: ALTITUDE_LIMIT, speed: SPEED_LIMIT };
const ANY_ALTITUDE = { minAltitude: 0, maxAltitude: ALTITUDE_LIMIT };

export function bandLabel(index: number, unit: Settings["altitudeUnit"]) {
  const thousands = (feet: number) =>
    `${formatCount(Math.round(convertAltitude(feet, unit) / 1000))}k`;
  const [from, to] = [ALTITUDE_BANDS[index], ALTITUDE_BANDS[index + 1]];
  if (index === 0) return `Below ${thousands(to)} ${unit}`;
  return to ? `${thousands(from)} to ${thousands(to)} ${unit}` : `Over ${thousands(from)} ${unit}`;
}

/** The altitude band the filters are set to, or -1. */
export function activeBand({ minAltitude, maxAltitude }: Filters) {
  return ALTITUDE_BANDS.findIndex((_, index) => {
    const range = bandRange(index);
    return range.minAltitude === minAltitude && range.maxAltitude === maxAltitude;
  });
}

function bandRange(index: number) {
  const next = ALTITUDE_BANDS[index + 1];
  // Many aircraft cruise at exactly 30,000 ft; they belong to one band only.
  return { minAltitude: ALTITUDE_BANDS[index], maxAltitude: next ? next - 1 : ALTITUDE_LIMIT };
}

/** Picks an altitude band, or drops it when it was already picked. */
export const toggleBand = (filters: Filters, index: number): Partial<Filters> =>
  activeBand(filters) === index ? ANY_ALTITUDE : bandRange(index);

export const toggleCountry = (filters: Filters, country: string): Partial<Filters> => ({
  country: filters.country === country ? "" : country,
});

export const applyFilters = (flights: Flight[], filters: Filters) =>
  flights.filter((flight) => matchesFilters(flight, filters, LIMITS));

/** Totals per row, each list leaving out its own filter so another row can be picked. */
export function trafficRows(flights: Flight[], filters: Filters) {
  return {
    bands: trafficStats(applyFilters(flights, { ...filters, ...ANY_ALTITUDE })).bands,
    countries: trafficStats(applyFilters(flights, { ...filters, country: "" })).countries,
  };
}

/** What the filters leave on the map in a few words, or null when they hide nothing. */
export function describeFilters(filters: Filters, { altitudeUnit, speedUnit }: Settings) {
  const { minAltitude, maxAltitude, maxSpeed, country, emergencyOnly } = filters;
  const band = activeBand(filters);
  const parts = [country];
  if (band >= 0) parts.push(bandLabel(band, altitudeUnit));
  else {
    if (minAltitude > 0) parts.push(`Over ${formatAltitude(minAltitude, altitudeUnit)}`);
    if (maxAltitude < ALTITUDE_LIMIT) parts.push(`Below ${formatAltitude(maxAltitude, altitudeUnit)}`);
  }
  if (maxSpeed < SPEED_LIMIT) parts.push(`Up to ${formatSpeed(maxSpeed, speedUnit)}`);
  if (emergencyOnly) parts.push("Emergencies");
  return parts.filter(Boolean).join(", ") || null;
}
