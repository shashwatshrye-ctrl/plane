"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ALTITUDE_BANDS, mapPalette } from "../lib/altitudeScale";
import { convertAltitude, formatAltitude, formatCount, formatSpeed } from "../lib/format";
import type { LatLng } from "../lib/geo";
import { Icon, type IconName } from "./Icon";
import {
  ALTITUDE_LIMIT,
  DEFAULT_FILTERS,
  SPEED_LIMIT,
  type Filters,
  type MapType,
  type Settings,
} from "./types";

const PLACES: { name: string; center: LatLng; zoom: number }[] = [
  { name: "World", center: [25, 15], zoom: 2 },
  { name: "Europe", center: [50, 11], zoom: 5 },
  { name: "North America", center: [40, -96], zoom: 4 },
  { name: "South America", center: [-17, -60], zoom: 4 },
  { name: "Middle East", center: [27, 48], zoom: 5 },
  { name: "Africa", center: [3, 20], zoom: 4 },
  { name: "South Asia", center: [21, 79], zoom: 5 },
  { name: "East Asia", center: [33, 120], zoom: 4 },
  { name: "Southeast Asia", center: [6, 110], zoom: 5 },
  { name: "Australia and NZ", center: [-30, 148], zoom: 4 },
];

const MAP_TYPES: [MapType, string][] = [
  ["light", "Day"],
  ["dark", "Night"],
  ["satellite", "Satellite"],
];

type Menu = "filters" | "places" | "display";

interface MapToolsProps {
  listOpen: boolean;
  onToggleList: () => void;
  filters: Filters;
  activeFilterCount: number;
  onFiltersChange: (change: Partial<Filters>) => void;
  countries: [string, number][];
  matchCount: number;
  settings: Settings;
  onSettingsChange: (change: Partial<Settings>) => void;
  showWeather: boolean;
  onToggleWeather: () => void;
  onGoTo: (center: LatLng, zoom: number) => void;
}

export default function MapTools(props: MapToolsProps) {
  const [menu, setMenu] = useState<Menu | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const { activeFilterCount, showWeather } = props;

  useEffect(() => {
    if (!menu) return;
    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setMenu(null);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      setMenu(null);
    }
    // Capture, so closing a menu does not also close the flight behind it.
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("keydown", onKeyDown, true);
    };
  }, [menu]);

  const toggle = (name: Menu) => setMenu((current) => (current === name ? null : name));

  return (
    <div ref={rootRef} className="z-10 shrink-0 max-md:relative md:absolute md:left-3 md:top-3">
      <div
        role="toolbar"
        aria-label="Map tools"
        className="flex bg-surface max-md:h-14 max-md:border-t max-md:border-line md:panel md:divide-x md:divide-line"
      >
        <ToolButton icon="list" active={props.listOpen} onClick={props.onToggleList} phoneOnly>
          Flights
        </ToolButton>
        <ToolButton icon="filter" active={menu === "filters"} expanded={menu === "filters"} badge={activeFilterCount} onClick={() => toggle("filters")}>
          Filters
        </ToolButton>
        <ToolButton icon="globe" active={menu === "places"} expanded={menu === "places"} onClick={() => toggle("places")}>
          Go to
        </ToolButton>
        <ToolButton icon="rain" active={showWeather} onClick={props.onToggleWeather}>
          Rain
        </ToolButton>
        <ToolButton icon="display" active={menu === "display"} expanded={menu === "display"} onClick={() => toggle("display")}>
          Display
        </ToolButton>
      </div>

      {menu && (
        <div
          role="group"
          aria-label={menu === "filters" ? "Filters" : menu === "places" ? "Go to" : "Display"}
          className="panel absolute max-h-[min(32rem,calc(100dvh-9rem))] animate-rise overflow-y-auto p-4 max-md:inset-x-2 max-md:bottom-full max-md:mb-2 md:left-0 md:top-full md:mt-2 md:w-88"
        >
          {menu === "filters" && <FilterMenu {...props} />}
          {menu === "places" && (
            <PlacesMenu
              onGoTo={(center, zoom) => {
                props.onGoTo(center, zoom);
                setMenu(null);
              }}
            />
          )}
          {menu === "display" && <DisplayMenu {...props} />}
        </div>
      )}
    </div>
  );
}

