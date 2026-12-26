"use client";

import { useMemo, useState } from "react";
import { convertAltitude, formatAltitude, formatCount } from "../lib/format";
import type { AltitudeUnit, TrackPoint } from "./types";

const WIDTH = 320;
const HEIGHT = 96;
const TOP = 8;

const clock = (seconds: number) => new Date(seconds * 1000).toISOString().slice(11, 16);

export default function AltitudeProfile({
  track,
  unit,
}: {
  track: TrackPoint[];
  unit: AltitudeUnit;
}) {
  const [hovered, setHovered] = useState<number | null>(null);
  const chart = useMemo(() => {
    const points = track.filter((point) => point.altitudeFt !== null) as (TrackPoint & {
      altitudeFt: number;
    })[];
    if (points.length < 3) return null;
    const start = points[0].time;
    const span = points.at(-1)!.time - start;
    if (span < 60) return null;
    const step = unit === "m" ? 3_000 / 0.3048 : 10_000;
    const peak = Math.max(...points.map((point) => point.altitudeFt));
    const top = Math.max(step, Math.ceil(peak / step) * step);
    const y = (feet: number) => HEIGHT - (feet / top) * (HEIGHT - TOP);
    return {
      points: points.map((point) => ({
        ...point,
        x: ((point.time - start) / span) * WIDTH,
        y: y(point.altitudeFt),
      })),
      top,
      middle: y(top / 2),
    };
  }, [track, unit]);

  if (!chart) return null;
  const { points, top, middle } = chart;
  const line = points.map(({ x, y }) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const point = hovered === null ? null : points[Math.min(hovered, points.length - 1)];
  const axis = (feet: number) => formatCount(convertAltitude(feet, unit));

  function onPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - box.left) / box.width) * WIDTH;
    let nearest = 0;
    points.forEach((candidate, index) => {
      if (Math.abs(candidate.x - x) < Math.abs(points[nearest].x - x)) nearest = index;
    });
    setHovered(nearest);
  }

  return (
    <figure>
      <figcaption className="mb-2 flex justify-between text-sm">
        <span className="font-medium">Altitude so far</span>
        <span className="tabular-nums text-muted">
          {point
            ? `${formatAltitude(point.altitudeFt, unit)} at ${clock(point.time)} UTC`
            : `in ${unit}`}
        </span>
      </figcaption>
      <div className="flex gap-2">
        <div className="flex w-11 flex-col justify-between text-right text-[11px] leading-none tabular-nums text-muted">
          <span>{axis(top)}</span>
          <span>{axis(top / 2)}</span>
          <span>0</span>
        </div>
        <div
          className="relative h-24 flex-1 touch-pan-y"
          onPointerMove={onPointerMove}
          onPointerLeave={() => setHovered(null)}
        >
          <svg
            viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
            preserveAspectRatio="none"
            className="absolute inset-0 size-full overflow-visible"
            role="img"
            aria-label={`Altitude from ${clock(points[0].time)} to ${clock(points.at(-1)!.time)} UTC. Now ${formatAltitude(points.at(-1)!.altitudeFt, unit)}, peak ${formatAltitude(Math.max(...points.map((p) => p.altitudeFt)), unit)}.`}
          >
            {[TOP, middle, HEIGHT].map((y) => (
              <line key={y} x1={0} x2={WIDTH} y1={y} y2={y} stroke="var(--color-line)" vectorEffect="non-scaling-stroke" />
            ))}
            <polygon points={`0,${HEIGHT} ${line} ${WIDTH},${HEIGHT}`} fill="var(--color-select)" opacity={0.12} />
            <polyline points={line} fill="none" stroke="var(--color-select)" strokeWidth={2} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          </svg>
          {point && (
            <div
              className="pointer-events-none absolute inset-y-0 w-px bg-muted"
              style={{ left: `${(point.x / WIDTH) * 100}%` }}
            >
              <span
                className="absolute -left-1 size-2.5 -translate-y-1/2 rounded-full border-2 border-surface bg-select"
                style={{ top: `${(point.y / HEIGHT) * 100}%` }}
              />
            </div>
          )}
        </div>
      </div>
      <div className="mt-1.5 flex justify-between pl-13 text-[11px] tabular-nums text-muted">
        <span>{clock(points[0].time)}</span>
        <span>{clock(points.at(-1)!.time)} UTC</span>
      </div>
    </figure>
  );
}
