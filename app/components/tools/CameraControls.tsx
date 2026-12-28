"use client";

import type { RefObject } from "react";
import type { CameraAngle, FlightMapHandle } from "../map/FlightMap";
import ToolButton from "./ToolButton";

/** Zoom, tilt and compass. Phones pinch to zoom, so they get the last two. */
export default function CameraControls({
  map,
  angle,
}: {
  map: RefObject<FlightMapHandle | null>;
  angle: CameraAngle;
}) {
  return (
    <div
      role="toolbar"
      aria-label="Camera"
      aria-orientation="vertical"
      className="panel flex flex-col divide-y divide-line max-md:absolute max-md:right-3 max-md:top-46 max-md:z-10"
    >
      <ToolButton
        label={angle.tilted ? "Look straight down" : "Tilt the map"}
        onClick={() => map.current?.toggleTilt()}
      >
        <span className="text-sm font-bold">{angle.tilted ? "2D" : "3D"}</span>
      </ToolButton>
      <ToolButton label="Turn north up" onClick={() => map.current?.faceNorth()}>
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className="size-5"
          style={{ transform: `rotate(${-angle.bearing}deg)` }}
        >
          <path d="M12 3l4 9H8z" fill="var(--accent)" />
          <path d="M12 21l4-9H8z" fill="var(--muted)" />
        </svg>
      </ToolButton>
      <ToolButton icon="plus" label="Zoom in" className="max-md:hidden" onClick={() => map.current?.zoomIn()} />
      <ToolButton icon="minus" label="Zoom out" className="max-md:hidden" onClick={() => map.current?.zoomOut()} />
      {document.fullscreenEnabled && (
        <ToolButton
          icon="expand"
          label="Full screen"
          className="max-md:hidden"
          onClick={() => {
            if (document.fullscreenElement) void document.exitFullscreen();
            else void document.documentElement.requestFullscreen();
          }}
        />
      )}
    </div>
  );
}
