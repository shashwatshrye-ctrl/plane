import { useState } from "react";
import type { LatLng } from "../../lib/geo";
import { Icon } from "../ui/Icon";

const PLACES: { name: string; center: LatLng; zoom: number }[] = [
  { name: "World", center: [25, 15], zoom: 2 },
  { name: "Europe", center: [50, 11], zoom: 5 },
  { name: "North America", center: [40, -96], zoom: 4 },
  { name: "South America", center: [-17, -60], zoom: 4 },
  { name: "Middle East", center: [27, 48], zoom: 5 },
  { name: "Africa", center: [3, 20], zoom: 4 },
  { name: "South Asia", center: [21, 79], zoom: 5 },
  { name: "East Asia", center: [33, 120], zoom: 4 },
  { name: "Southeast Asia", center: [6, 110], zoom: 5 },
  { name: "Australia and NZ", center: [-30, 148], zoom: 4 },
];

export default function PlacesMenu({ onGoTo }: { onGoTo: (center: LatLng, zoom: number) => void }) {
  const [problem, setProblem] = useState<string | null>(null);

  function goToMyLocation() {
    setProblem(null);
    if (!navigator.geolocation) {
      setProblem("This browser cannot share your location.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => onGoTo([coords.latitude, coords.longitude], 8),
      () => setProblem("Your location is not available. Check the browser's location permission."),
      { timeout: 10_000, maximumAge: 300_000 },
    );
  }

  return (
    <div className="grid grid-cols-2 gap-1 text-sm">
      <button
        type="button"
        onClick={goToMyLocation}
        className="col-span-2 flex items-center gap-2 rounded-xl px-3 py-2.5 text-left font-bold hover:bg-sunk"
      >
        <Icon name="locate" /> Near me
      </button>
      {problem && (
        <p role="alert" className="col-span-2 px-3 pb-2 text-xs text-danger">
          {problem}
        </p>
      )}
      {PLACES.map(({ name, center, zoom }) => (
        <button
          key={name}
          type="button"
          onClick={() => onGoTo(center, zoom)}
          className="rounded-xl px-3 py-2.5 text-left hover:bg-sunk"
        >
          {name}
        </button>
      ))}
    </div>
  );
}
