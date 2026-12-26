"use client";

import { useMemo, useState, type ComponentProps } from "react";
import { categoryName, emergencyLabel } from "../../lib/aircraft";
import { ALTITUDE_BANDS, altitudeBand, altitudeColor, mapPalette } from "../../lib/altitudeScale";
import { convertAltitude, convertSpeed, formatCount, formatSpeed } from "../../lib/format";
import { PlaneIcon } from "../ui/Icon";
import type { Flight, Settings } from "../../lib/types";

const LIST_LENGTH = 60;

/** Each compares in the order shown on the first click. */
const SORTS = {
  callsign: { label: "Flight", compare: (a: Flight, b: Flight) => a.callsign.localeCompare(b.callsign) },
  aircraft: {
    label: "Aircraft",
    // "zzzz" sorts unknown types after every real one.
    compare: (a: Flight, b: Flight) => (a.typeCode ?? "zzzz").localeCompare(b.typeCode ?? "zzzz"),
  },
  altitude: { label: "Altitude", compare: (a: Flight, b: Flight) => (b.altitudeFt ?? -1) - (a.altitudeFt ?? -1) },
  speed: { label: "Speed", compare: (a: Flight, b: Flight) => (b.speedKts ?? -1) - (a.speedKts ?? -1) },
};
type SortKey = keyof typeof SORTS;

const COLUMNS = "grid grid-cols-[1.25rem_minmax(0,1fr)_4rem_4rem_2.75rem] gap-x-2 px-3";

/** The icon is the one on the map: same colour, same heading. */
export function FlightRow({
  flight,
  settings,
  highlighted = false,
  note,
  ...button
}: {
  flight: Flight;
  settings: Settings;
  highlighted?: boolean;
  /** Shown under the callsign in place of the country. */
  note?: string;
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
      className={`group ${COLUMNS} w-full items-center rounded-xl py-2 text-left text-sm -outline-offset-2 hover:bg-sunk aria-[current=true]:bg-sunk ${
        highlighted ? "bg-sunk" : ""
      }`}
    >
      <span style={{ color }} className="group-aria-[current=true]:text-accent!">
        <PlaneIcon heading={flight.heading ?? 0} className="size-4.5" />
      </span>
      <span className="min-w-0">
        <span className="block truncate font-bold">
          {flight.callsign}
        </span>
        <span className={`block truncate text-xs ${emergency ? "font-bold text-danger" : "text-muted"}`}>
          {emergency ?? note ?? flight.country ?? "Unknown country"}
        </span>
      </span>
      <span className="min-w-0">
        <span className="block truncate">{flight.typeCode ?? categoryName(flight.category) ?? "—"}</span>
        <span className="block truncate text-xs text-muted">{flight.registration}</span>
      </span>
      <span className="whitespace-nowrap text-right tabular-nums">
        {Math.abs(rate) >= 300 && (
          <span aria-label={rate > 0 ? "climbing" : "descending"} className="text-muted">
            {rate > 0 ? "↑ " : "↓ "}
          </span>
        )}
        {flight.onGround
          ? "Ground"
          : flight.altitudeFt === null
            ? "—"
            : formatCount(convertAltitude(flight.altitudeFt, settings.altitudeUnit))}
      </span>
      <span className="whitespace-nowrap text-right tabular-nums">
        {flight.speedKts === null
          ? "—"
          : formatCount(Math.round(convertSpeed(flight.speedKts, settings.speedUnit)))}
      </span>
    </button>
  );
}

/** Names the columns and their units; without `onSort` they are plain labels. */
export function ColumnHeads({
  settings,
  sort,
  reversed = false,
  onSort,
}: {
  settings: Settings;
  sort?: SortKey;
  reversed?: boolean;
  onSort?: (key: SortKey) => void;
}) {
  const units: Partial<Record<SortKey, string>> = {
    altitude: settings.altitudeUnit,
    speed: settings.speedUnit,
  };
  return (
    <div role="group" aria-label="Columns" className={`${COLUMNS} mx-2 border-b border-line pr-5 text-xs`}>
      {(Object.keys(SORTS) as SortKey[]).map((key) => {
        const alphabetical = key === "callsign" || key === "aircraft";
        return (
          <button
            key={key}
            type="button"
            disabled={!onSort}
            aria-pressed={onSort && sort === key}
            onClick={() => onSort?.(key)}
            className={`whitespace-nowrap py-1.5 leading-tight text-muted enabled:hover:text-ink aria-pressed:font-bold aria-pressed:text-ink ${
              alphabetical ? "text-left" : "text-right"
            } ${key === "callsign" ? "col-start-2" : ""}`}
          >
            {SORTS[key].label}
            <span className="block font-normal text-muted">
              {units[key]}
              {onSort && sort === key && (
                <span aria-hidden="true" className="text-ink"> {reversed === alphabetical ? "↓" : "↑"}</span>
              )}
              &nbsp;
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function FlightsInView({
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
      <ul className="space-y-1.5 text-xs">
        {rows.map(({ label, total, color }) => (
          <li key={label} className="grid grid-cols-[6.5rem_minmax(0,1fr)_2.5rem] items-center gap-2">
            <span className="truncate" title={label}>{label}</span>
            <span className="h-2.5 rounded-full" style={{ width: `${(total / most) * 100}%`, backgroundColor: color }} />
            <span className="text-right tabular-nums text-muted">{formatCount(total)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
