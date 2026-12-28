import { useState } from "react";
import type { LatLng } from "../../lib/geo";
import { Icon } from "../ui/Icon";

const PLACES: { name: string; center: LatLng; zoom: number }[] = [
  { name: "Europe", center: [50, 11], zoom: 4 },
  { name: "North America", center: [40, -96], zoom: 3 },
  { name: "South America", center: [-17, -60], zoom: 3 },
  { name: "Middle East", center: [27, 48], zoom: 4 },
  { name: "Africa", center: [3, 20], zoom: 3 },
  { name: "South Asia", center: [21, 79], zoom: 4 },
  { name: "East Asia", center: [33, 120], zoom: 3 },
  { name: "Southeast Asia", center: [6, 110], zoom: 4 },
  { name: "Australia and NZ", center: [-30, 148], zoom: 3 },
];

export default function PlacesMenu({
  onGoTo,
  onShowWorld,
}: {
  onGoTo: (center: LatLng, zoom: number) => void;
  onShowWorld: () => void;
}) {
  const [problem, setProblem] = useState<string | null>(null);

  function goToMyLocation() {
    setProblem(null);
    if (!navigator.geolocation) {
      setProblem("This browser cannot share your location.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => onGoTo([coords.latitude, coords.longitude], 7),
      () => setProblem("Your location is not available. Check the browser's location permission."),
      { timeout: 10_000, maximumAge: 300_000 },
    );
  }

  return (
    <div className="-m-2 grid grid-cols-2 text-sm">
      <button
        type="button"
        onClick={goToMyLocation}
        className="col-span-2 flex items-center gap-2 rounded-sm px-2 py-2.5 text-left font-bold hover:bg-sunk"
      >
        <Icon name="locate" /> Near me
      </button>
      {problem && (
        <p role="alert" className="col-span-2 px-3 pb-2 text-xs text-danger">
          {problem}
        </p>
      )}
      <button type="button" onClick={onShowWorld} className="rounded-sm px-2 py-2.5 text-left hover:bg-sunk">
        Whole world
      </button>
      {PLACES.map(({ name, center, zoom }) => (
        <button
          key={name}
          type="button"
          onClick={() => onGoTo(center, zoom)}
          className="rounded-sm px-2 py-2.5 text-left hover:bg-sunk"
        >
          {name}
        </button>
      ))}
    </div>
  );
}
