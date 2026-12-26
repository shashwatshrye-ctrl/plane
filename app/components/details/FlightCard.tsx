"use client";

import { useState } from "react";
import { emergencyLabel } from "../../lib/aircraft";
import { formatAltitude, formatSpeed } from "../../lib/format";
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
  isFollowing: boolean;
  onClose: () => void;
  onCenter: () => void;
  onToggleFollow: () => void;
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
  isFollowing,
  onClose,
  onCenter,
  onToggleFollow,
  onOpenCockpit,
}: FlightCardProps) {
  const { altitudeUnit, speedUnit } = settings;
  const [expanded, setExpanded] = useState(false);
  const aircraft = details?.aircraft ?? null;
  const emergency = emergencyLabel(flight.squawk);
  const model = [aircraft?.manufacturer, aircraft?.type].filter(Boolean).join(" ");
  const operator = route?.airline ?? aircraft?.owner ?? null;
  const registration = aircraft?.registration ?? flight.registration;
  const moving = !flight.onGround && !signalLost && (flight.speedKts ?? 0) > 100;

  const photo = aircraft?.photo && (
    <AircraftPhoto key={aircraft.photo} url={aircraft.photo} alt={`${model || "Aircraft"} ${registration ?? ""}`.trim()} />
  );
  const name = [
    route?.flightNumber !== flight.callsign && route?.flightNumber,
    route && flight.callsign,
    operator ?? (loading && "Looking up the aircraft…"),
  ];

  return (
    <div className="flex min-h-0 flex-col overflow-y-auto overscroll-contain">
      <div className="max-md:hidden">{photo}</div>

      <div className="p-4">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <h2 className="text-xl font-bold leading-tight">
              {route ? `${route.origin.city} to ${route.destination.city}` : flight.callsign}
            </h2>
            <p className="mt-1 text-sm text-muted">
              {name.filter(Boolean).join(", ") || "Operator not known"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close flight details"
            className="-mr-1.5 -mt-1.5 grid size-9 shrink-0 place-items-center rounded-full text-muted hover:bg-sunk hover:text-ink"
          >
            <Icon name="close" className="size-5" />
          </button>
        </div>

        {emergency && (
          <p role="alert" className="mt-3 flex items-center gap-1.5 text-sm font-bold text-danger">
            <Icon name="alert" /> {emergency}
          </p>
        )}
        {signalLost && (
          <p role="status" className="mt-3 text-sm text-muted">
            No longer in the live feed. It has landed or flown out of coverage, so these are its last
            known values.
          </p>
        )}

        {route && <TripProgress flight={flight} route={route} moving={moving} speedUnit={speedUnit} />}

        <dl className="mt-4 flex justify-between gap-3">
          <Reading label="Altitude" value={flight.onGround ? "On ground" : formatAltitude(flight.altitudeFt, altitudeUnit)} />
          <Reading label="Speed" value={formatSpeed(flight.speedKts, speedUnit)} />
          <Reading label="Aircraft" value={flight.typeCode ?? registration ?? "—"} />
        </dl>

        <CardActions
          flightId={flight.id}
          {...{ isFollowing, onToggleFollow, onCenter, onOpenCockpit }}
        />

        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((shown) => !shown)}
          className="-mb-1 mt-3 flex w-full items-center justify-between border-t border-line pt-3 text-sm font-bold"
        >
          Altitude and aircraft
          <Icon name="down" className={`size-5 text-muted transition-transform ${expanded ? "rotate-180" : ""}`} />
        </button>
        {expanded && (
          <div className="mt-4 space-y-5">
            <VerticalProfile flight={flight} route={route} track={track} settings={settings} />
            <AircraftFacts {...{ flight, aircraft, model, registration, altitudeUnit }} />
            <div className="overflow-hidden rounded-xl md:hidden">{photo}</div>
          </div>
        )}
      </div>
    </div>
  );
}


function Reading({ label, value }: { label: string; value: string }) {
  return (
    <div className="whitespace-nowrap">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-0.5 text-base font-bold tabular-nums">{value}</dd>
    </div>
  );
}
