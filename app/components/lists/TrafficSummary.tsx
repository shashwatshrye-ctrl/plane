"use client";

import { useMemo } from "react";
import { ALTITUDE_BANDS, mapPalette } from "../../lib/altitudeScale";
import { convertAltitude, formatCount, formatSpeed } from "../../lib/format";
import { trafficStats } from "../../lib/traffic";
import type { Flight, Settings } from "../../lib/types";
import BarList from "../ui/BarList";

export default function TrafficSummary({
  flights,
  filtersActive,
  settings,
}: {
  flights: Flight[];
  filtersActive: boolean;
  settings: Settings;
}) {
  const palette = mapPalette(settings.mapType);
  const stats = useMemo(() => trafficStats(flights), [flights]);

  const { altitudeUnit, speedUnit } = settings;
  const thousands = (feet: number) =>
    `${formatCount(Math.round(convertAltitude(feet, altitudeUnit) / 1000))}k`;
  const bandLabel = (index: number) => {
    const from = ALTITUDE_BANDS[index];
    const to = ALTITUDE_BANDS[index + 1];
    if (index === 0) return `Below ${thousands(to)} ${altitudeUnit}`;
    return to ? `${thousands(from)} to ${thousands(to)}` : `${thousands(from)} and up`;
  };

  return (
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4">
      <p className="text-sm text-muted">
        <strong className="text-lg text-ink">{formatCount(stats.airborne)}</strong> aircraft in the air
        {filtersActive ? " match your filters" : ""}: {formatCount(stats.climbing)} climbing and{" "}
        {formatCount(stats.descending)} descending, at {formatSpeed(stats.speed, speedUnit)} on average.
      </p>
      <BarList
        title="By altitude"
        rows={stats.bands
          .map((total, index) => ({ label: bandLabel(index), total, color: palette.altitude[index] }))
          .toReversed()}
      />
      <BarList
        title="By country of registration"
        rows={stats.countries.map(([label, total]) => ({ label, total, color: "var(--muted)" }))}
      />
    </div>
  );
}
