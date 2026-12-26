"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { searchFlights } from "../../lib/aircraft";
import ColumnHeads from "../lists/ColumnHeads";
import FlightRow from "../lists/FlightRow";
import { Icon } from "../ui/Icon";
import type { Flight, Settings } from "../../lib/types";

/** Finds one aircraft by what is written on it or its ticket. */
export default function SearchBox({
  flights,
  settings,
  onSelectFlight,
}: {
  flights: Flight[];
  settings: Settings;
  onSelectFlight: (flight: Flight) => void;
}) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();

  const searching = query.trim() !== "";
  const results = useMemo(() => searchFlights(flights, query, 40), [flights, query]);
  const active = Math.min(activeIndex, results.length - 1);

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

  return (
    <div className="relative ml-auto min-w-0 max-md:static max-md:flex-1 md:w-80 md:shrink">
      <div className="field flex h-10 items-center focus-within:outline-2 focus-within:outline-ink">
        <Icon name="search" className="ml-3 size-4 text-muted" />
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
          placeholder="Flight, registration or type"
          className="h-full min-w-0 flex-1 bg-transparent px-2.5 text-base outline-none placeholder:text-muted md:text-sm"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              inputRef.current?.focus();
            }}
            aria-label="Clear search"
            className="grid size-10 shrink-0 place-items-center text-muted hover:text-ink"
          >
            <Icon name="close" />
          </button>
        )}
      </div>

      {searching && (
        <div className="panel absolute flex flex-col overflow-hidden max-md:inset-x-0 max-md:top-14 max-md:h-[calc(100dvh-3.5rem)] max-md:rounded-none! md:right-0 md:top-full md:mt-3 md:max-h-[calc(100dvh-5.5rem)] md:w-96">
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
                Nothing in the air matches “{query.trim()}”. To search by city or airport, open
                Airports.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
