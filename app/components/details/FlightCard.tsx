"use client";

import Image from "next/image";
import { useState, type ReactNode } from "react";
import { categoryName, emergencyLabel } from "../../lib/aircraft";
import {
  formatAltitude,
  formatDistance,
  formatDuration,
  formatSpeed,
  formatVerticalRate,
} from "../../lib/format";
import { airportCode } from "../../lib/airports";
import { compassPoint, routeProgress } from "../../lib/geo";
import { Icon, PlaneIcon } from "../ui/Icon";
import type { Flight, FlightDetails, FlightRoute, Settings, TrackPoint } from "../../lib/types";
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
  const photo = aircraft?.photo && (
    <Photo key={aircraft.photo} url={aircraft.photo} alt={`${model || "Aircraft"} ${registration ?? ""}`.trim()} />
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

        {route && <Trip flight={flight} route={route} moving={moving} speedUnit={speedUnit} />}

        <dl className="mt-4 flex justify-between gap-3">
          <Reading label="Altitude" value={flight.onGround ? "On ground" : formatAltitude(flight.altitudeFt, altitudeUnit)} />
          <Reading label="Speed" value={formatSpeed(flight.speedKts, speedUnit)} />
          <Reading label="Aircraft" value={flight.typeCode ?? registration ?? "—"} />
        </dl>

        <div className="mt-4 flex gap-1.5">
          <Action onClick={onToggleFollow} pressed={isFollowing}>
            {isFollowing ? "Following" : "Follow"}
          </Action>
          <Action onClick={onCenter}>Centre</Action>
          <Action onClick={onOpenCockpit}>Cockpit</Action>
          <ShareAction flight={flight} />
        </div>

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
            <div className="overflow-hidden rounded-xl md:hidden">{photo}</div>
          </div>
        )}
      </div>
    </div>
  );
}

function Trip({
  flight,
  route,
  moving,
  speedUnit,
}: {
  flight: Flight;
  route: FlightRoute;
  /** False when the aircraft has landed or left the feed: no arrival estimate. */
  moving: boolean;
  speedUnit: Settings["speedUnit"];
}) {
  const { origin, destination } = route;
  const progress = routeProgress(
    [origin.latitude, origin.longitude],
    [destination.latitude, destination.longitude],
    [flight.latitude, flight.longitude],
  );
  if (!progress) return null;
  const { fraction, remainingKm } = progress;
  // Speed during the climb says nothing about a long flight's arrival time.
  const steady = (flight.speedKts ?? 0) >= 250 || remainingKm < 200;
  const minutes =
    moving && steady && flight.speedKts ? (remainingKm / (flight.speedKts * 1.852)) * 60 : null;
  const share = `${Math.min(98, Math.max(2, fraction * 100))}%`;
  return (
    <div className="mt-5">
      <div className="relative h-1 rounded-full bg-line">
        <div className="h-full rounded-full bg-accent" style={{ width: share }} />
        <span className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-surface text-accent" style={{ left: share }}>
          <PlaneIcon heading={90} className="size-5" />
        </span>
      </div>
      <div className="mt-3 flex items-baseline justify-between gap-3 text-sm">
        <strong title={origin.name}>{airportCode(origin)}</strong>
        <span className="text-muted">
          {minutes === null
            ? `${formatDistance(remainingKm, speedUnit)} to go`
            : minutes < 1
              ? "Landing now"
              : `Lands in about ${formatDuration(minutes)}`}
        </span>
        <strong title={destination.name}>{airportCode(destination)}</strong>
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

function Action({
  pressed,
  onClick,
  children,
}: {
  pressed?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={pressed}
      className="h-9 flex-auto whitespace-nowrap rounded-full bg-sunk px-2.5 text-sm hover:bg-line aria-pressed:bg-ink aria-pressed:text-surface"
    >
      {children}
    </button>
  );
}

function ShareAction({ flight }: { flight: Flight }) {
  const [result, setResult] = useState<string | null>(null);

  async function share() {
    const url = new URL(window.location.href);
    url.search = new URLSearchParams({ flight: flight.id }).toString();
    try {
      await navigator.clipboard.writeText(url.href);
      setResult("Link copied");
    } catch {
      setResult("Couldn’t copy");
    }
    setTimeout(() => setResult(null), 2_000);
  }

  return (
    <Action onClick={share}>
      <span role="status">{result ?? "Copy link"}</span>
    </Action>
  );
}

function Photo({ url, alt }: { url: string; alt: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return (
    <figure className="relative h-40 bg-sunk">
      <Image
        src={url}
        alt={alt}
        fill
        unoptimized
        referrerPolicy="no-referrer"
        className="object-cover"
        onError={() => setFailed(true)}
      />
      <figcaption className="absolute bottom-0 left-0 rounded-tr-lg bg-surface/85 px-2 py-0.5 text-[10px]">
        {new URL(url).hostname.replace(/^(www|image)\./, "")}
      </figcaption>
    </figure>
  );
}

/** Shown for a shared link whose aircraft is not flying right now. */
export function MissingFlight({ id, onClose }: { id: string; onClose: () => void }) {
  return (
    <div className="p-5 text-sm">
      <h2 className="text-base font-bold">This aircraft isn’t in the live feed</h2>
      <p className="mt-1 max-w-prose text-muted">
        {id.toUpperCase()} has landed or is out of coverage. Leave this page open and its details
        appear here once it is tracked again.
      </p>
      <button type="button" onClick={onClose} className="mt-4 h-9 rounded-full bg-sunk px-4 hover:bg-line">
        Back to the map
      </button>
    </div>
  );
}
