"use client";

import { useId, useMemo, useState } from "react";
import { airportCode, searchAirports } from "../../lib/airports";
import type { Airport } from "../../lib/types";
import { Icon } from "../ui/Icon";

/** A text field that suggests airports while you type. */
export default function AirportField({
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
      <label className="field flex h-11 items-center text-sm focus-within:outline-2 focus-within:outline-accent">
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
