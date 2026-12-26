"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { LiveFeed } from "../hooks/useLiveFlights";
import { searchFlights } from "../lib/aircraft";
import { formatAge, formatAltitude, formatCount } from "../lib/format";
import { Icon, PlaneIcon } from "./Icon";
import type { Flight, Settings } from "./types";

interface TopNavBarProps {
  feed: LiveFeed;
  airborneCount: number;
  refreshing: boolean;
  settings: Settings;
  onRefresh: () => void;
  onSelectFlight: (flight: Flight) => void;
  onHome: () => void;
}

export default function TopNavBar({
  feed,
  airborneCount,
  refreshing,
  settings,
  onRefresh,
  onSelectFlight,
  onHome,
}: TopNavBarProps) {
  return (
    <header className="relative z-30 flex h-14 shrink-0 items-center gap-3 border-b border-line bg-surface px-3 md:gap-6 md:px-4">
      <button
        type="button"
        onClick={onHome}
        aria-label="Plane Tracker, back to the world view"
        className="flex items-center gap-2 rounded-md text-base font-semibold tracking-tight"
      >
        <PlaneIcon className="size-6 text-accent" heading={45} />
        <span className="hidden sm:inline">Plane Tracker</span>
      </button>
      <Search flights={feed.flights} settings={settings} onSelectFlight={onSelectFlight} />
      <FeedStatus
        feed={feed}
        airborneCount={airborneCount}
        refreshing={refreshing}
        onRefresh={onRefresh}
      />
    </header>
  );
}

function Search({
  flights,
  settings,
  onSelectFlight,
}: {
  flights: Flight[];
  settings: Settings;
  onSelectFlight: (flight: Flight) => void;
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const results = useMemo(() => searchFlights(flights, query), [flights, query]);
  const active = Math.min(activeIndex, results.length - 1);
  const showResults = open && query.trim() !== "";

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement;
      if (event.key !== "/" || event.ctrlKey || event.metaKey) return;
      if (target.closest("input, select, textarea, dialog")) return;
      event.preventDefault();
      inputRef.current?.focus();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  function choose(flight: Flight | undefined) {
    if (!flight) return;
    onSelectFlight(flight);
    setQuery("");
    setOpen(false);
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

  return (
    <div className="relative mx-auto min-w-0 max-w-md flex-1">
      <Icon name="search" className="pointer-events-none absolute left-3 top-2.5 size-4 text-muted" />
      <input
        ref={inputRef}
        type="text"
        role="combobox"
        aria-label="Search flights"
        aria-expanded={showResults}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showResults && active >= 0 ? `${listId}-${active}` : undefined}
        autoComplete="off"
        spellCheck={false}
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setActiveIndex(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
        placeholder="Search callsign or country"
        className="field h-9 w-full pl-9 pr-9 text-base placeholder:text-muted md:text-sm"
      />
      <kbd className="pointer-events-none absolute right-2 top-2 hidden rounded border border-line px-1.5 font-mono text-xs text-muted md:block">
        /
      </kbd>
      {showResults && (
        <div
          id={listId}
          role="listbox"
          aria-label="Matching flights"
          className="panel absolute inset-x-0 top-11 overflow-hidden p-1 max-sm:fixed max-sm:inset-x-3 max-sm:top-15"
        >
          {results.map((flight, index) => (
            <div
              key={flight.id}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === active}
              onMouseEnter={() => setActiveIndex(index)}
              // Runs before the input's blur would close the list.
              onMouseDown={(event) => {
                event.preventDefault();
                choose(flight);
              }}
              className={`flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm ${
                index === active ? "bg-raised" : ""
              }`}
            >
              <span className="min-w-0 truncate">
                <span className="font-medium">{flight.callsign}</span>
                <span className="ml-2 text-muted">{flight.country}</span>
              </span>
              <span className="shrink-0 tabular-nums text-muted">
                {flight.onGround
                  ? "On ground"
                  : formatAltitude(flight.altitudeFt, settings.altitudeUnit)}
              </span>
            </div>
          ))}
          {results.length === 0 && (
            <p className="px-3 py-2 text-sm text-muted">
              No aircraft in the live feed matches “{query.trim()}”.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function FeedStatus({
  feed,
  airborneCount,
  refreshing,
  onRefresh,
}: {
  feed: LiveFeed;
  airborneCount: number;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(timer);
  }, []);

  const age = feed.snapshotAt === null ? null : (now - feed.snapshotAt) / 1000;
  const delayed = feed.failed || feed.stale || (age !== null && age > 120);
  const label =
    age === null
      ? feed.failed
        ? "No connection, retrying"
        : "Connecting…"
      : `${delayed ? "Delayed, updated" : "Updated"} ${formatAge(age)}`;

  return (
    <div className="flex shrink-0 items-center gap-3 text-right">
      <div className="text-xs leading-tight">
        {age !== null && (
          <div className="text-sm font-medium tabular-nums">
            {formatCount(airborneCount)}
            <span className="hidden sm:inline"> airborne</span>
          </div>
        )}
        <div
          className={`flex items-center justify-end gap-1.5 tabular-nums ${
            delayed ? "text-accent" : "text-muted"
          }`}
        >
          <span
            className={`size-1.5 rounded-full ${
              delayed ? "bg-accent" : age === null ? "bg-muted" : "bg-good"
            }`}
          />
          <span className={age === null ? "" : "hidden sm:inline"}>{label}</span>
          {age !== null && <span className="sm:hidden">{delayed ? "Delayed" : "Live"}</span>}
        </div>
      </div>
      <div className="hidden border-l border-line pl-3 text-xs leading-tight text-muted lg:block">
        <time className="block font-mono text-sm text-ink">
          {new Date(now).toISOString().slice(11, 19)}
        </time>
        UTC
      </div>
      <button
        type="button"
        onClick={onRefresh}
        disabled={refreshing}
        aria-label="Refresh flights"
        title="Refresh flights"
        className="field hidden size-9 place-items-center hover:bg-line disabled:opacity-60 sm:grid"
      >
        <Icon name="refresh" className={`size-4 ${refreshing ? "animate-spin" : ""}`} />
      </button>
    </div>
  );
}
