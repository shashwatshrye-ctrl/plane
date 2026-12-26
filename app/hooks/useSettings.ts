"use client";

import { useCallback, useState } from "react";
import type { Settings } from "../components/types";

const STORAGE_KEY = "plane-tracker:settings";

const DEFAULTS: Settings = {
  mapType: "dark",
  altitudeUnit: "ft",
  speedUnit: "kts",
  colorByAltitude: true,
  showLabels: true,
};

const CHOICES = {
  mapType: ["dark", "satellite", "light"],
  altitudeUnit: ["ft", "m"],
  speedUnit: ["kts", "km/h", "mph"],
  colorByAltitude: [true, false],
  showLabels: [true, false],
} satisfies { [Key in keyof Settings]: Settings[Key][] };

/** Reads saved settings, ignoring anything that is not a known choice. */
function readSettings(): Settings {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
    const valid = Object.entries(CHOICES).filter(([key, choices]) =>
      (choices as unknown[]).includes(saved?.[key]),
    );
    return { ...DEFAULTS, ...Object.fromEntries(valid.map(([key]) => [key, saved[key]])) };
  } catch {
    return DEFAULTS;
  }
}

export function useSettings() {
  const [settings, setSettings] = useState(readSettings);

  const update = useCallback((change: Partial<Settings>) => {
    setSettings((current) => {
      const next = { ...current, ...change };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Private browsing can refuse storage; the setting still applies now.
      }
      return next;
    });
  }, []);

  return [settings, update] as const;
}
