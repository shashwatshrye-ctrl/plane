"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { LiveFeed } from "../hooks/useLiveFlights";
import type { RouteSearchState } from "../hooks/useRouteSearch";
import { searchFlights } from "../lib/aircraft";
import { airportCode } from "../lib/airports";
import { formatCount } from "../lib/format";
import { ColumnHeads, FlightRow, FlightsInView, TrafficSummary } from "./FlightList";
import { Icon, PlaneIcon } from "./Icon";
import RouteSearch from "./RouteSearch";
import type { Flight, Settings } from "./types";

type Tab = "flights" | "route" | "traffic";
const TABS: [Tab, string][] = [
  ["flights", "In view"],
  ["route", "Airports"],
  ["traffic", "Traffic"],
];

interface SearchPanelProps {
  feed: LiveFeed;
  /** Aircraft inside the visible map area, after filters. */
  flightsInView: Flight[];
  /** Every aircraft that passes the filters. */
  flights: Flight[];
  filtersActive: boolean;
  routeSearch: RouteSearchState;
  selectedId: string | null;
  settings: Settings;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelectFlight: (flight: Flight) => void;
  onClearFilters: () => void;
  onHome: () => void;
}

export default function SearchPanel(props: SearchPanelProps) {
  const { feed, settings, selectedId, open, onOpenChange, onSelectFlight } = props;
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [tab, setTab] = useState<Tab>("flights");
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();

  const searching = query.trim() !== "";
  const results = useMemo(() => searchFlights(feed.flights, query, 40), [feed.flights, query]);
  const active = Math.min(activeIndex, results.length - 1);
  const loading = feed.snapshotAt === null;

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "/" || event.ctrlKey || event.metaKey) return;
      if ((event.target as HTMLElement).closest("input, select, textarea, dialog")) return;
      event.preventDefault();
      inputRef.current?.focus();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [active, listId]);

  function choose(flight: Flight | undefined) {
    if (!flight) return;
    onSelectFlight(flight);
    setQuery("");
    inputRef.current?.blur();
  }

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      if (results.length) setActiveIndex((active + step + results.length) % results.length);
    } else if (event.key === "Enter") {
      choose(results[active]);
    } else if (event.key === "Escape") {
      event.stopPropagation();
      if (query) setQuery("");
      else {
        onOpenChange(false);
        inputRef.current?.blur();
      }
    }
  }

  const { from, to, results: routed, clear } = props.routeSearch;
  const showing = open || searching;

  return (
    <>
      <div className="panel pointer-events-auto flex h-12 shrink-0 items-center rounded-full! pl-1.5 pr-1.5 focus-within:outline-2 focus-within:outline-ink">
        <button
          type="button"
          onClick={props.onHome}
          aria-label="Plane Tracker, back to the world view"
          title="Back to the world view"
          className="grid size-9 shrink-0 place-items-center rounded-full text-accent hover:bg-sunk"
        >
          <PlaneIcon className="size-5" heading={45} />
        </button>
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-label="Search flights"
          aria-expanded={searching}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={searching && active >= 0 ? `${listId}-${active}` : undefined}
          autoComplete="off"
          spellCheck={false}
          value={query}
          onFocus={() => onOpenChange(true)}
          onClick={() => onOpenChange(true)}
          onChange={(event) => {
            setQuery(event.target.value);
            setActiveIndex(0);
          }}
          onKeyDown={onKeyDown}
          placeholder="Flight, registration or type"
          className="h-full min-w-0 flex-1 bg-transparent px-2 text-base outline-none placeholder:text-muted"
        />
        {showing ? (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              onOpenChange(false);
            }}
            aria-label="Close search"
            className="grid size-9 shrink-0 place-items-center rounded-full text-muted hover:bg-sunk hover:text-ink"
          >
            <Icon name="close" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => inputRef.current?.focus()}
            aria-label="Search"
            className="grid size-9 shrink-0 place-items-center rounded-full text-muted hover:bg-sunk hover:text-ink"
          >
            <Icon name="search" className="size-5" />
          </button>
        )}
      </div>

      {!showing && props.routeSearch.active && (
        <div className="panel pointer-events-auto flex h-10 max-w-full shrink-0 items-center self-start rounded-full! pl-4 pr-1 text-sm">
          <button type="button" onClick={() => onOpenChange(true)} className="truncate hover:underline">
            <strong>
              {from && to
                ? `${airportCode(from)} to ${airportCode(to)}`
                : from
                  ? `From ${airportCode(from)}`
                  : `To ${to ? airportCode(to) : ""}`}
            </strong>
            <span className="ml-2 text-muted">
              {routed.length === 1 ? "1 flight" : `${routed.length} flights`}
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
      )}

      {showing && (
        <div className="panel pointer-events-auto flex min-h-0 flex-col overflow-hidden">
          {searching ? (
            <div className="flex min-h-0 flex-col">
              {results.length > 0 && <ColumnHeads settings={settings} />}
              <div id={listId} role="listbox" aria-label="Matching flights" className="overflow-y-auto overscroll-contain p-2">
                {results.map((flight, index) => (
                  <FlightRow
                    key={flight.id}
                    id={`${listId}-${index}`}
                    role="option"
                    aria-selected={index === active}
                    tabIndex={-1}
                    flight={flight}
                    settings={settings}
                    highlighted={index === active}
                    onClick={() => choose(flight)}
                  />
                ))}
                {results.length === 0 && (
                  <p className="p-3 text-sm text-muted">
                    Nothing in the air matches “{query.trim()}”. For a city or airport, use the
                    Airports tab.
                  </p>
                )}
              </div>
            </div>
          ) : (
            <>
              <div className="field m-3 mb-1 flex shrink-0 rounded-full! p-1">
                {TABS.map(([name, label]) => (
                  <button
                    key={name}
                    type="button"
                    aria-pressed={tab === name}
                    onClick={() => setTab(name)}
                    className="h-8 flex-1 rounded-full text-sm text-muted hover:text-ink aria-pressed:bg-surface aria-pressed:font-bold aria-pressed:text-ink"
                  >
                    {label}
                    {name === "flights" && (
                      <span className="ml-1.5 font-normal tabular-nums text-muted">
                        {formatCount(props.flightsInView.length)}
                      </span>
                    )}
                  </button>
                ))}
              </div>
              {loading ? (
                <p className="p-4 text-sm text-muted">Waiting for the first positions…</p>
              ) : tab === "flights" ? (
                <FlightsInView
                  flights={props.flightsInView}
                  filtersActive={props.filtersActive}
                  selectedId={selectedId}
                  settings={settings}
                  onSelectFlight={onSelectFlight}
                  onClearFilters={props.onClearFilters}
                />
              ) : tab === "route" ? (
                <RouteSearch
                  search={props.routeSearch}
                  settings={settings}
                  selectedId={selectedId}
                  complete={feed.loaded === 1}
                  onSelectFlight={onSelectFlight}
                />
              ) : (
                <TrafficSummary flights={props.flights} filtersActive={props.filtersActive} settings={settings} />
              )}
            </>
          )}
        </div>
      )}
    </>
  );
}
