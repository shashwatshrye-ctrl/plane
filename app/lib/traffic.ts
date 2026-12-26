import { altitudeBand, ALTITUDE_BANDS } from "./altitudeScale.ts";
import type { Flight } from "./types.ts";

/** Totals for the aircraft that are in the air. */
export function trafficStats(flights: Flight[]) {
  const airborne = flights.filter((flight) => !flight.onGround);
  const countries = new Map<string, number>();
  const bands = ALTITUDE_BANDS.map(() => 0);
  for (const { country, altitudeFt } of airborne) {
    if (country) countries.set(country, (countries.get(country) ?? 0) + 1);
    if (altitudeFt !== null) bands[altitudeBand(altitudeFt)]++;
  }
  const speeds = airborne.map((flight) => flight.speedKts).filter((speed) => speed !== null);
  return {
    airborne: airborne.length,
    climbing: airborne.filter((flight) => (flight.verticalRateFpm ?? 0) >= 300).length,
    descending: airborne.filter((flight) => (flight.verticalRateFpm ?? 0) <= -300).length,
    speed: speeds.length ? speeds.reduce((sum, speed) => sum + speed, 0) / speeds.length : null,
    bands,
    countries: [...countries].sort((a, b) => b[1] - a[1]).slice(0, 8),
  };
}
