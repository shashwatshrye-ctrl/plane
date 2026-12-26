"use client";

import Image from "next/image";
import { useState } from "react";
import { categoryName, emergencyLabel } from "../lib/aircraft";
import {
  formatAltitude,
  formatDistance,
  formatDuration,
  formatSpeed,
  formatVerticalRate,
} from "../lib/format";
import { compassPoint, routeProgress } from "../lib/geo";
import AltitudeProfile from "./AltitudeProfile";
import { Icon, PlaneIcon, type IconName } from "./Icon";
import type { Airport, Flight, FlightDetails, FlightRoute, Settings, TrackPoint } from "./types";

interface FlightDossierProps {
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

export default function FlightDossier({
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
}: FlightDossierProps) {
  const { altitudeUnit, speedUnit } = settings;
  const aircraft = details?.aircraft ?? null;
  const emergency = emergencyLabel(flight.squawk);
  const model = [aircraft?.manufacturer, aircraft?.type].filter(Boolean).join(" ");
  const subtitle = [route?.airline ?? aircraft?.owner, model || flight.typeCode || categoryName(flight.category)]
    .filter(Boolean)
    .join(" · ");
  const registration = aircraft?.registration ?? flight.registration;

  const facts: [string, string | null][] = [
    ["Aircraft", model || flight.typeCode],
    ["Registration", registration],
    ["Owner", aircraft?.owner ?? null],
    ["Registered in", flight.country],
    ["Category", categoryName(flight.category)],
    ["GPS altitude", flight.geoAltitudeFt === null ? null : formatAltitude(flight.geoAltitudeFt, altitudeUnit)],
    ["Squawk", flight.squawk],
    ["ICAO address", flight.id.toUpperCase()],
    ["Position", `${flight.latitude.toFixed(4)}, ${flight.longitude.toFixed(4)}`],
    ["Tracked by", flight.positionSource],
  ];

  return (
    <>
      <header className="flex items-start justify-between gap-3 px-4 pb-3 pt-3.5">
        <div className="min-w-0">
          <h2 className="flex items-baseline gap-2 text-xl font-semibold tracking-tight">
            {flight.callsign}
            {route?.flightNumber && route.flightNumber !== flight.callsign && (
              <span className="text-sm font-normal text-muted">{route.flightNumber}</span>
            )}
          </h2>
          <p className="truncate text-sm text-muted">{subtitle || (loading ? "Looking up aircraft…" : "Aircraft details unknown")}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close flight details"
          className="-mr-2 grid size-9 shrink-0 place-items-center rounded-md text-muted hover:bg-raised hover:text-ink"
        >
          <Icon name="close" />
        </button>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {emergency && (
          <p role="alert" className="mx-4 mb-3 flex items-center gap-2 rounded-lg border border-danger/50 bg-danger/10 px-3 py-2 text-sm font-medium text-danger">
            <Icon name="alert" /> Squawking {flight.squawk}: {emergency.toLowerCase()}
          </p>
        )}
        {signalLost && (
          <p role="status" className="mx-4 mb-3 rounded-lg bg-raised px-3 py-2 text-sm text-muted">
            No longer in the live feed. It may have landed or left coverage. Showing its last known data.
          </p>
        )}

        {aircraft?.photo && <Photo key={aircraft.photo} url={aircraft.photo} alt={`${model || "Aircraft"} ${registration ?? ""}`.trim()} />}

        <RoutePanel flight={flight} route={route} loading={loading} settings={settings} signalLost={signalLost} />

        <div className="grid grid-cols-4 border-y border-line">
          <Action icon="center" onClick={onCenter}>Centre</Action>
          <Action icon="target" onClick={onToggleFollow} pressed={isFollowing}>
            {isFollowing ? "Following" : "Follow"}
          </Action>
          <Action icon="gauge" onClick={onOpenCockpit}>Cockpit</Action>
          <ShareAction flight={flight} />
        </div>

        <dl className="grid grid-cols-2 gap-x-4 gap-y-4 p-4">
          <Reading label="Altitude" value={flight.onGround ? "On ground" : formatAltitude(flight.altitudeFt, altitudeUnit)} />
          <Reading label="Ground speed" value={formatSpeed(flight.speedKts, speedUnit)} />
          <Reading label="Vertical speed" value={flight.onGround ? "—" : formatVerticalRate(flight.verticalRateFpm, altitudeUnit)} />
          <Reading label="Track" value={flight.heading === null ? "—" : `${flight.heading}° ${compassPoint(flight.heading)}`} />
        </dl>

        <div className="px-4 pb-4 empty:hidden">
          <AltitudeProfile track={track} unit={altitudeUnit} />
        </div>

        <dl className="border-t border-line px-4 py-2 text-sm">
          {facts.map(([label, value]) =>
            value ? (
              <div key={label} className="flex justify-between gap-6 py-1.5">
                <dt className="shrink-0 text-muted">{label}</dt>
                <dd className="text-right tabular-nums">{value}</dd>
              </div>
            ) : null,
          )}
        </dl>
      </div>
    </>
  );
}

function RoutePanel({
  flight,
  route,
  loading,
  settings,
  signalLost,
}: Pick<FlightDossierProps, "flight" | "route" | "loading" | "settings" | "signalLost">) {
  if (!route) {
    return (
      <p className="px-4 pb-4 text-sm text-muted">
        {loading ? "Looking up the route…" : "No reliable route is known for this callsign."}
      </p>
    );
  }
  const { origin, destination } = route;
  const progress = routeProgress(
    [origin.latitude, origin.longitude],
    [destination.latitude, destination.longitude],
    [flight.latitude, flight.longitude],
  );
  const percent = Math.round((progress?.fraction ?? 0) * 100);
  const moving = !flight.onGround && !signalLost && (flight.speedKts ?? 0) > 100;
  const minutes = progress && moving ? (progress.remainingKm / (flight.speedKts! * 1.852)) * 60 : null;

  return (
    <div className="px-4 pb-4">
      <div className="flex justify-between gap-4">
        <Endpoint airport={origin} />
        <Endpoint airport={destination} end />
      </div>
      {progress && (
        <>
          <div
            role="img"
            aria-label={`About ${percent}% of the way`}
            className="relative my-4 h-1 rounded-full bg-line"
          >
            <div className="h-full rounded-full bg-select" style={{ width: `${percent}%` }} />
            <span
              className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 bg-surface px-1 text-select"
              style={{ left: `${Math.min(95, Math.max(5, percent))}%` }}
            >
              <PlaneIcon heading={90} />
            </span>
          </div>
          <div className="flex justify-between text-xs tabular-nums text-muted">
            <span>{formatDistance(progress.flownKm, settings.speedUnit)} from origin</span>
            <span>
              {formatDistance(progress.remainingKm, settings.speedUnit)} to go
              {minutes !== null && (minutes < 1 ? ", arriving" : `, about ${formatDuration(minutes)}`)}
            </span>
          </div>
        </>
      )}
    </div>
  );
}

function Endpoint({ airport, end = false }: { airport: Airport; end?: boolean }) {
  return (
    <div className={`min-w-0 ${end ? "text-right" : ""}`}>
      <div className="text-2xl font-semibold tracking-tight" title={airport.name}>
        {airport.iata ?? airport.icao}
      </div>
      <div className="truncate text-sm text-muted">{airport.city}</div>
    </div>
  );
}

function Reading({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="text-lg font-medium">{value}</dd>
    </div>
  );
}

function Action({
  icon,
  pressed,
  onClick,
  children,
}: {
  icon: IconName;
  pressed?: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={pressed}
      className="flex min-h-14 flex-col items-center justify-center gap-1 text-xs font-medium -outline-offset-2 hover:bg-raised aria-pressed:bg-raised aria-pressed:text-select"
    >
      <Icon name={icon} className="size-4.5" />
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
      setResult("Copied");
    } catch {
      setResult("Can’t copy");
    }
    setTimeout(() => setResult(null), 2_000);
  }

