import { formatAltitude, formatCount, formatSpeed } from "../../lib/format";
import {
  ALTITUDE_LIMIT,
  DEFAULT_FILTERS,
  SPEED_LIMIT,
  type Filters,
  type Settings,
} from "../../lib/types";
import Slider from "../ui/Slider";
import Toggle from "../ui/Toggle";

export interface FilterMenuProps {
  filters: Filters;
  activeFilterCount: number;
  onFiltersChange: (change: Partial<Filters>) => void;
  countries: [string, number][];
  matchCount: number;
  settings: Settings;
}

export default function FilterMenu({
  filters,
  onFiltersChange,
  countries,
  matchCount,
  settings,
  activeFilterCount,
}: FilterMenuProps) {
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
          className="field h-9 w-44 px-2"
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
          className="h-9 rounded-full bg-sunk px-4 enabled:hover:bg-line disabled:text-muted"
        >
          Clear filters
        </button>
      </div>
    </div>
  );
}