function ToolButton({
  icon,
  active,
  expanded,
  badge = 0,
  phoneOnly = false,
  onClick,
  children,
}: {
  icon: IconName;
  active: boolean;
  /** Set for buttons that open a menu; the others are plain on/off toggles. */
  expanded?: boolean;
  badge?: number;
  phoneOnly?: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={expanded === undefined ? active : undefined}
      aria-expanded={expanded}
      className={`relative flex items-center justify-center gap-1 text-xs -outline-offset-2 max-md:flex-1 max-md:flex-col md:h-10 md:gap-2 md:px-3.5 md:text-sm ${
        phoneOnly ? "md:hidden" : ""
      } ${
        !active ? "hover:bg-sunk" : expanded ? "bg-sunk font-bold" : "bg-accent text-accent-ink"
      }`}
    >
      <Icon name={icon} className="size-5 md:size-4" />
      {children}
      {badge > 0 && (
        <span
          className="grid h-4 min-w-4 place-items-center rounded-full px-1 text-[11px] font-bold max-md:absolute max-md:right-2 max-md:top-1 bg-accent text-accent-ink"
        >
          {badge}
          <span className="sr-only"> active</span>
        </span>
      )}
    </button>
  );
}

/** A colour tape with the limits written between the bands they separate. */
export function AltitudeLegend({ settings }: { settings: Settings }) {
  const { altitude } = mapPalette(settings.mapType);
  const unit = settings.altitudeUnit;
  return (
    <div className="panel px-2.5 py-1.5 text-[11px] text-muted">
      <div className="mb-1">Altitude, thousands of {unit === "m" ? "metres" : "feet"}</div>
      <div className="flex gap-0.5">
        {altitude.map((color) => (
          <span key={color} className="h-2 w-9" style={{ backgroundColor: color }} />
        ))}
      </div>
      <div className="mt-0.5 flex tabular-nums">
        {ALTITUDE_BANDS.map((from) => (
          <span key={from} className="w-9.5">
            {formatCount(Math.round(convertAltitude(from, unit) / 1000))}
          </span>
        ))}
      </div>
    </div>
  );
}

function FilterMenu({
  filters,
  onFiltersChange,
  countries,
  matchCount,
  settings,
  activeFilterCount,
}: MapToolsProps) {
  const { minAltitude, maxAltitude, maxSpeed } = filters;
  return (
    <div className="space-y-4 text-sm">
      <Slider
        label="Lowest altitude"
        value={minAltitude}
        shown={minAltitude === 0 ? "Any" : formatAltitude(minAltitude, settings.altitudeUnit)}
        min={0}
        max={ALTITUDE_LIMIT - 1_000}
        step={1_000}
        onChange={(value) =>
          onFiltersChange({ minAltitude: value, maxAltitude: Math.max(maxAltitude, value + 1_000) })
        }
      />
      <Slider
        label="Highest altitude"
        value={maxAltitude}
        shown={
          maxAltitude === ALTITUDE_LIMIT ? "Any" : formatAltitude(maxAltitude, settings.altitudeUnit)
        }
        min={1_000}
        max={ALTITUDE_LIMIT}
        step={1_000}
        onChange={(value) =>
          onFiltersChange({ maxAltitude: value, minAltitude: Math.min(minAltitude, value - 1_000) })
        }
      />
      <Slider
        label="Top speed"
        value={maxSpeed}
        shown={maxSpeed === SPEED_LIMIT ? "Any" : formatSpeed(maxSpeed, settings.speedUnit)}
        min={50}
        max={SPEED_LIMIT}
        step={25}
        onChange={(value) => onFiltersChange({ maxSpeed: value })}
      />
      <label className="flex items-center justify-between gap-4">
        Registered in
        <select
          value={filters.country}
          onChange={(event) => onFiltersChange({ country: event.target.value })}
          className="field w-44 px-2 py-1.5"
        >
          <option value="">Any country</option>
          {countries.map(([country, total]) => (
            <option key={country} value={country}>
              {country} ({formatCount(total)})
            </option>
          ))}
        </select>
      </label>
      <Toggle
        label="Show aircraft on the ground"
        checked={filters.showGround}
        onChange={(showGround) => onFiltersChange({ showGround })}
      />
      <Toggle
        label="Only emergency squawks"
        checked={filters.emergencyOnly}
        onChange={(emergencyOnly) => onFiltersChange({ emergencyOnly })}
      />
      <div className="flex items-center justify-between border-t border-line pt-3">
        <span role="status" className="text-muted">
          {formatCount(matchCount)} aircraft match
        </span>
        <button
          type="button"
          disabled={activeFilterCount === 0}
          onClick={() => onFiltersChange(DEFAULT_FILTERS)}
          className="font-bold text-accent hover:underline disabled:text-muted disabled:no-underline"
        >
          Clear filters
        </button>
      </div>
    </div>
  );
}

