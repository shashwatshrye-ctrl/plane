"use client";

import { useId, useMemo, useState } from "react";
import { ALTITUDE_BANDS, mapPalette } from "../lib/altitudeScale";
import {
  convertAltitude,
  formatAltitude,
  formatCount,
  formatDistance,
  formatDuration,
} from "../lib/format";
import { distanceKm, routeProgress } from "../lib/geo";
import { PlaneIcon } from "./Icon";
import type { Flight, FlightRoute, Settings, TrackPoint } from "./types";

const WIDTH = 1000;
const HEIGHT = 100;

const clock = (seconds: number) => new Date(seconds * 1000).toISOString().slice(11, 16);

interface VerticalProfileProps {
  flight: Flight;
  route: FlightRoute | null;
  track: TrackPoint[];
  settings: Settings;
  /** False when the aircraft has landed or left the feed: no arrival estimate. */
  moving: boolean;
}

/**
 * The flight seen from the side: distance along the route left to right,
 * altitude upwards. The part still to fly stays empty, because its altitude
 * is not known.
 */
export default function VerticalProfile({
  flight,
  route,
  track,
  settings,
  moving,
}: VerticalProfileProps) {
  const { altitudeUnit, speedUnit } = settings;
  const tintId = useId();
  const palette = mapPalette(settings.mapType);
  const [hovered, setHovered] = useState<number | null>(null);

  const chart = useMemo(() => {
    const progress =
      route &&
      routeProgress(
        [route.origin.latitude, route.origin.longitude],
        [route.destination.latitude, route.destination.longitude],
        [flight.latitude, flight.longitude],
      );
    let flown = 0;
    const known: { point: TrackPoint; km: number; feet: number }[] = [];
    track.forEach((point, index) => {
      const before = track[index - 1];
      if (before) {
        flown += distanceKm(
          [before.latitude, before.longitude],
          [point.latitude, point.longitude],
        );
      }
      if (point.altitudeFt !== null) known.push({ point, km: flown, feet: point.altitudeFt });
    });
    // Coverage may begin mid-flight; leave a gap after the origin when it does.
    const gap = progress ? Math.max(0, progress.flownKm - flown) : 0;
    const remaining = progress?.remainingKm ?? 0;
    const total = Math.max(1, gap + flown + remaining);
    const step = altitudeUnit === "m" ? 3_000 / 0.3048 : 10_000;
    const peak = Math.max(flight.altitudeFt ?? 0, ...known.map(({ feet }) => feet));
    const top = Math.max(step, Math.ceil((peak * 1.08) / step) * step);
    const x = (km: number) => ((gap + km) / total) * WIDTH;
    const y = (feet: number) => HEIGHT - (feet / top) * HEIGHT;
    return {
      progress,
      top,
      flownKm: gap + flown,
      points: known.map(({ point, km, feet }) => ({ ...point, feet, x: x(km), y: y(feet) })),
      now: { x: x(flown), y: y(flight.altitudeFt ?? 0) },
    };
  }, [flight, route, track, altitudeUnit]);

  const { progress, points, now, top } = chart;
  const line = [...points, now].map(({ x, y }) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const hover = hovered === null ? null : points[Math.min(hovered, points.length - 1)];
  // Speed during the climb says nothing about a long flight's arrival time.
  const steady = (flight.speedKts ?? 0) >= 250 || (progress?.remainingKm ?? 0) < 200;
  const minutes =
    progress && moving && steady && flight.speedKts
      ? (progress.remainingKm / (flight.speedKts * 1.852)) * 60
      : null;

  function onPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    if (!points.length) return;
    const box = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - box.left) / box.width) * WIDTH;
    let nearest = 0;
    points.forEach((candidate, index) => {
      if (Math.abs(candidate.x - x) < Math.abs(points[nearest].x - x)) nearest = index;
    });
    setHovered(nearest);
  }

  return (
    <figure className="flex h-full min-h-36 flex-col">
      <figcaption className="flex justify-between gap-4 text-xs text-muted">
        <span>{formatDistance(progress?.flownKm ?? chart.flownKm, speedUnit)} {progress ? "from origin" : "tracked"}</span>
        {hover ? (
          <span className="tabular-nums text-ink">
            {formatAltitude(hover.feet, altitudeUnit)} at {clock(hover.time)} UTC
          </span>
        ) : progress ? (
          <span>
            {formatDistance(progress.remainingKm, speedUnit)} to go
            {minutes !== null &&
              (minutes < 1 ? ", arriving" : `, about ${formatDuration(minutes)}`)}
          </span>
        ) : null}
      </figcaption>

      <div
        className="relative ml-12 mt-3 min-h-20 flex-1 touch-pan-y border-b border-ink"
        onPointerMove={onPointerMove}
        onPointerLeave={() => setHovered(null)}
      >
        {[1, 0.5].map((share) => (
          <div
            key={share}
            className="absolute inset-x-0 border-t border-dashed border-line"
            style={{ bottom: `${share * 100}%` }}
          >
            <span className="absolute right-full top-0 -translate-y-1/2 whitespace-nowrap pr-2 text-[11px] tabular-nums text-muted">
              {formatCount(convertAltitude(top * share, altitudeUnit))}
            </span>
          </div>
        ))}
        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          preserveAspectRatio="none"
          className="absolute inset-0 size-full overflow-visible"
          role="img"
          aria-label={`Altitude along the flight. Now at ${formatAltitude(flight.altitudeFt, altitudeUnit)}, highest so far ${formatAltitude(Math.max(flight.altitudeFt ?? 0, ...points.map((point) => point.feet)), altitudeUnit)}.`}
        >
          {points.length > 0 && (
            <>
              {/* Same colours at the same heights as the planes on the map. */}
              <linearGradient id={tintId} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={HEIGHT} y2="0">
                {ALTITUDE_BANDS.flatMap((from, index) =>
                  [from, ALTITUDE_BANDS[index + 1] ?? Infinity].map((feet, edge) => (
                    <stop
                      key={`${from}-${edge}`}
                      offset={Math.min(1, feet / top)}
                      stopColor={palette.altitude[index]}
                    />
                  )),
                )}
              </linearGradient>
              <polygon
                points={`${points[0].x},${HEIGHT} ${line} ${now.x},${HEIGHT}`}
                fill={`url(#${tintId})`}
                opacity={0.75}
              />
              <polyline
                points={line}
                fill="none"
                stroke="var(--ink)"
                strokeWidth={1.5}
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            </>
          )}
        </svg>
        {hover && (
          <div
            className="pointer-events-none absolute inset-y-0 w-px bg-ink"
            style={{ left: `${hover.x / 10}%` }}
          >
            <span
              className="absolute -left-1 size-2.5 -translate-y-1/2 rounded-full border-2 border-surface bg-ink"
              style={{ top: `${hover.y}%` }}
            />
          </div>
        )}
        <div
          className="pointer-events-none absolute bottom-0 border-l border-ink"
          style={{ left: `${now.x / 10}%`, top: `${now.y}%` }}
        >
          <span className="absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent p-1 text-accent-ink">
            <PlaneIcon heading={90} className="size-5" />
          </span>
        </div>
      </div>

      <div className="ml-12 mt-2 flex justify-between gap-4 text-xs">
        {route ? (
          <>
            <Endpoint code={route.origin.iata ?? route.origin.icao} city={route.origin.city} name={route.origin.name} />
            <Endpoint code={route.destination.iata ?? route.destination.icao} city={route.destination.city} name={route.destination.name} end />
          </>
        ) : (
          <>
            <span className="text-muted">
              {points.length > 1 ? `Tracked since ${clock(points[0].time)} UTC` : "Track starts now"}
            </span>
            <span className="text-muted">Route not known</span>
          </>
        )}
      </div>
    </figure>
  );
}

function Endpoint({
  code,
  city,
  name,
  end = false,
}: {
  code: string;
  city: string;
  name: string;
  end?: boolean;
}) {
  return (
    <span title={name} className={`flex min-w-0 items-baseline gap-2 ${end ? "flex-row-reverse" : ""}`}>
      <strong className="text-base leading-none">{code}</strong>
      <span className="truncate text-muted">{city}</span>
    </span>
  );
}
