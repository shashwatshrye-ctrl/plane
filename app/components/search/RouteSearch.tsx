"use client";

import { useEffect, useId, useMemo, useState } from "react";
import type { RouteSearchState } from "../../hooks/useRouteSearch";
import { airportCode, searchAirports } from "../../lib/airports";
import { FlightRow } from "../lists/FlightList";
import { Icon } from "../ui/Icon";
import type { Airport, Flight, Settings } from "../../lib/types";

interface RouteSearchProps {
  search: RouteSearchState;
  settings: Settings;
  selectedId: string | null;
  /** False while parts of the world are still loading. */
  complete: boolean;
  /** Either airport was changed by hand. */
  onAirportChange: () => void;
  onSelectFlight: (flight: Flight) => void;
}

export default function RouteSearch({
  search,
  settings,
  selectedId,
  complete,
  onAirportChange,
  onSelectFlight,
}: RouteSearchProps) {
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
      <Results {...{ search, settings, selectedId, complete, onSelectFlight }} />
    </div>
  );
}

function Results({
  search,
  settings,
  selectedId,
  complete,
  onSelectFlight,
}: Omit<RouteSearchProps, "onAirportChange">) {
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

function AirportField({
  label,
  airports,
  value,
  onChange,
}: {
  label: string;
  airports: Airport[] | null;
  value: Airport | null;
  onChange: (airport: Airport | null) => void;
}) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const options = useMemo(
    () => (draft && airports ? searchAirports(airports, draft) : []),
    [airports, draft],
  );
  const active = Math.min(activeIndex, options.length - 1);

  function choose(airport: Airport) {
    onChange(airport);
    setDraft(null);
  }

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      if (options.length) setActiveIndex((active + step + options.length) % options.length);
    } else if (event.key === "Enter" && options[active]) {
      event.preventDefault();
      choose(options[active]);
    } else if (event.key === "Escape" && draft !== null) {
      event.stopPropagation();
      setDraft(null);
    }
  }

  return (
    <div className="relative">
      <label className="field flex h-11 items-center text-sm focus-within:outline-2 focus-within:outline-ink">
        <span className="w-14 shrink-0 pl-3 text-muted">{label}</span>
        <input
          type="text"
          role="combobox"
          aria-expanded={options.length > 0}
          aria-controls={id}
          aria-autocomplete="list"
          aria-activedescendant={options.length ? `${id}-${active}` : undefined}
          autoComplete="off"
          spellCheck={false}
          placeholder="City or airport code"
          value={draft ?? (value ? `${value.city} (${airportCode(value)})` : "")}
          onFocus={(event) => event.target.select()}
          onChange={(event) => {
            setDraft(event.target.value);
            setActiveIndex(0);
            if (!event.target.value) onChange(null);
          }}
          onBlur={() => setDraft(null)}
          onKeyDown={onKeyDown}
          className="h-full min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted md:text-sm"
        />
        {value && (
          <button
            type="button"
            onClick={() => {
              onChange(null);
              setDraft(null);
            }}
            aria-label={`Clear ${label.toLowerCase()}`}
            className="grid size-10 shrink-0 place-items-center text-muted hover:text-ink"
          >
            <Icon name="close" />
          </button>
        )}
      </label>
      {draft?.trim() && (
        <ul id={id} role="listbox" aria-label={`Airports, ${label.toLowerCase()}`} className="panel absolute inset-x-0 top-full z-20 mt-1 overflow-hidden py-1 text-sm">
          {options.map((airport, index) => (
            <li
              key={airport.icao}
              id={`${id}-${index}`}
              role="option"
              aria-selected={index === active}
              // Before blur, which would close the list first.
              onPointerDown={(event) => {
                event.preventDefault();
                choose(airport);
              }}
              className="flex items-baseline gap-3 px-3 py-2 hover:bg-sunk aria-selected:bg-sunk"
            >
              <strong className="w-10 shrink-0">{airportCode(airport)}</strong>
              <span className="min-w-0 truncate">
                {airport.city} <span className="text-muted">{airport.name}</span>
              </span>
            </li>
          ))}
          {options.length === 0 && (
            <li className="px-3 py-2 text-muted">
              {airports ? "No airport matches that." : "Loading airports…"}
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