function PlacesMenu({ onGoTo }: { onGoTo: (center: LatLng, zoom: number) => void }) {
  const [problem, setProblem] = useState<string | null>(null);

  function goToMyLocation() {
    setProblem(null);
    if (!navigator.geolocation) {
      setProblem("This browser cannot share your location.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => onGoTo([coords.latitude, coords.longitude], 8),
      () => setProblem("Your location is not available. Check the browser's location permission."),
      { timeout: 10_000, maximumAge: 300_000 },
    );
  }

  return (
    <div className="grid grid-cols-2 gap-1 text-sm">
      <button
        type="button"
        onClick={goToMyLocation}
        className="col-span-2 flex items-center gap-2 px-3 py-2 text-left font-bold text-accent hover:bg-sunk"
      >
        <Icon name="locate" /> Near me
      </button>
      {problem && (
        <p role="alert" className="col-span-2 px-3 pb-2 text-xs text-danger">
          {problem}
        </p>
      )}
      {PLACES.map(({ name, center, zoom }) => (
        <button
          key={name}
          type="button"
          onClick={() => onGoTo(center, zoom)}
          className="px-3 py-2 text-left hover:bg-sunk"
        >
          {name}
        </button>
      ))}
    </div>
  );
}

function DisplayMenu({ settings, onSettingsChange }: MapToolsProps) {
  return (
    <div className="space-y-4 text-sm">
      <Choice
        label="Map"
        options={MAP_TYPES}
        value={settings.mapType}
        onChange={(mapType) => onSettingsChange({ mapType })}
      />
      <Choice
        label="Altitude"
        options={[["ft", "Feet"], ["m", "Metres"]]}
        value={settings.altitudeUnit}
        onChange={(altitudeUnit) => onSettingsChange({ altitudeUnit })}
      />
      <Choice
        label="Speed"
        options={[["kts", "Knots"], ["km/h", "km/h"], ["mph", "mph"]]}
        value={settings.speedUnit}
        onChange={(speedUnit) => onSettingsChange({ speedUnit })}
      />
      <Toggle
        label="Colour by altitude"
        checked={settings.colorByAltitude}
        onChange={(colorByAltitude) => onSettingsChange({ colorByAltitude })}
      />
      <Toggle
        label="Callsigns when zoomed in"
        checked={settings.showLabels}
        onChange={(showLabels) => onSettingsChange({ showLabels })}
      />
    </div>
  );
}

function Choice<Value extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: [Value, ReactNode][];
  value: Value;
  onChange: (value: Value) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-muted">{label}</legend>
      <div className="field flex p-0.5">
        {options.map(([option, name]) => (
          <label
            key={option}
            className="flex-1 cursor-pointer rounded-xs py-1.5 text-center text-muted hover:text-ink has-checked:bg-ink has-checked:font-bold has-checked:text-surface has-focus-visible:outline-2 has-focus-visible:outline-accent"
          >
            <input
              type="radio"
              name={label}
              className="sr-only"
              checked={option === value}
              onChange={() => onChange(option)}
            />
            {name}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4">
      {label}
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="relative h-5 w-9 shrink-0 cursor-pointer appearance-none rounded-full bg-muted transition-colors before:absolute before:left-0.5 before:top-0.5 before:size-4 before:rounded-full before:bg-surface before:transition-transform checked:bg-accent checked:before:translate-x-4 checked:before:bg-accent-ink"
      />
    </label>
  );
}

function Slider({
  label,
  shown,
  onChange,
  ...range
}: {
  label: string;
  value: number;
  shown: string;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 flex justify-between">
        {label}
        <span className="text-xs tabular-nums text-muted">{shown}</span>
      </span>
      <input
        type="range"
        {...range}
        aria-valuetext={shown}
        onChange={(event) => onChange(Number(event.target.value))}
        className="block w-full cursor-pointer accent-accent"
      />
    </label>
  );
}
