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
  const share = `${Math.min(94, Math.max(6, fraction * 100))}%`;
  return (
    <div className="border-t border-line px-4 py-4">
      <div className="flex items-center gap-4">
        <strong title={origin.name} className="text-3xl leading-none">{airportCode(origin)}</strong>
        <div className="relative h-px flex-1 bg-muted">
          <div className="absolute inset-y-0 left-0 -my-px bg-accent" style={{ width: share }} />
          <span className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 bg-surface px-1" style={{ left: share }}>
            <PlaneIcon heading={90} className="size-4.5" />
          </span>
        </div>
        <strong title={destination.name} className="text-3xl leading-none">{airportCode(destination)}</strong>
      </div>
      <div className="mt-2.5 flex justify-between gap-3 text-sm text-muted">
        <span className="truncate">{origin.city}</span>
        <span className="truncate text-right">{destination.city}</span>
      </div>
      <p className="mt-2.5 text-sm">
          {minutes === null
            ? `${formatDistance(remainingKm, speedUnit)} to go`
            : minutes < 1
              ? "Landing now"
              : `Lands in about ${formatDuration(minutes)}, ${formatDistance(remainingKm, speedUnit)} to go`}
      </p>
    </div>
  );
}
