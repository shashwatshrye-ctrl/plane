"use client";

import type { RefObject } from "react";
import type { FlightMapHandle } from "../map/FlightMap";
import ToolButton from "./ToolButton";

export default function ZoomControls({ map }: { map: RefObject<FlightMapHandle | null> }) {
  return (
    <div className="panel pointer-events-auto flex flex-col p-1 max-md:hidden">
      <ToolButton icon="plus" label="Zoom in" onClick={() => map.current?.zoomIn()} />
      <ToolButton icon="minus" label="Zoom out" onClick={() => map.current?.zoomOut()} />
      {document.fullscreenEnabled && (
        <ToolButton
          icon="expand"
          label="Full screen"
          onClick={() => {
            if (document.fullscreenElement) void document.exitFullscreen();
            else void document.documentElement.requestFullscreen();
          }}
        />
      )}
    </div>
  );
}
