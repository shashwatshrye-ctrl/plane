import { ALTITUDE_BANDS, mapPalette } from "../../lib/altitudeScale";
import { convertAltitude, formatCount } from "../../lib/format";
import type { Settings } from "../../lib/types";

/** A colour strip with the limits written under the edges they belong to. */
export default function AltitudeLegend({ settings }: { settings: Settings }) {
  const { altitude } = mapPalette(settings.mapType);
  const unit = settings.altitudeUnit;
  return (
    <div
      role="img"
      aria-label="Colour scale for altitude"
      className="panel flex w-fit items-end rounded-xl! px-3 py-2 text-[11px] leading-none tabular-nums text-muted"
    >
      {altitude.map((color, index) => (
        <span key={color} className="w-8">
          <span className="mb-1.5 block h-1.5" style={{ backgroundColor: color }} />
          {formatCount(Math.round(convertAltitude(ALTITUDE_BANDS[index], unit) / 1000))}
        </span>
      ))}
      <span className="pl-2">thousand {unit}</span>
    </div>
  );
}
