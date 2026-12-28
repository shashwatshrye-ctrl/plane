"use client";

import { useEffect, useRef, useState } from "react";
import type { LatLng } from "../../lib/geo";
import DisplayMenu, { type DisplayMenuProps } from "./DisplayMenu";
import FilterMenu, { type FilterMenuProps } from "./FilterMenu";
import PlacesMenu from "./PlacesMenu";
import ToolButton from "./ToolButton";

const MENU_NAMES = { filters: "Filters", places: "Go to a place", display: "Map and units" };
type Menu = keyof typeof MENU_NAMES;

interface MapToolsProps extends FilterMenuProps, DisplayMenuProps {
  showWeather: boolean;
  onToggleWeather: () => void;
  onGoTo: (center: LatLng, zoom: number) => void;
  onShowWorld: () => void;
}

export default function MapTools(props: MapToolsProps) {
  const [menu, setMenu] = useState<Menu | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const { activeFilterCount, showWeather } = props;

  useEffect(() => {
    if (!menu) return;
    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setMenu(null);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      setMenu(null);
    }
    // Capture, so closing a menu does not also close the flight behind it.
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("keydown", onKeyDown, true);
    };
  }, [menu]);

  const toggle = (name: Menu) => setMenu((current) => (current === name ? null : name));

  return (
    <div ref={rootRef} className="pointer-events-auto relative max-md:static">
      <div role="toolbar" aria-label="Map tools" aria-orientation="vertical" className="panel flex flex-col divide-y divide-line max-md:absolute max-md:right-3 max-md:top-3 max-md:z-10">
        <ToolButton icon="filter" label={MENU_NAMES.filters} expanded={menu === "filters"} badge={activeFilterCount} onClick={() => toggle("filters")} />
        <ToolButton icon="globe" label={MENU_NAMES.places} expanded={menu === "places"} onClick={() => toggle("places")} />
        <ToolButton icon="rain" label="Rain radar" pressed={showWeather} onClick={props.onToggleWeather} />
        <ToolButton icon="layers" label={MENU_NAMES.display} expanded={menu === "display"} onClick={() => toggle("display")} />
      </div>

      {menu && (
        <div
          role="group"
          aria-label={MENU_NAMES[menu]}
          className="panel absolute z-30 max-h-[min(34rem,calc(100dvh-9rem))] overflow-y-auto p-4 max-md:inset-x-3 max-md:bottom-3 md:top-0 md:right-full md:mr-2 md:w-84"
        >
          {menu === "filters" && <FilterMenu {...props} />}
          {menu === "places" && (
            <PlacesMenu
              onGoTo={(center, zoom) => {
                props.onGoTo(center, zoom);
                setMenu(null);
              }}
              onShowWorld={() => {
                props.onShowWorld();
                setMenu(null);
              }}
            />
          )}
          {menu === "display" && <DisplayMenu {...props} />}
        </div>
      )}
    </div>
  );
}
