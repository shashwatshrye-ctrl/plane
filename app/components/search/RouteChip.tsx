"use client";

import type { RouteSearchState } from "../../hooks/useRouteSearch";
import { airportCode } from "../../lib/airports";
import { Icon } from "../ui/Icon";

/** Says why the map shows so few planes while an airport search is on. */
export default function RouteChip({
  search,
  onOpen,
}: {
  search: RouteSearchState;
  onOpen: () => void;
}) {
  const { from, to, results, clear } = search;
  const route = [from && airportCode(from), to && airportCode(to)];
  return (
    <div className="panel pointer-events-auto flex h-10 max-w-full items-center self-start rounded-full! pl-4 pr-1 text-sm">
      <button type="button" onClick={onOpen} className="truncate hover:underline">
        <strong>{from && to ? route.join(" to ") : from ? `From ${route[0]}` : `To ${route[1]}`}</strong>
        <span className="ml-2 text-muted">
          {results.length === 1 ? "1 flight" : `${results.length} flights`}
        </span>
      </button>
      <button
        type="button"
        onClick={clear}
        aria-label="Show all flights again"
        className="ml-1 grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-sunk hover:text-ink"
      >
        <Icon name="close" />
      </button>
    </div>
  );
}
