"use client";

import { useMemo, useState } from "react";
import { emergencyLabel } from "../../lib/aircraft";
import { formatCount } from "../../lib/format";
import type { Flight, Settings } from "../../lib/types";
import ColumnHeads from "./ColumnHeads";
import { SORTS, type SortKey } from "./columns";
import FlightRow from "./FlightRow";

const LIST_LENGTH = 60;

export default function FlightsInView({
  flights,
  loading,
  filtersActive,
  selectedId,
  settings,
  onSelectFlight,
  onClearFilters,
}: {
  flights: Flight[];
  /** No positions have arrived yet. */
  loading: boolean;
  filtersActive: boolean;
  selectedId: string | null;
  settings: Settings;
  onSelectFlight: (flight: Flight) => void;
  onClearFilters: () => void;
}) {
  const [sort, setSort] = useState<SortKey>("altitude");
  const [reversed, setReversed] = useState(false);
  const sorted = useMemo(
    () =>
      flights
        .toSorted((a, b) => {
          const urgency =
            Number(emergencyLabel(b.squawk) !== null) - Number(emergencyLabel(a.squawk) !== null);
          return urgency || SORTS[sort].compare(a, b) * (reversed ? -1 : 1);
        })
        .slice(0, LIST_LENGTH),
    [flights, sort, reversed],
  );

  if (loading) {
    return <p className="px-4 pb-4 text-sm text-muted">Waiting for the first positions…</p>;
  }
  if (sorted.length === 0) {
    return (
      <div className="px-4 pb-4 text-sm text-muted">
        <p>
          {filtersActive
            ? "No aircraft here match your filters."
            : "No aircraft in this part of the map. Zoom out or move the map to find some."}
        </p>
        {filtersActive && (
          <button type="button" onClick={onClearFilters} className="mt-3 font-bold underline underline-offset-2 hover:no-underline">
            Clear filters
          </button>
        )}
      </div>
    );
  }

  return (
    <>
      <ColumnHeads
        settings={settings}
        sort={sort}
        reversed={reversed}
        onSort={(key) => {
          setReversed(sort === key && !reversed);
          setSort(key);
        }}
      />
      <ul className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
        {sorted.map((flight) => (
          <li key={flight.id}>
            <FlightRow
              flight={flight}
              settings={settings}
              aria-current={flight.id === selectedId}
              onClick={() => onSelectFlight(flight)}
            />
          </li>
        ))}
        {flights.length > sorted.length && (
          <li className="p-4 text-xs text-muted">
            Showing {sorted.length} of {formatCount(flights.length)}. Zoom in to narrow the list.
          </li>
        )}
      </ul>
    </>
  );
}
