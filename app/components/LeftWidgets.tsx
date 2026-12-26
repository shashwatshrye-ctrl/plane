"use client";

import { useMemo, useState } from "react";
import { emergencyLabel } from "../lib/aircraft";
import { altitudeColor, EMERGENCY_COLOR, GROUND_COLOR } from "../lib/altitudeScale";
import { formatAltitude, formatCount, formatSpeed } from "../lib/format";
import { Icon, PlaneIcon } from "./Icon";
import type { Flight, Settings } from "./types";

const LIST_LENGTH = 60;

const SORTS = {
  altitude: { label: "Highest", compare: (a: Flight, b: Flight) => (b.altitudeFt ?? -1) - (a.altitudeFt ?? -1) },
  speed: { label: "Fastest", compare: (a: Flight, b: Flight) => (b.speedKts ?? -1) - (a.speedKts ?? -1) },
  climb: { label: "Climbing fastest", compare: (a: Flight, b: Flight) => (b.verticalRateFpm ?? -1e6) - (a.verticalRateFpm ?? -1e6) },
  callsign: { label: "Callsign A–Z", compare: (a: Flight, b: Flight) => a.callsign.localeCompare(b.callsign) },
};
type SortKey = keyof typeof SORTS;

interface LeftWidgetsProps {
  /** Aircraft inside the visible map area, after filters. */
  flightsInView: Flight[];
  /** Every aircraft that passes the filters. */
  flights: Flight[];
  loading: boolean;
  filtersActive: boolean;
  selectedId: string | null;
  settings: Settings;
  onSelectFlight: (flight: Flight) => void;
  onClearFilters: () => void;
  onClose: () => void;
}

export default function LeftWidgets(props: LeftWidgetsProps) {
  const [tab, setTab] = useState<"flights" | "traffic">("flights");
  const tabClass = (name: typeof tab) =>
    `border-b-2 px-1 py-2.5 text-sm font-medium ${
      tab === name ? "border-accent text-ink" : "border-transparent text-muted hover:text-ink"
    }`;

  return (
    <>
      <div className="flex items-center gap-4 border-b border-line px-4">
        <button type="button" aria-pressed={tab === "flights"} onClick={() => setTab("flights")} className={tabClass("flights")}>
          In view{" "}
          <span className="tabular-nums text-muted">{formatCount(props.flightsInView.length)}</span>
        </button>
        <button type="button" aria-pressed={tab === "traffic"} onClick={() => setTab("traffic")} className={tabClass("traffic")}>
          Traffic
        </button>
        <button
          type="button"
          onClick={props.onClose}
          aria-label="Close flight list"
          className="-mr-2 ml-auto grid size-9 place-items-center rounded-md text-muted hover:text-ink"
        >
          <Icon name="close" />
        </button>
      </div>
      {tab === "flights" ? <FlightList {...props} /> : <TrafficSummary {...props} />}
    </>
  );
}

