import type { RouteSearchState } from "../../hooks/useRouteSearch";
import { airportCode } from "../../lib/airports";
import type { Flight, Settings } from "../../lib/types";
import FlightRow from "../lists/FlightRow";

export interface RouteResultsProps {
  search: RouteSearchState;
  settings: Settings;
  selectedId: string | null;
  /** False while parts of the world are still loading. */
  complete: boolean;
  onSelectFlight: (flight: Flight) => void;
}

export default function RouteResults({
  search,
  settings,
  selectedId,
  complete,
  onSelectFlight,
}: RouteResultsProps) {
  const { from, to, results } = search;
  const message = search.airportsFailed
    ? "The airport list didn’t load."
    : !search.active
      ? "Fill in one airport or both. With only From, you get every flight that left there."
      : search.loading
        ? "Looking up routes…"
        : search.failed
          ? "The route list didn’t load. Change an airport to try again."
          : null;

  if (message) {
    return (
      <div role="status" className="px-4 pb-4 text-sm text-muted">
        {message}
        {search.airportsFailed && (
          <button type="button" onClick={search.open} className="ml-2 font-bold text-ink underline underline-offset-2">
            Try again
          </button>
        )}
      </div>
    );
  }

  const between = [from && `from ${from.city} (${airportCode(from)})`, to && `to ${to.city} (${airportCode(to)})`].filter(Boolean).join(" ");
  return (
    <>
      <p role="status" className="border-b border-line px-4 pb-3 text-sm text-muted">
        {results.length === 0
          ? `Nothing in the air ${between} right now.`
          : `${results.length} in the air ${between}.`}
        {!complete && " Still loading parts of the world."}
      </p>
      <ul className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
        {results.map(({ flight, origin, destination }) => (
          <li key={flight.id}>
            <FlightRow
              flight={flight}
              settings={settings}
              note={`${airportCode(origin)} to ${airportCode(destination)}`}
              aria-current={flight.id === selectedId}
              onClick={() => onSelectFlight(flight)}
            />
          </li>
        ))}
      </ul>
    </>
  );
}
