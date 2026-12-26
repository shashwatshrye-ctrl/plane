"use client";

import Image from "next/image";
import { useState, type ReactNode } from "react";
import { categoryName, emergencyLabel } from "../lib/aircraft";
import { formatAltitude, formatSpeed, formatVerticalRate } from "../lib/format";
import { compassPoint } from "../lib/geo";
import { Icon } from "./Icon";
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
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex shrink-0 items-center gap-x-4 border-b border-line pl-4 max-md:flex-wrap">
        <h2 className="flex min-w-0 flex-1 items-baseline gap-2 py-2">
          <span className="text-xl font-bold">{flight.callsign}</span>
          <span className="truncate text-sm text-muted">
            {[
              operator ?? (loading ? "Looking up aircraft…" : null),
              route?.flightNumber !== flight.callsign ? route?.flightNumber : null,
            ]
              .filter(Boolean)
              .join(", ")}
          </span>
        </h2>
        <div className="flex max-md:order-last max-md:-ml-3 max-md:w-full">
          <Action onClick={onToggleFollow} pressed={isFollowing}>
            {isFollowing ? "Following" : "Follow"}
          </Action>
          <Action onClick={onCenter}>Centre</Action>
          <Action onClick={onOpenCockpit}>Cockpit</Action>
          <ShareAction flight={flight} />
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close flight details"
          className="grid size-11 shrink-0 place-items-center text-muted hover:text-ink"
        >
          <Icon name="close" className="size-5" />
        </button>
      </header>

      <div className="flex min-h-0 flex-1 max-xl:flex-col max-xl:overflow-y-auto max-xl:overscroll-contain">
        {aircraft?.photo && (
          <Photo
            key={aircraft.photo}
            url={aircraft.photo}
            alt={`${model || "Aircraft"} ${registration ?? ""}`.trim()}
          />
        )}

        <div className="flex min-w-0 flex-col gap-3 px-4 py-3 xl:flex-1">
          {emergency && (
            <p role="alert" className="flex items-center gap-1.5 text-sm font-bold text-danger">
              <Icon name="alert" /> {emergency}
            </p>
          )}
          {signalLost && (
            <p role="status" className="text-xs text-muted">
              Left the live feed: landed, or out of coverage. These are its last known values.
            </p>
          )}
          <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:flex sm:flex-wrap sm:gap-x-4">
            <Reading label="Altitude" value={flight.onGround ? "On ground" : formatAltitude(flight.altitudeFt, altitudeUnit)} />
            <Reading label="Speed" value={formatSpeed(flight.speedKts, speedUnit)} />
            <Reading label="Climb" value={flight.onGround ? "—" : formatVerticalRate(flight.verticalRateFpm, altitudeUnit)} />
            <Reading label="Track" value={flight.heading === null ? "—" : `${flight.heading}° ${compassPoint(flight.heading)}`} />
          </dl>
          <div className="min-h-0 flex-1">
            {loading && !details ? (
              <p className="text-sm text-muted">Looking up the route and track…</p>
            ) : (
              <VerticalProfile flight={flight} route={route} track={track} settings={settings} moving={moving} />
            )}
          </div>
        </div>

        <dl className="grid shrink-0 grid-cols-[auto_minmax(0,1fr)] content-start gap-x-4 gap-y-1.5 px-4 py-3 text-xs max-xl:border-t max-xl:border-line xl:w-64 xl:overflow-y-auto xl:border-l xl:border-line">
          {facts.map(([label, value]) =>
            value ? (
              <div key={label} className="contents">
                <dt className="text-muted">{label}</dt>
                <dd>{value}</dd>
              </div>
            ) : null,
          )}
        </dl>
      </div>
    </div>
  );
}

function Reading({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline gap-2 whitespace-nowrap">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="font-bold tabular-nums">{value}</dd>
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
      className="h-11 px-3 text-sm -outline-offset-2 hover:bg-sunk aria-pressed:bg-accent aria-pressed:font-bold aria-pressed:text-accent-ink"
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
    <figure className="relative shrink-0 bg-sunk max-xl:order-last max-xl:h-52 xl:w-58">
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
      <button type="button" onClick={onClose} className="mt-3 font-bold underline underline-offset-2 hover:no-underline">
        Back to the map
      </button>
    </div>
  );
}