  return (
    <Action icon="link" onClick={share}>
      {result ?? "Copy link"}
    </Action>
  );
}

function Photo({ url, alt }: { url: string; alt: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return (
    <figure className="relative mb-4 aspect-[5/3] bg-raised">
      <Image
        src={url}
        alt={alt}
        fill
        unoptimized
        referrerPolicy="no-referrer"
        className="object-cover"
        onError={() => setFailed(true)}
      />
      <figcaption className="absolute bottom-0 right-0 bg-surface/80 px-1.5 py-0.5 text-[10px] text-ink">
        Photo: {new URL(url).hostname.replace(/^(www|image)\./, "")}
      </figcaption>
    </figure>
  );
}

/** Shown for a shared link whose aircraft is not flying right now. */
export function MissingFlight({ id, onClose }: { id: string; onClose: () => void }) {
  return (
    <div className="p-4 text-sm">
      <h2 className="text-base font-semibold">This aircraft isn’t in the live feed</h2>
      <p className="mt-1 text-muted">
        {id.toUpperCase()} is not being tracked right now. It may have landed or be out of coverage. If
        it shows up again, its details will appear here.
      </p>
      <button type="button" onClick={onClose} className="mt-3 font-medium text-accent hover:underline">
        Back to the map
      </button>
    </div>
  );
}

