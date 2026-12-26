"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { LiveFeed } from "../hooks/useLiveFlights";
import type { RouteSearchState } from "../hooks/useRouteSearch";
import { searchFlights } from "../lib/aircraft";
import { formatAge, formatCount } from "../lib/format";
import { ColumnHeads, FlightRow, FlightsInView, TrafficSummary } from "./FlightList";
import { Icon, PlaneIcon } from "./Icon";
import RouteSearch from "./RouteSearch";
import type { Flight, Settings } from "./types";

interface SidebarProps {
  feed: LiveFeed;
  airborneCount: number;
  /** Aircraft inside the visible map area, after filters. */
  flightsInView: Flight[];
  /** Every aircraft that passes the filters. */
  flights: Flight[];
  filtersActive: boolean;
  routeSearch: RouteSearchState;
  selectedId: string | null;
  settings: Settings;
  refreshing: boolean;
  /** Phones only: the list covers the map while open. */
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRefresh: () => void;
  onSelectFlight: (flight: Flight) => void;
  onClearFilters: () => void;
  onHome: () => void;
}

export default function Sidebar(props: SidebarProps) {
  const { feed, settings, selectedId, open, onOpenChange, onSelectFlight } = props;
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [tab, setTab] = useState<"flights" | "route" | "traffic">("flights");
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
      else inputRef.current?.blur();
    }
  }

  /** The map only shows one route while its search is open. */
  function showTab(next: typeof tab) {
    if (next !== "route") props.routeSearch.clear();
    setTab(next);
  }

  const tabClass =
    "-mb-px mr-5 border-b-2 border-transparent py-2.5 text-sm text-muted hover:text-ink aria-pressed:border-ink aria-pressed:font-bold aria-pressed:text-ink";

  return (
    <div className="z-20 flex shrink-0 flex-col border-line bg-surface max-md:border-b md:w-88 xl:w-104 md:border-r">
      <header className="flex items-center gap-3 pr-3 md:block md:p-4 md:pt-0">
        <div className="flex items-center justify-between bg-accent text-accent-ink max-md:self-stretch md:-mx-4 md:mb-4 md:px-4 md:py-3">
          <button
            type="button"
            onClick={props.onHome}
            aria-label="Plane Tracker, back to the world view"
            className="flex items-center gap-2 text-xl font-bold leading-none max-md:size-16 max-md:justify-center"
          >
            <PlaneIcon className="size-6 md:hidden" heading={45} />
            <span className="max-md:hidden">Plane Tracker</span>
          </button>
          <Clock />
        </div>
        <div className="relative min-w-0 flex-1">
          <Icon name="search" className="pointer-events-none absolute left-3 top-3 size-4 text-muted" />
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
            onChange={(event) => {
              setQuery(event.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={onKeyDown}
            placeholder="Callsign, registration or type"
            className="field h-10 w-full pl-9 pr-9 text-base placeholder:text-muted md:text-sm"
          />
          {query ? (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                inputRef.current?.focus();
              }}
              aria-label="Clear search"
              className="absolute right-0 top-0 grid size-10 place-items-center text-muted hover:text-ink"
            >
              <Icon name="close" />
            </button>
          ) : (
            <kbd className="pointer-events-none absolute right-2.5 top-2.5 hidden border border-line px-1.5 text-xs text-muted md:block">
              /
            </kbd>
          )}
        </div>
        <FeedStatus {...props} />
        {feed.loaded > 0 && feed.loaded < 1 && (
          <p role="status" className="mt-2 text-xs text-muted max-md:hidden">
            Loading the rest of the world, {Math.round(feed.loaded * 100)}% done.
          </p>
        )}
      </header>

      <div
        className={`min-h-0 flex-1 flex-col border-t border-line bg-surface max-md:absolute max-md:inset-x-0 max-md:bottom-14 max-md:top-16 md:flex ${
          open || searching ? "flex" : "max-md:hidden"
        }`}
      >
        {searching ? (
          <div id={listId} role="listbox" aria-label="Matching flights" className="overflow-y-auto overscroll-contain">
            {results.length > 0 && <ColumnHeads settings={settings} />}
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
              <p className="p-4 text-sm text-muted">
                No aircraft in the live feed matches “{query.trim()}”.
              </p>
            )}
          </div>
        ) : (
          <>
            <div className="flex border-b border-line pl-4">
              <button type="button" aria-pressed={tab === "flights"} onClick={() => showTab("flights")} className={tabClass}>
                In view <span className="font-normal tabular-nums">{formatCount(props.flightsInView.length)}</span>
              </button>
              <button type="button" aria-pressed={tab === "route"} onClick={() => showTab("route")} className={tabClass}>
                Airports
              </button>
              <button type="button" aria-pressed={tab === "traffic"} onClick={() => showTab("traffic")} className={tabClass}>
                Traffic
              </button>
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                aria-label="Close flight list"
                className="ml-auto grid w-12 place-items-center text-muted md:hidden"
              >
                <Icon name="close" className="size-5" />
              </button>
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
              <TrafficSummary
                flights={props.flights}
                filtersActive={props.filtersActive}
                settings={settings}
              />
            )}
          </>
        )}
      </div>
    </div>
  );
}

function useNow() {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

function Clock() {
  return (
    <time className="hidden text-sm tabular-nums md:block">
      {new Date(useNow()).toISOString().slice(11, 19)} UTC
    </time>
  );
}

function FeedStatus({
  feed,
  airborneCount,
  refreshing,
  onRefresh,
}: Pick<SidebarProps, "feed" | "airborneCount" | "refreshing" | "onRefresh">) {
  const now = useNow();
  const age = feed.snapshotAt === null ? null : (now - feed.snapshotAt) / 1000;
  const delayed = feed.failed || feed.stale || (age !== null && age > 120);
  const label =
    age === null
      ? feed.failed
        ? "No connection, retrying"
        : "Connecting…"
      : `${delayed ? "Delayed, updated" : "Updated"} ${formatAge(age)}`;

  return (
    <div className="flex shrink-0 items-center justify-between text-xs md:mt-3">
      <p className="flex items-center gap-2 text-muted">
        <span
          className={`size-2 rounded-full ${delayed ? "bg-danger" : age === null ? "bg-line" : "bg-good"}`}
        />
        {age !== null && (
          <span className="text-sm font-bold tabular-nums text-ink">{formatCount(airborneCount)}</span>
        )}
        <span className={`max-md:sr-only ${delayed ? "text-danger" : ""}`}>
          {age === null ? label : `in the air. ${label}`}
        </span>
      </p>
      <button
        type="button"
        onClick={onRefresh}
        disabled={refreshing}
        aria-label="Refresh flights"
        title="Refresh flights"
        className="-my-2 -mr-2 grid size-9 place-items-center text-muted hover:text-ink disabled:opacity-60 max-md:hidden"
      >
        <Icon name="refresh" className={`size-4 ${refreshing ? "animate-spin" : ""}`} />
      </button>
    </div>
  );
}
