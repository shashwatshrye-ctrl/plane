import type { MapType, Settings } from "../../lib/types";
import Choice from "../ui/Choice";
import Toggle from "../ui/Toggle";

const MAP_TYPES: [MapType, string][] = [
  ["light", "Day"],
  ["dark", "Night"],
  ["satellite", "Satellite"],
];

export interface DisplayMenuProps {
  settings: Settings;
  onSettingsChange: (change: Partial<Settings>) => void;
}

export default function DisplayMenu({ settings, onSettingsChange }: DisplayMenuProps) {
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
