"use client";

import Image from "next/image";
import { useState, type ReactNode } from "react";
import { categoryName, emergencyLabel } from "../lib/aircraft";
import { formatAltitude, formatSpeed, formatVerticalRate } from "../lib/format";
import { compassPoint } from "../lib/geo";
import { Icon, type IconName } from "./Icon";
import type { Flight, FlightDetails, FlightRoute, Settings, TrackPoint } from "./types";
import VerticalProfile from "./VerticalProfile";

interface FlightDeckProps {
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

export default function FlightDeck({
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
}: FlightDeckProps) {
  const { altitudeUnit, speedUnit } = settings;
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
    ["GPS altitude", flight.geoAltitudeFt === null ? null : formatAltitude(flight.geoAltitudeFt, altitudeUnit)],
    ["Squawk", flight.squawk],
    ["ICAO address", flight.id.toUpperCase()],
    ["Position", `${flight.latitude.toFixed(3)}, ${flight.longitude.toFixed(3)}`],
    ["Tracked by", flight.positionSource],
  ];

  return (
    <div className="relative grid min-h-0 flex-1 overflow-y-auto overscroll-contain xl:grid-cols-[15rem_minmax(0,1fr)_17rem] xl:overflow-hidden">
      <button
        type="button"
        onClick={onClose}
        aria-label="Close flight details"
        className="absolute right-1.5 top-1.5 z-10 grid size-10 place-items-center text-muted hover:text-ink"
      >
        <Icon name="close" className="size-5" />
      </button>

      <section className="flex min-w-0 gap-4 p-4 max-xl:pr-14 xl:flex-col xl:gap-0 xl:border-r xl:border-line xl:p-0">
        {aircraft?.photo && (
          <Photo
            key={aircraft.photo}
            url={aircraft.photo}
            alt={`${model || "Aircraft"} ${registration ?? ""}`.trim()}
          />
        )}
        <div className="min-w-0 xl:p-4">
          <h2 className="flex flex-wrap items-baseline gap-x-2 font-mono text-2xl font-bold leading-tight">
            {flight.callsign}
            {route?.flightNumber && route.flightNumber !== flight.callsign && (
              <span className="text-sm font-normal text-muted">{route.flightNumber}</span>
            )}
          </h2>
          <p className="mt-0.5 text-sm text-muted">
            {operator ?? (loading ? "Looking up aircraft…" : "Operator not known")}
          </p>
          {emergency && (
            <p role="alert" className="mt-2 flex items-center gap-1.5 text-sm font-bold text-danger">
              <Icon name="alert" /> {emergency}
            </p>
          )}
          {signalLost && (
            <p role="status" className="mt-2 text-xs text-muted">
              Left the live feed: landed, or out of coverage. These are its last known values.
            </p>
          )}
        </div>
      </section>

      <section className="flex min-w-0 flex-col">
        <dl className="grid grid-cols-2 border-line max-xl:border-t sm:grid-cols-4 xl:border-b">
          <Reading label="Altitude" value={flight.onGround ? "On ground" : formatAltitude(flight.altitudeFt, altitudeUnit)} />
          <Reading label="Ground speed" value={formatSpeed(flight.speedKts, speedUnit)} />
          <Reading label="Vertical speed" value={flight.onGround ? "—" : formatVerticalRate(flight.verticalRateFpm, altitudeUnit)} />
          <Reading label="Track" value={flight.heading === null ? "—" : `${flight.heading}° ${compassPoint(flight.heading)}`} />
        </dl>
        <div className="min-h-0 flex-1 p-4 max-xl:border-t max-xl:border-line">
          {loading && !details ? (
            <p className="text-sm text-muted">Looking up the route and track…</p>
          ) : (
            <VerticalProfile flight={flight} route={route} track={track} settings={settings} moving={moving} />
          )}
        </div>
      </section>

      <section className="flex min-h-0 min-w-0 flex-col border-line max-xl:order-last max-xl:border-t xl:border-l">
        <div className="grid grid-cols-4 border-b border-line xl:mr-11">
          <Action icon="target" onClick={onToggleFollow} pressed={isFollowing}>Follow</Action>
          <Action icon="center" onClick={onCenter}>Centre</Action>
          <Action icon="gauge" onClick={onOpenCockpit}>Cockpit</Action>
          <ShareAction flight={flight} />
        </div>
        <dl className="min-h-0 flex-1 overflow-y-auto px-4 py-2 text-xs">
          {facts.map(([label, value]) =>
            value ? (
              <div key={label} className="flex justify-between gap-4 border-b border-line py-1.5 last:border-0">
                <dt className="shrink-0 text-muted">{label}</dt>
                <dd className="text-right">{value}</dd>
              </div>
            ) : null,
          )}
        </dl>
      </section>
    </div>
  );
}

function Reading({ label, value }: { label: string; value: string }) {
  return (
    <div className="border-line px-4 py-2.5 not-first:border-l max-sm:nth-3:border-l-0 max-sm:nth-[n+3]:border-t">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="whitespace-nowrap text-xl font-bold tabular-nums">{value}</dd>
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
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={pressed}
      className="flex min-h-13 flex-col items-center justify-center gap-1 border-line text-xs -outline-offset-2 not-first:border-l hover:bg-sunk aria-pressed:bg-accent aria-pressed:text-accent-ink"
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
      setResult("Failed");
    }
    setTimeout(() => setResult(null), 2_000);
  }

  return (
    <Action icon="link" onClick={share}>
      <span role="status">{result ?? "Link"}</span>
      <span className="sr-only"> (copies a link to this flight)</span>
    </Action>
  );
}

function Photo({ url, alt }: { url: string; alt: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return (
    <figure className="relative h-20 w-32 shrink-0 bg-sunk xl:h-auto xl:min-h-0 xl:w-full xl:flex-1">
      <Image
        src={url}
        alt={alt}
        fill
        unoptimized
        referrerPolicy="no-referrer"
        className="object-cover"
        onError={() => setFailed(true)}
      />
      <figcaption className="absolute bottom-0 left-0 bg-surface/85 px-1 text-[10px]">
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
        {id.toUpperCase()} is not being tracked right now. It may have landed or be out of coverage.
        If it shows up again, its details will appear here.
      </p>
      <button type="button" onClick={onClose} className="mt-3 font-bold text-accent hover:underline">
        Back to the map
      </button>
    </div>
  );
}
