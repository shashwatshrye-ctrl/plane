"use client";

import { useEffect, useRef } from "react";
import { convertAltitude, convertSpeed, formatCount, formatVerticalRate } from "../lib/format";
import { compassPoint, flightPathAngle } from "../lib/geo";
import type { Flight, Settings } from "./types";

const PIXELS_PER_DEGREE = 14;
const GLIDE = { transition: "transform 1.2s ease-out" };

interface CockpitHudModalProps {
  flight: Flight;
  settings: Settings;
  onClose: () => void;
}

/** A primary-flight-display style view, built only from values the aircraft sends. */
export default function CockpitHudModal({ flight, settings, onClose }: CockpitHudModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  const { altitudeUnit, speedUnit } = settings;
  const angle = flightPathAngle(flight.verticalRateFpm, flight.speedKts);
  const heading = flight.heading ?? 0;
  const speed = flight.speedKts === null ? null : convertSpeed(flight.speedKts, speedUnit);
  const altitude =
    flight.altitudeFt === null ? null : convertAltitude(flight.altitudeFt, altitudeUnit);

  return (
    <dialog
      ref={dialogRef}
      onCancel={onClose}
      onClick={(event) => event.target === event.currentTarget && onClose()}
      aria-label={`Cockpit view of ${flight.callsign}`}
      className="panel m-auto w-[min(56rem,calc(100vw-1.5rem))] overflow-hidden bg-surface p-0 text-ink backdrop:bg-black/60"
    >
      <div className="flex items-center justify-between gap-4 border-b border-line px-4 py-2.5">
        <h2 className="font-semibold">
          {flight.callsign}
          <span className="ml-2 text-sm font-normal text-muted">Cockpit view</span>
        </h2>
        <button type="button" onClick={onClose} className="field px-3 py-1.5 text-sm font-medium hover:bg-line">
          Close
        </button>
      </div>

      <svg viewBox="0 0 800 460" className="block w-full select-none font-mono" role="img" aria-label="Flight display">
        <defs>
          <clipPath id="hud-ladder"><rect x="210" y="70" width="380" height="340" /></clipPath>
          <clipPath id="hud-heading"><rect x="210" y="0" width="380" height="52" /></clipPath>
        </defs>

        <g style={{ transform: `translateY(${angle * PIXELS_PER_DEGREE}px)`, ...GLIDE }}>
          <rect x="0" y="-600" width="800" height="830" fill="#1f5c93" />
          <rect x="0" y="230" width="800" height="830" fill="#6b4a2b" />
          <line x1="0" x2="800" y1="230" y2="230" stroke="#fff" strokeWidth="2" />
        </g>
        <g clipPath="url(#hud-ladder)">
          <g style={{ transform: `translateY(${angle * PIXELS_PER_DEGREE}px)`, ...GLIDE }} fill="#fff" stroke="#fff" fontSize="13">
            {[-20, -15, -10, -5, 5, 10, 15, 20].map((mark) => {
              const y = 230 - mark * PIXELS_PER_DEGREE;
              const half = mark % 10 ? 35 : 65;
              return (
                <g key={mark}>
                  <line x1={400 - half} x2={400 + half} y1={y} y2={y} strokeWidth="1.5" />
                  <text x={400 + half + 10} y={y + 4} stroke="none">{Math.abs(mark)}</text>
                </g>
              );
            })}
          </g>
        </g>
        <g fill="none" stroke="#f7ce00" strokeWidth="4" strokeLinecap="round">
          <path d="M300 230h55l12 14M500 230h-55l-12 14" />
          <circle cx="400" cy="230" r="3" fill="#f7ce00" />
        </g>

        <rect x="210" y="0" width="380" height="52" fill="#14171b" fillOpacity="0.85" />
        <g clipPath="url(#hud-heading)" fill="#f1f4f7" fontSize="14" textAnchor="middle">
          {Array.from({ length: 13 }, (_, index) => {
            const mark = (Math.round(heading / 10) + index - 6) * 10;
            const x = 400 + (mark - heading) * 4;
            const degrees = ((mark % 360) + 360) % 360;
            return (
              <g key={mark}>
                <line x1={x} x2={x} y1="42" y2="52" stroke="#f1f4f7" />
                {Math.abs(x - 400) > 44 && (
                  <text x={x} y="33">{degrees % 90 === 0 ? compassPoint(degrees) : degrees}</text>
                )}
              </g>
            );
          })}
        </g>
        <rect x="362" y="8" width="76" height="34" rx="4" fill="#14171b" stroke="#f7ce00" strokeWidth="2" />
        <text x="400" y="32" fill="#f1f4f7" fontSize="20" textAnchor="middle">
          {flight.heading === null ? "—" : `${String(flight.heading).padStart(3, "0")}°`}
        </text>

        <Tape x={0} value={speed} step={20} unit={speedUnit} side="left" />
        <Tape x={670} value={altitude} step={altitudeUnit === "m" ? 100 : 200} unit={altitudeUnit} side="right" />

        <rect x="290" y="418" width="220" height="32" rx="4" fill="#14171b" fillOpacity="0.85" />
        <text x="400" y="440" fill="#f1f4f7" fontSize="16" textAnchor="middle">
          {flight.onGround ? "On ground" : formatVerticalRate(flight.verticalRateFpm, altitudeUnit)}
        </text>
      </svg>

      <p className="border-t border-line px-4 py-2.5 text-xs text-muted">
        The horizon shows the climb or descent angle worked out from vertical and ground speed.
        Aircraft in this feed do not send their pitch or bank.
      </p>
    </dialog>
  );
}

function Tape({
  x,
  value,
  step,
  unit,
  side,
}: {
  x: number;
  value: number | null;
  step: number;
  unit: string;
  side: "left" | "right";
}) {
  const spacing = 48;
  const base = Math.round((value ?? 0) / step);
  const tickX = side === "left" ? x + 130 : x;
  const direction = side === "left" ? -1 : 1;
  const textX = side === "left" ? x + 108 : x + 22;
  const anchor = side === "left" ? "end" : "start";
  return (
    <g fontSize="15" fill="#f1f4f7">
      <rect x={x} y="0" width="130" height="460" fill="#14171b" fillOpacity="0.85" />
      {value !== null &&
        Array.from({ length: 11 }, (_, index) => {
          const mark = (base + index - 5) * step;
          const y = 230 - ((mark - value) / step) * spacing;
          if (mark < 0 || Math.abs(y - 230) < 26) return null;
          return (
            <g key={mark}>
              <line x1={tickX} x2={tickX + direction * 12} y1={y} y2={y} stroke="#f1f4f7" />
              <text x={textX} y={y + 5} textAnchor={anchor}>{formatCount(mark)}</text>
            </g>
          );
        })}
      <rect x={x + 6} y="208" width="118" height="44" rx="4" fill="#14171b" stroke="#f7ce00" strokeWidth="2" />
      <text x={x + 65} y="238" fontSize="24" textAnchor="middle">{value === null ? "—" : formatCount(value)}</text>
      <rect x={x} y="0" width="130" height="30" fill="#14171b" />
      <text x={x + 65} y="20" fontSize="13" fill="#a3adb8" textAnchor="middle">
        {side === "left" ? "Speed" : "Altitude"} {unit}
      </text>
    </g>
  );
}
