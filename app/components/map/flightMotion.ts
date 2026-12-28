import { deadReckon, type LatLng } from "../../lib/geo";
import type { Flight } from "../../lib/types";

/** Straight-line prediction is only trusted this long after a report. */
const MAX_PREDICTION_S = 150;
export const CORRECTION_MS = 1_200;

function predict(flight: Flight, now: number): LatLng {
  const { latitude, longitude, heading, speedKts, onGround, positionAt } = flight;
  if (onGround || heading == null || !speedKts) return [latitude, longitude];
  const seconds = Math.min(MAX_PREDICTION_S, Math.max(0, (now - positionAt) / 1000));
  return deadReckon([latitude, longitude], heading, speedKts, seconds);
}

/** Lets aircraft glide between position reports, which arrive seconds apart. */
export class FlightMotion {
  flights: Flight[] = [];
  private byId = new Map<string, Flight>();
  private corrections = new Map<string, LatLng>();
  private correctionStart = 0;

  setFlights(flights: Flight[]) {
    // Ease from where each aircraft was drawn to where the new report puts it.
    const now = Date.now();
    const corrections = new Map<string, LatLng>();
    for (const flight of flights) {
      const before = this.byId.get(flight.id);
      if (!before || before === flight) continue;
      const old = this.positionOf(before, now);
      const next = predict(flight, now);
      const offset: LatLng = [old[0] - next[0], old[1] - next[1]];
      if (Math.abs(offset[0]) < 0.5 && Math.abs(offset[1]) < 0.5) corrections.set(flight.id, offset);
    }
    this.flights = flights;
    this.byId = new Map(flights.map((flight) => [flight.id, flight]));
    this.corrections = corrections;
    this.correctionStart = now;
  }

  get(id: string | null) {
    return id === null ? undefined : this.byId.get(id);
  }

  correcting(now: number) {
    return now - this.correctionStart < CORRECTION_MS;
  }

  positionOf(flight: Flight, now = Date.now()): LatLng {
    const position = predict(flight, now);
    const offset = this.corrections.get(flight.id);
    const progress = (now - this.correctionStart) / CORRECTION_MS;
    if (!offset || progress >= 1) return position;
    const share = (1 - progress) ** 2;
    return [position[0] + offset[0] * share, position[1] + offset[1] * share];
  }
}
