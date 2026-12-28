"use client";

import { useMemo } from "react";
import { PALETTE } from "../../lib/altitudeScale";
import { formatCount, formatSpeed } from "../../lib/format";
import { trafficStats } from "../../lib/traffic";
import { activeBand, bandLabel, toggleBand, toggleCountry, trafficRows } from "../../lib/trafficFilter";
import type { Filters, Flight, Settings } from "../../lib/types";
import BarList from "../ui/BarList";

export default function TrafficSummary({
  flights,
  matching,
  filters,
  onFilter,
  settings,
}: {
  /** Everything there is to pick from. */
  flights: Flight[];
  /** What the filters leave of it. */
  matching: Flight[];
  filters: Filters;
  onFilter: (change: Partial<Filters>) => void;
  settings: Settings;
}) {
  const stats = useMemo(() => trafficStats(matching), [matching]);
  const rows = useMemo(() => trafficRows(flights, filters), [flights, filters]);
  const { altitudeUnit, speedUnit } = settings;
  const band = activeBand(filters);

  return (
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4">
      <p className="text-4xl leading-none tabular-nums">{formatCount(stats.airborne)}</p>
      <p className="mt-2 text-sm text-muted">
        in the air. {formatCount(stats.climbing)} are climbing and{" "}
        {formatCount(stats.descending)} descending, at {formatSpeed(stats.speed, speedUnit)} on
        average.
      </p>
      <p className="mt-4 text-sm">Pick a row to see only those planes on the map.</p>
      <BarList
        title="By altitude"
        rows={rows.bands
          .map((total, index) => ({
            label: bandLabel(index, altitudeUnit),
            total,
            color: PALETTE.altitude[index],
            selected: index === band,
            onSelect: () => onFilter(toggleBand(filters, index)),
          }))
          .toReversed()}
      />
      <BarList
        title="By country of registration"
        rows={rows.countries.map(([country, total]) => ({
          label: country,
          total,
          color: "var(--muted)",
          selected: country === filters.country,
          onSelect: () => onFilter(toggleCountry(filters, country)),
        }))}
      />
    </div>
  );
}
