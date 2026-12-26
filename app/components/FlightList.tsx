"use client";

import { useMemo, useState, type ComponentProps } from "react";
import { emergencyLabel } from "../lib/aircraft";
import { ALTITUDE_BANDS, altitudeBand, altitudeColor, mapPalette } from "../lib/altitudeScale";
import { convertAltitude, formatAltitude, formatCount, formatSpeed } from "../lib/format";
import type { Flight, Settings } from "./types";

const LIST_LENGTH = 60;

const SORTS = {
  altitude: { label: "Highest", compare: (a: Flight, b: Flight) => (b.altitudeFt ?? -1) - (a.altitudeFt ?? -1) },
  speed: { label: "Fastest", compare: (a: Flight, b: Flight) => (b.speedKts ?? -1) - (a.speedKts ?? -1) },
  climb: { label: "Climbing fastest", compare: (a: Flight, b: Flight) => (b.verticalRateFpm ?? -1e6) - (a.verticalRateFpm ?? -1e6) },
  callsign: { label: "Callsign A–Z", compare: (a: Flight, b: Flight) => a.callsign.localeCompare(b.callsign) },
};
type SortKey = keyof typeof SORTS;

/** Laid out like the paper strips controllers use: one ruled line per flight. */
export function FlightRow({
  flight,
  settings,
  highlighted = false,
  ...button
}: {
  flight: Flight;
  settings: Settings;
  highlighted?: boolean;
} & ComponentProps<"button">) {
  const emergency = emergencyLabel(flight.squawk);
  const palette = mapPalette(settings.mapType);
  const color = emergency
    ? palette.emergency
    : flight.onGround
      ? palette.ground
      : altitudeColor(flight.altitudeFt, palette);
  const rate = flight.onGround ? 0 : (flight.verticalRateFpm ?? 0);
  return (
    <button
      type="button"
      {...button}
      className={`grid w-full grid-cols-[0.5rem_minmax(0,1fr)_5.5rem_4.75rem] items-stretch border-b border-line text-left -outline-offset-2 hover:bg-sunk aria-[current=true]:bg-accent aria-[current=true]:text-accent-ink ${
        highlighted ? "bg-sunk" : ""
      }`}
    >
      <span style={{ backgroundColor: color }} />
      <span className="min-w-0 px-3 py-2">
        <span className="block truncate font-mono text-sm font-bold">{flight.callsign}</span>
        <span className={`block truncate text-xs ${emergency ? "font-bold text-danger" : "opacity-75"}`}>
          {emergency ?? flight.country ?? "Unknown country"}
        </span>
      </span>
      <span className="flex items-center justify-end gap-1 border-l border-line px-2 text-xs tabular-nums">
        {Math.abs(rate) >= 300 && (
          <span aria-label={rate > 0 ? "climbing" : "descending"}>{rate > 0 ? "↑" : "↓"}</span>
        )}
        {flight.onGround ? "Ground" : formatAltitude(flight.altitudeFt, settings.altitudeUnit)}
      </span>
      <span className="flex items-center justify-end border-l border-line px-2 text-xs tabular-nums">
        {formatSpeed(flight.speedKts, settings.speedUnit)}
      </span>
    </button>
  );
}

export function FlightsInView({
  flights,
  filtersActive,
  selectedId,
  settings,
  onSelectFlight,
  onClearFilters,
}: {
  flights: Flight[];
  filtersActive: boolean;
  selectedId: string | null;
  settings: Settings;
  onSelectFlight: (flight: Flight) => void;
  onClearFilters: () => void;
}) {
  const [sort, setSort] = useState<SortKey>("altitude");
  const sorted = useMemo(
    () =>
      flights
        .toSorted((a, b) => {
          const urgency =
            Number(emergencyLabel(b.squawk) !== null) - Number(emergencyLabel(a.squawk) !== null);
          return urgency || SORTS[sort].compare(a, b);
        })
        .slice(0, LIST_LENGTH),
    [flights, sort],
  );

  if (sorted.length === 0) {
    return (
      <div className="p-4 text-sm text-muted">
        <p>
          {filtersActive
            ? "No aircraft here match your filters."
            : "No aircraft in this part of the map. Zoom out or move the map to find some."}
        </p>
        {filtersActive && (
          <button type="button" onClick={onClearFilters} className="mt-3 font-bold text-accent hover:underline">
            Clear filters
          </button>
        )}
      </div>
    );
  }

  return (
    <>
      <label className="flex items-center justify-between border-b border-line bg-sunk px-4 py-1.5 text-xs text-muted">
        Sort by
        <select
          value={sort}
          onChange={(event) => setSort(event.target.value as SortKey)}
          className="bg-sunk py-1 text-right text-xs text-ink"
        >
          {Object.entries(SORTS).map(([key, { label }]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <ul className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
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

export function TrafficSummary({
  flights,
  filtersActive,
  settings,
}: {
  flights: Flight[];
  filtersActive: boolean;
  settings: Settings;
}) {
  const palette = mapPalette(settings.mapType);
  const stats = useMemo(() => {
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
  }, [flights]);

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
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">
      <p className="text-3xl font-bold">{formatCount(stats.airborne)}</p>
      <p className="text-sm text-muted">
        aircraft in the air{filtersActive ? " that match your filters" : " in the live feed"}
      </p>
      <dl className="mt-4 grid grid-cols-3 border-y border-line text-sm">
        {[
          ["Climbing", formatCount(stats.climbing)],
          ["Descending", formatCount(stats.descending)],
          ["Mean speed", formatSpeed(stats.speed, speedUnit)],
        ].map(([label, value]) => (
          <div key={label} className="border-line py-2 not-first:border-l not-first:pl-3">
            <dt className="text-xs text-muted">{label}</dt>
            <dd className="font-bold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <BarList
        title="By altitude"
        rows={stats.bands
          .map((total, index) => ({ label: bandLabel(index), total, color: palette.altitude[index] }))
          .toReversed()}
      />
      <BarList
        title="By country of registration"
        rows={stats.countries.map(([label, total]) => ({ label, total, color: "var(--sky)" }))}
      />
    </div>
  );
}

function BarList({
  title,
  rows,
}: {
  title: string;
  rows: { label: string; total: number; color: string }[];
}) {
  const most = Math.max(1, ...rows.map((row) => row.total));
  return (
    <section className="mt-6">
      <h3 className="mb-2 text-sm font-bold">{title}</h3>
      <ul className="space-y-2">
        {rows.map(({ label, total, color }) => (
          <li key={label} className="text-xs">
            <div className="mb-1 flex justify-between gap-3">
              <span className="truncate">{label}</span>
              <span className="tabular-nums text-muted">{formatCount(total)}</span>
            </div>
            <div className="h-2 rounded-r-xs" style={{ width: `${(total / most) * 100}%`, backgroundColor: color }} />
          </li>
        ))}
      </ul>
    </section>
  );
}
