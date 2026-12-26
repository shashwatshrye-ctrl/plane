"use client";

import { useEffect } from "react";
import type { Airport } from "../../lib/types";
import { Icon } from "../ui/Icon";
import AirportField from "./AirportField";
import RouteResults, { type RouteResultsProps } from "./RouteResults";

interface RouteSearchProps extends RouteResultsProps {
  /** Either airport was changed by hand. */
  onAirportChange: () => void;
}

export default function RouteSearch({ onAirportChange, ...results }: RouteSearchProps) {
  const { search } = results;
  const { from, to, open } = search;
  const change = (nextFrom: Airport | null, nextTo: Airport | null) => {
    onAirportChange();
    search.setFrom(nextFrom);
    search.setTo(nextTo);
  };
  useEffect(() => open(), [open]);

  return (
    // Tall enough for the airport suggestions to open inside it.
    <div className="flex min-h-104 flex-1 flex-col">
      <div className="relative space-y-2 px-4 pb-4 pt-1">
        <AirportField label="From" airports={search.airports} value={from} onChange={(airport) => change(airport, to)} />
        <AirportField label="To" airports={search.airports} value={to} onChange={(airport) => change(from, airport)} />
        <button
          type="button"
          disabled={!search.active}
          onClick={() => change(to, from)}
          aria-label="Swap from and to"
          title="Swap from and to"
          className="panel absolute right-14 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-full! enabled:hover:bg-sunk disabled:hidden"
        >
          <Icon name="swap" />
        </button>
      </div>
      <RouteResults {...results} />
    </div>
  );
}
