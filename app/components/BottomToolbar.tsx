"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ALTITUDE_STEPS } from "../lib/altitudeScale";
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
  ["dark", "Dark"],
  ["satellite", "Satellite"],
  ["light", "Light"],
];

type Menu = "filters" | "places" | "display";

interface BottomToolbarProps {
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
  weatherStatus: string | null;
  onToggleWeather: () => void;
  onGoTo: (center: LatLng, zoom: number) => void;
}

export default function BottomToolbar(props: BottomToolbarProps) {
  const [menu, setMenu] = useState<Menu | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const { settings, activeFilterCount, showWeather } = props;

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
    <div
      ref={rootRef}
      className="pointer-events-auto relative flex w-full flex-col items-center gap-2 md:w-auto"
    >
      {menu && (
        <div
          role="group"
          aria-label={menu === "filters" ? "Filters" : menu === "places" ? "Go to" : "Display"}
          className="panel absolute bottom-full z-10 mb-2 max-h-[min(30rem,calc(100dvh-10rem))] w-[min(22rem,calc(100vw-1.5rem))] animate-rise overflow-y-auto p-4"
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

      <div className="hidden flex-col items-center gap-2 md:flex">
        {showWeather && props.weatherStatus && (
          <p role="status" className="rounded-md bg-surface/90 px-2.5 py-1 text-xs text-muted">
            {props.weatherStatus}
          </p>
        )}
        {settings.colorByAltitude && <AltitudeLegend unit={settings.altitudeUnit} />}
      </div>

      <div
        role="toolbar"
        aria-label="Map tools"
        className="flex w-full justify-around border-t border-line bg-surface px-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] pt-1 md:panel md:w-auto md:gap-1 md:p-1"
      >
        <ToolButton icon="list" active={props.listOpen} onClick={props.onToggleList}>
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
    </div>
  );
}

function ToolButton({
  icon,
  active,
  expanded,
  badge = 0,
  onClick,
  children,
}: {
  icon: IconName;
  active: boolean;
  /** Set for buttons that open a menu; the others are plain on/off toggles. */
  expanded?: boolean;
  badge?: number;
  onClick: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={expanded === undefined ? active : undefined}
      aria-expanded={expanded}
      className={`relative flex min-h-12 min-w-14 flex-col items-center justify-center gap-1 rounded-lg px-2 text-xs font-medium md:min-h-9 md:flex-row md:gap-2 md:px-3 md:text-sm ${
        active ? "bg-raised text-accent" : "text-ink hover:bg-raised"
      }`}
    >
      <Icon name={icon} className="size-5 md:size-4" />
      {children}
      {badge > 0 && (
        <span className="grid h-4 min-w-4 place-items-center rounded-full bg-accent px-1 text-[11px] font-semibold text-surface max-md:absolute max-md:right-1.5 max-md:top-0.5">
          {badge}
          <span className="sr-only"> active</span>
        </span>
      )}
    </button>
  );
}

function AltitudeLegend({ unit }: { unit: Settings["altitudeUnit"] }) {
  return (
    <div className="flex items-center gap-3 rounded-md bg-surface/90 px-2.5 py-1 text-xs text-muted">
      <span>Altitude ({unit})</span>
      {ALTITUDE_STEPS.map(({ from, color }, index) => (
        <span key={from} className="flex items-center gap-1 tabular-nums">
          <span className="size-2 rounded-full" style={{ backgroundColor: color }} />
          {index === 0
            ? "Low"
            : `${formatCount(Math.round(convertAltitude(from, unit) / 100) / 10)}k+`}
        </span>
      ))}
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
}: BottomToolbarProps) {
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
          className="font-medium text-accent hover:underline disabled:text-muted disabled:no-underline"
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
        className="col-span-2 flex items-center gap-2 rounded-lg px-3 py-2 text-left font-medium text-accent hover:bg-raised"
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
          className="rounded-lg px-3 py-2 text-left hover:bg-raised"
        >
          {name}
        </button>
      ))}
    </div>
  );
}

function DisplayMenu({ settings, onSettingsChange }: BottomToolbarProps) {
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
            className="flex-1 cursor-pointer rounded-md py-1.5 text-center font-medium text-muted hover:text-ink has-checked:bg-line has-checked:text-ink has-focus-visible:outline-2 has-focus-visible:outline-accent"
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
        className="relative h-5 w-9 shrink-0 cursor-pointer appearance-none rounded-full bg-line transition-colors before:absolute before:left-0.5 before:top-0.5 before:size-4 before:rounded-full before:bg-ink before:transition-transform checked:bg-accent checked:before:translate-x-4 checked:before:bg-surface"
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
        <span className="tabular-nums text-muted">{shown}</span>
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
