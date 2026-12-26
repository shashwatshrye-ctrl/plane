import type { Flight } from "../../lib/types";

/** Each compares in the order shown on the first click. */
export const SORTS = {
  callsign: { label: "Flight", compare: (a: Flight, b: Flight) => a.callsign.localeCompare(b.callsign) },
  aircraft: {
    label: "Aircraft",
    // "zzzz" sorts unknown types after every real one.
    compare: (a: Flight, b: Flight) => (a.typeCode ?? "zzzz").localeCompare(b.typeCode ?? "zzzz"),
  },
  altitude: { label: "Altitude", compare: (a: Flight, b: Flight) => (b.altitudeFt ?? -1) - (a.altitudeFt ?? -1) },
  speed: { label: "Speed", compare: (a: Flight, b: Flight) => (b.speedKts ?? -1) - (a.speedKts ?? -1) },
};
export type SortKey = keyof typeof SORTS;

/** Shared by the headings and the rows, so they line up. */
export const COLUMNS = "grid grid-cols-[1.25rem_minmax(0,1fr)_4rem_4rem_2.75rem] gap-x-2 px-3";