function FlightList({
  flightsInView,
  loading,
  filtersActive,
  selectedId,
  settings,
  onSelectFlight,
  onClearFilters,
}: LeftWidgetsProps) {
  const [sort, setSort] = useState<SortKey>("altitude");
  const sorted = useMemo(
    () =>
      flightsInView
        .toSorted((a, b) => {
          const urgency = Number(emergencyLabel(b.squawk) !== null) - Number(emergencyLabel(a.squawk) !== null);
          return urgency || SORTS[sort].compare(a, b);
        })
        .slice(0, LIST_LENGTH),
    [flightsInView, sort],
  );

  if (loading) {
    return <p className="p-4 text-sm text-muted">Waiting for the first positions…</p>;
  }
  if (sorted.length === 0) {
    return (
      <div className="p-4 text-sm text-muted">
        <p>
          {filtersActive
            ? "No aircraft here match your filters."
            : "No aircraft in this part of the map. Zoom out or move the map to find some."}
        </p>
        {filtersActive && (
          <button type="button" onClick={onClearFilters} className="mt-3 font-medium text-accent hover:underline">
            Clear filters
          </button>
        )}
      </div>
    );
  }

  return (
    <>
      <label className="flex items-center justify-between border-b border-line px-4 py-2 text-xs text-muted">
        Sort by
        <select
          value={sort}
          onChange={(event) => setSort(event.target.value as SortKey)}
          className="field px-2 py-1 text-xs"
        >
          {Object.entries(SORTS).map(([key, { label }]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <ul className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-1.5">
        {sorted.map((flight) => {
          const emergency = emergencyLabel(flight.squawk);
          const color = emergency
            ? EMERGENCY_COLOR
            : flight.onGround
              ? GROUND_COLOR
              : altitudeColor(flight.altitudeFt);
          return (
            <li key={flight.id}>
              <button
                type="button"
                onClick={() => onSelectFlight(flight)}
                aria-current={flight.id === selectedId}
                className="flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left hover:bg-raised aria-[current=true]:bg-raised aria-[current=true]:ring-1 aria-[current=true]:ring-select"
              >
                <span style={{ color }}>
                  <PlaneIcon heading={flight.heading ?? 0} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{flight.callsign}</span>
                  <span className={`block truncate text-xs ${emergency ? "text-danger" : "text-muted"}`}>
                    {emergency ?? flight.country ?? "Unknown country"}
                  </span>
                </span>
                <span className="shrink-0 text-right text-xs tabular-nums">
                  <span className="block text-sm">
                    {flight.onGround ? "Ground" : formatAltitude(flight.altitudeFt, settings.altitudeUnit)}
                  </span>
                  <span className="block text-muted">{formatSpeed(flight.speedKts, settings.speedUnit)}</span>
                </span>
              </button>
            </li>
          );
        })}
        {flightsInView.length > sorted.length && (
          <li className="px-3 py-3 text-xs text-muted">
            Showing {sorted.length} of {formatCount(flightsInView.length)}. Zoom in to narrow the list.
          </li>
        )}
      </ul>
    </>
  );
}

function TrafficSummary({ flights, loading, filtersActive, settings }: LeftWidgetsProps) {
  const stats = useMemo(() => {
    const airborne = flights.filter((flight) => !flight.onGround);
    const mean = (values: (number | null)[]) => {
      const known = values.filter((value) => value !== null);
      return known.length ? known.reduce((sum, value) => sum + value, 0) / known.length : null;
    };
    const countries = new Map<string, number>();
    for (const { country } of airborne) {
      if (country) countries.set(country, (countries.get(country) ?? 0) + 1);
    }
    return {
      airborne: airborne.length,
      altitude: mean(airborne.map((flight) => flight.altitudeFt)),
      speed: mean(airborne.map((flight) => flight.speedKts)),
      climbing: airborne.filter((flight) => (flight.verticalRateFpm ?? 0) >= 300).length,
      descending: airborne.filter((flight) => (flight.verticalRateFpm ?? 0) <= -300).length,
      countries: [...countries].sort((a, b) => b[1] - a[1]).slice(0, 8),
    };
  }, [flights]);

  if (loading) {
    return <p className="p-4 text-sm text-muted">Waiting for the first positions…</p>;
  }
  const most = stats.countries[0]?.[1] ?? 1;
  const figures = [
    ["Climbing", formatCount(stats.climbing)],
    ["Descending", formatCount(stats.descending)],
    ["Average altitude", formatAltitude(stats.altitude, settings.altitudeUnit)],
    ["Average speed", formatSpeed(stats.speed, settings.speedUnit)],
  ];

  return (
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">
      <p className="text-3xl font-semibold tracking-tight">{formatCount(stats.airborne)}</p>
      <p className="text-sm text-muted">
        aircraft airborne{filtersActive ? " that match your filters" : " in the live feed"}
      </p>
      <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3">
        {figures.map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-muted">{label}</dt>
            <dd className="text-sm font-medium">{value}</dd>
          </div>
        ))}
      </dl>
      <h3 className="mb-2 mt-6 text-sm font-medium">Where they are registered</h3>
      <ul className="space-y-2">
        {stats.countries.map(([country, total]) => (
          <li key={country} className="text-xs">
            <div className="mb-1 flex justify-between gap-3">
              <span className="truncate">{country}</span>
              <span className="tabular-nums text-muted">{formatCount(total)}</span>
            </div>
            <div className="h-1.5 rounded-r bg-accent" style={{ width: `${(total / most) * 100}%` }} />
          </li>
        ))}
      </ul>
    </div>
  );
}
