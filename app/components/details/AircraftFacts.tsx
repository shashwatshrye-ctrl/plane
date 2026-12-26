import { categoryName } from "../../lib/aircraft";
import { formatAltitude, formatVerticalRate } from "../../lib/format";
import { compassPoint } from "../../lib/geo";
import type { AircraftInfo, Flight, Settings } from "../../lib/types";

/** Everything known about the aircraft; rows without a value are left out. */
export default function AircraftFacts({
  flight,
  aircraft,
  model,
  registration,
  altitudeUnit,
}: {
  flight: Flight;
  aircraft: AircraftInfo | null;
  model: string;
  registration: string | null;
  altitudeUnit: Settings["altitudeUnit"];
}) {
  const facts: [string, string | null][] = [
    ["Aircraft", model || flight.typeCode || categoryName(flight.category)],
    ["Registration", registration],
    ["Registered in", flight.country],
    ["Owner", aircraft?.owner ?? null],
    ["Vertical speed", flight.onGround ? null : formatVerticalRate(flight.verticalRateFpm, altitudeUnit)],
    ["Heading", flight.heading === null ? null : `${flight.heading}° ${compassPoint(flight.heading)}`],
    ["GPS altitude", flight.geoAltitudeFt === null ? null : formatAltitude(flight.geoAltitudeFt, altitudeUnit)],
    ["Squawk", flight.squawk],
    ["ICAO address", flight.id.toUpperCase()],
    ["Position", `${flight.latitude.toFixed(3)}, ${flight.longitude.toFixed(3)}`],
    ["Tracked by", flight.positionSource],
  ];

  return (
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-5 gap-y-2 text-sm">
      {facts.map(([label, value]) =>
        value ? (
          <div key={label} className="contents">
            <dt className="text-muted">{label}</dt>
            <dd>{value}</dd>
          </div>
        ) : null,
      )}
    </dl>
  );
}
