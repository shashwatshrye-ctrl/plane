import { airportCode } from "../../lib/airports";
import { formatDistance, formatDuration } from "../../lib/format";
import { routeProgress } from "../../lib/geo";
import type { Flight, FlightRoute, Settings } from "../../lib/types";
import { PlaneIcon } from "../ui/Icon";

/** How far along its route the flight is, and when it should land. */
export default function TripProgress({
  flight,
  route,
  moving,
  speedUnit,
}: {
  flight: Flight;
  route: FlightRoute;
  /** False when the aircraft has landed or left the feed: no arrival estimate. */
  moving: boolean;
  speedUnit: Settings["speedUnit"];
}) {
  const { origin, destination } = route;
  const progress = routeProgress(
    [origin.latitude, origin.longitude],
    [destination.latitude, destination.longitude],
    [flight.latitude, flight.longitude],
  );
  if (!progress) return null;
  const { fraction, remainingKm } = progress;
  // Speed during the climb says nothing about a long flight's arrival time.
  const steady = (flight.speedKts ?? 0) >= 250 || remainingKm < 200;
  const minutes =
    moving && steady && flight.speedKts ? (remainingKm / (flight.speedKts * 1.852)) * 60 : null;
  const share = `${Math.min(98, Math.max(2, fraction * 100))}%`;
  return (
    <div className="mt-5">
      <div className="relative h-1 rounded-full bg-line">
        <div className="h-full rounded-full bg-accent" style={{ width: share }} />
        <span className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-surface text-accent" style={{ left: share }}>
          <PlaneIcon heading={90} className="size-5" />
        </span>
      </div>
      <div className="mt-3 flex items-baseline justify-between gap-3 text-sm">
        <strong title={origin.name}>{airportCode(origin)}</strong>
        <span className="text-muted">
          {minutes === null
            ? `${formatDistance(remainingKm, speedUnit)} to go`
            : minutes < 1
              ? "Landing now"
              : `Lands in about ${formatDuration(minutes)}`}
        </span>
        <strong title={destination.name}>{airportCode(destination)}</strong>
      </div>
    </div>
  );
}
