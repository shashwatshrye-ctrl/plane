"use client";

import { useId, useMemo, useState } from "react";
import { ALTITUDE_BANDS, mapPalette } from "../../lib/altitudeScale";
import {
  convertAltitude,
  formatAltitude,
  formatCount,
} from "../../lib/format";
import { distanceKm, routeProgress } from "../../lib/geo";
import { PlaneIcon } from "../ui/Icon";
import type { Flight, FlightRoute, Settings, TrackPoint } from "../../lib/types";

const WIDTH = 1000;
const HEIGHT = 100;

const clock = (seconds: number) => new Date(seconds * 1000).toISOString().slice(11, 16);

interface VerticalProfileProps {
  flight: Flight;
  route: FlightRoute | null;
  track: TrackPoint[];
  settings: Settings;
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
}: VerticalProfileProps) {
  const { altitudeUnit } = settings;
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
      top,
      points: known.map(({ point, km, feet }) => ({ ...point, feet, x: x(km), y: y(feet) })),
      now: { x: x(flown), y: y(flight.altitudeFt ?? 0) },
    };
  }, [flight, route, track, altitudeUnit]);

  const { points, now, top } = chart;
  const line = [...points, now].map(({ x, y }) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const hover = hovered === null ? null : points[Math.min(hovered, points.length - 1)];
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
    <figure className="flex h-36 flex-col">
      <figcaption className="flex justify-between gap-4 text-xs text-muted">
        <span>Altitude so far</span>
        <span className="tabular-nums">
          {hover
            ? `${formatAltitude(hover.feet, altitudeUnit)} at ${clock(hover.time)} UTC`
            : points.length > 1 && `Tracked since ${clock(points[0].time)} UTC`}
        </span>
      </figcaption>

      <div
        className="relative ml-11 mt-3 min-h-20 flex-1 touch-pan-y border-b border-line"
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
                stroke="var(--accent)"
                strokeWidth={2}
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
          className="pointer-events-none absolute bottom-0"
          style={{ left: `${now.x / 10}%`, top: `${now.y}%` }}
        >
          <span className="absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2 rounded-full bg-surface p-0.5 text-accent">
            <PlaneIcon heading={90} className="size-5" />
          </span>
        </div>
      </div>
    </figure>
  );
}
