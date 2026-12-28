"use client";

import { useState } from "react";
import { emergencyLabel } from "../../lib/aircraft";
import { formatAltitude, formatSpeed, formatVerticalRate } from "../../lib/format";
import { compassPoint } from "../../lib/geo";
import type { Flight, FlightDetails, FlightRoute, Settings, TrackPoint } from "../../lib/types";
import { Icon } from "../ui/Icon";
import AircraftFacts from "./AircraftFacts";
import AircraftPhoto from "./AircraftPhoto";
import CardActions from "./CardActions";
import TripProgress from "./TripProgress";
import VerticalProfile from "./VerticalProfile";

interface FlightCardProps {
  flight: Flight;
  /** The aircraft is no longer in the feed; these are its last known values. */
  signalLost: boolean;
  details: FlightDetails | null;
  loading: boolean;
  /** Null while loading, or when the listed route does not fit the position. */
  route: FlightRoute | null;
  track: TrackPoint[];
  settings: Settings;
  /** Left out while the map has its own way back. */
  onClose?: () => void;
  onOpenCockpit: () => void;
}

export default function FlightCard({
  flight,
  signalLost,
  details,
  loading,
  route,
  track,
  settings,
  onClose,
  onOpenCockpit,
}: FlightCardProps) {
  const { altitudeUnit, speedUnit } = settings;
  /** Starts with the short version, so the map stays in sight. */
  const [expanded, setExpanded] = useState(false);
  const aircraft = details?.aircraft ?? null;
  const emergency = emergencyLabel(flight.squawk);
  const model = [aircraft?.manufacturer, aircraft?.type].filter(Boolean).join(" ");
  const operator = route?.airline ?? aircraft?.owner ?? null;
  const registration = aircraft?.registration ?? flight.registration;
  const moving = !flight.onGround && !signalLost && (flight.speedKts ?? 0) > 100;
  const flightNumber = route?.flightNumber !== flight.callsign ? route?.flightNumber : null;

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain">
      <header className="flex items-start gap-2 px-4 pb-3 pt-4">
        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-bold leading-none">
            {flight.callsign}
            {flightNumber && <span className="ml-2 text-sm font-normal text-muted">{flightNumber}</span>}
          </h2>
          <p className="mt-2 truncate text-sm text-muted">
            {operator ?? (loading ? "Looking up the aircraft…" : "Operator not known")}
          </p>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close flight details"
            className="-mr-2 -mt-2 grid size-9 shrink-0 place-items-center text-muted hover:text-ink"
          >
            <Icon name="close" className="size-5" />
          </button>
        )}
      </header>

      {emergency && (
        <p role="alert" className="flex items-center gap-2 border-t border-line px-4 py-2.5 text-sm font-bold text-danger">
          <Icon name="alert" /> {emergency}
        </p>
      )}
      {signalLost && (
        <p role="status" className="border-t border-line px-4 py-2.5 text-sm text-muted">
          No longer in the live feed. It has landed or flown out of coverage, so these are its last
          known values.
        </p>
      )}

      {route && <TripProgress flight={flight} route={route} moving={moving} speedUnit={speedUnit} />}

      <Readings
        items={[
          ["Altitude", flight.onGround ? "On ground" : formatAltitude(flight.altitudeFt, altitudeUnit)],
          ["Speed", formatSpeed(flight.speedKts, speedUnit)],
        ]}
      />
      <CardActions
        flightId={flight.id}
        expanded={expanded}
        onToggleDetails={() => setExpanded((shown) => !shown)}
        onOpenCockpit={onOpenCockpit}
      />

      {expanded && (
        <div className="space-y-4 border-t border-line py-4">
          <Readings
            items={[
              ["Vertical speed", flight.onGround ? "—" : formatVerticalRate(flight.verticalRateFpm, altitudeUnit)],
              ["Heading", flight.heading === null ? "—" : `${String(flight.heading).padStart(3, "0")}° ${compassPoint(flight.heading)}`],
            ]}
          />
          <div className="px-4">
            <VerticalProfile flight={flight} route={route} track={track} settings={settings} />
          </div>
          {aircraft?.photo && (
            <AircraftPhoto key={aircraft.photo} url={aircraft.photo} alt={`${model || "Aircraft"} ${registration ?? ""}`.trim()} />
          )}
          <div className="px-4">
            <AircraftFacts {...{ flight, aircraft, model, registration, altitudeUnit }} />
          </div>
        </div>
      )}
    </div>
  );
}

function Readings({ items }: { items: [label: string, value: string][] }) {
  return (
    <dl className="grid shrink-0 grid-cols-2 gap-4 px-4">
      {items.map(([label, value]) => (
        <div key={label}>
          <dt className="text-xs text-muted">{label}</dt>
          <dd className="mt-1 whitespace-nowrap text-base tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
