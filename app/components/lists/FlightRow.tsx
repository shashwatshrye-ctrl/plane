import type { ComponentProps } from "react";
import { categoryName, emergencyLabel } from "../../lib/aircraft";
import { altitudeColor, mapPalette } from "../../lib/altitudeScale";
import { convertAltitude, convertSpeed, formatCount } from "../../lib/format";
import type { Flight, Settings } from "../../lib/types";
import { PlaneIcon } from "../ui/Icon";
import { COLUMNS } from "./columns";

/** The icon is the one on the map: same colour, same heading. */
export default function FlightRow({
  flight,
  settings,
  highlighted = false,
  note,
  ...button
}: {
  flight: Flight;
  settings: Settings;
  highlighted?: boolean;
  /** Shown under the callsign in place of the country. */
  note?: string;
} & ComponentProps<"button">) {
  const emergency = emergencyLabel(flight.squawk);
  const palette = mapPalette(settings.mapType);
  const color = emergency
    ? palette.emergency
    : flight.onGround
      ? palette.ground
      : altitudeColor(flight.altitudeFt, palette);
  const rate = flight.onGround ? 0 : (flight.verticalRateFpm ?? 0);
  return (
    <button
      type="button"
      {...button}
      className={`group ${COLUMNS} w-full items-center rounded-xl py-2 text-left text-sm -outline-offset-2 hover:bg-sunk aria-[current=true]:bg-sunk ${
        highlighted ? "bg-sunk" : ""
      }`}
    >
      <span style={{ color }} className="group-aria-[current=true]:text-accent!">
        <PlaneIcon heading={flight.heading ?? 0} className="size-4.5" />
      </span>
      <span className="min-w-0">
        <span className="block truncate font-bold">
          {flight.callsign}
        </span>
        <span className={`block truncate text-xs ${emergency ? "font-bold text-danger" : "text-muted"}`}>
          {emergency ?? note ?? flight.country ?? "Unknown country"}
        </span>
      </span>
      <span className="min-w-0">
        <span className="block truncate">{flight.typeCode ?? categoryName(flight.category) ?? "—"}</span>
        <span className="block truncate text-xs text-muted">{flight.registration}</span>
      </span>
      <span className="whitespace-nowrap text-right tabular-nums">
        {Math.abs(rate) >= 300 && (
          <span aria-label={rate > 0 ? "climbing" : "descending"} className="text-muted">
            {rate > 0 ? "↑ " : "↓ "}
          </span>
        )}
        {flight.onGround
          ? "Ground"
          : flight.altitudeFt === null
            ? "—"
            : formatCount(convertAltitude(flight.altitudeFt, settings.altitudeUnit))}
      </span>
      <span className="whitespace-nowrap text-right tabular-nums">
        {flight.speedKts === null
          ? "—"
          : formatCount(Math.round(convertSpeed(flight.speedKts, settings.speedUnit)))}
      </span>
    </button>
  );
}
