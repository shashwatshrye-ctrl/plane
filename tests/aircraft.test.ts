import assert from "node:assert/strict";
import { test } from "node:test";
import {
  countByCountry,
  dropSpikes,
  extendHistory,
  fromOpenSky,
  fromReadsb,
  flightsInBounds,
  fromReadsbTrace,
  joinTrack,
  matchesFilters,
  mergeRegion,
  searchFlights,
  toFlight,
} from "../app/lib/aircraft.ts";
import { DEFAULT_FILTERS, type Flight } from "../app/lib/types.ts";
import { applyFilters, describeFilters, toggleBand, toggleCountry, trafficRows } from "../app/lib/trafficFilter.ts";
import { trafficStats } from "../app/lib/traffic.ts";
import { countryFromHex } from "../app/lib/countries.ts";

const LIMITS = { altitude: 45_000, speed: 650 };
const STATE = [
  "39de4f", "TVF119W ", "France", 1000, 1005, 0.9581, 46.0757, 10058.4, false,
  221.94, 216.23, 0, null, 10485.12, "7640", false, 0, 4,
];

function flight(overrides: Partial<Flight> = {}): Flight {
  return { ...toFlight(fromOpenSky(STATE, 1010)!, 100_000), ...overrides };
}

test("OpenSky states are converted to aviation units", () => {
  const result = flight();
  assert.equal(result.callsign, "TVF119W");
  assert.equal(result.altitudeFt, 33_000);
  assert.equal(result.speedKts, 431);
  assert.equal(result.category, 4);
  assert.equal(result.positionAt, 90_000, "position age is taken from time_position");
});

test("aircraft without a position are dropped", () => {
  const state = [...STATE];
  state[5] = null;
  assert.equal(fromOpenSky(state, 1010), null);
  assert.equal(fromReadsb({ hex: "a87318", flight: "UAL946" }), null);
});

test("readsb aircraft are converted, including on-ground altitude", () => {
  const air = toFlight(
    fromReadsb({
      hex: "a87318", type: "adsb_icao", flight: "UAL946  ", r: "N64321", t: "A21N",
      alt_baro: 35000, gs: 505.4, track: 71.06, baro_rate: 0, squawk: "6342",
      category: "A3", lat: 51.46, lon: -0.81, seen_pos: 0.2,
    })!,
    0,
  );
  assert.equal(air.callsign, "UAL946");
  assert.equal(air.country, "United States");
  assert.equal(air.category, 4);
  assert.equal(air.onGround, false);
  const ground = toFlight(fromReadsb({ hex: "400a0f", alt_baro: "ground", lat: 1, lon: 1 })!, 0);
  assert.equal(ground.onGround, true);
  assert.equal(ground.altitudeFt, null);
});

test("a missing callsign falls back to registration, then hex", () => {
  const row = fromReadsb({ hex: "a87318", r: "N64321", lat: 1, lon: 1 })!;
  assert.equal(toFlight(row, 0).callsign, "N64321");
  assert.equal(toFlight(row, 0).hasCallsign, false);
  row[15] = null;
  assert.equal(toFlight(row, 0).callsign, "A87318");
});

test("sliders at their end mean no limit", () => {
  const high = flight({ altitudeFt: 51_000, speedKts: 700 });
  assert.equal(matchesFilters(high, DEFAULT_FILTERS, LIMITS), true);
  assert.equal(matchesFilters(high, { ...DEFAULT_FILTERS, maxAltitude: 44_000 }, LIMITS), false);
});

test("filters handle ground traffic, country, emergencies and unknown values", () => {
  assert.equal(matchesFilters(flight({ onGround: true }), DEFAULT_FILTERS, LIMITS), false);
  assert.equal(
    matchesFilters(flight({ onGround: true }), { ...DEFAULT_FILTERS, showGround: true }, LIMITS),
    true,
  );
  assert.equal(matchesFilters(flight(), { ...DEFAULT_FILTERS, country: "Spain" }, LIMITS), false);
  const emergency = { ...DEFAULT_FILTERS, emergencyOnly: true };
  assert.equal(matchesFilters(flight(), emergency, LIMITS), false);
  assert.equal(matchesFilters(flight({ squawk: "7700" }), emergency, LIMITS), true);
  const unknown = flight({ altitudeFt: null });
  assert.equal(matchesFilters(unknown, DEFAULT_FILTERS, LIMITS), true);
  assert.equal(matchesFilters(unknown, { ...DEFAULT_FILTERS, minAltitude: 1000 }, LIMITS), false);
});

test("search ranks exact and prefix callsigns above countries", () => {
  const all = [
    flight({ id: "000001", callsign: "XFRA1", country: "Spain" }),
    flight({ id: "000002", callsign: "ABC1", country: "France" }),
    flight({ id: "000003", callsign: "FRA9", country: "Spain" }),
    flight({ id: "000004", callsign: "FRA", country: "Spain" }),
  ];
  assert.deepEqual(
    searchFlights(all, " fra ").map((item) => item.callsign),
    ["FRA", "FRA9", "XFRA1", "ABC1"],
  );
  assert.deepEqual(searchFlights(all, "  "), []);
});

test("search finds aircraft by type code, address and registration without its hyphen", () => {
  const jet = flight({ id: "89611c", callsign: "UAE59", registration: "A6-ECU", typeCode: "B77W" });
  const other = flight();
  for (const query of ["B77W", "89611C", "A6-ECU", "a6ecu"]) {
    assert.deepEqual(searchFlights([other, jet], query), [jet], query);
  }
  assert.deepEqual(searchFlights([jet], "-"), []);
});

test("history only grows when an aircraft reports a new position", () => {
  const first = extendHistory(new Map(), [flight()]);
  const same = extendHistory(first, [flight()]);
  assert.equal(same.get("39de4f")!.length, 1);
  const moved = extendHistory(same, [flight({ latitude: 47, positionAt: 120_000 })]);
  assert.equal(moved.get("39de4f")!.length, 2);
  assert.equal(extendHistory(moved, []).size, 0);
});

test("history is capped", () => {
  let history = new Map();
  for (let i = 0; i < 100; i++) {
    history = extendHistory(history, [flight({ latitude: i / 10, positionAt: i * 20_000 + 1000 })]);
  }
  assert.equal(history.get("39de4f").length, 40);
});

test("recorded and observed tracks join without overlapping", () => {
  const point = (time: number) => ({ time, latitude: 0, longitude: 0, altitudeFt: 0 });
  assert.deepEqual(
    joinTrack([point(1), point(5)], [point(4), point(5), point(9)]).map((item) => item.time),
    [1, 5, 9],
  );
});

test("countries come from the ICAO address block", () => {
  assert.equal(countryFromHex("4b8412"), "Turkey");
  assert.equal(countryFromHex("ffffff"), null);
  assert.equal(countryFromHex("zz"), null);
});

test("position spikes no aircraft could fly are removed from tracks", () => {
  // Taken from a real OpenSky track that jumps 680 km east and back in 90 s.
  const at = (time: number, latitude: number, longitude: number) => ({
    time, latitude, longitude, altitudeFt: 10_000,
  });
  const track = [at(0, 51.43, -2.65), at(28, 51.42, -2.59), at(56, 51.416, 7.22), at(116, 51.403, -2.33), at(176, 51.4, -2.1)];
  assert.deepEqual(dropSpikes(track).map((point) => point.time), [0, 28, 116, 176]);
  const ocean = [at(0, 52.45, -58.2), at(9867, 53.94, -14.77), at(10_684, 53.35, -11.62)];
  assert.equal(dropSpikes(ocean).length, 3, "long gaps in coverage are kept");
});

test("altitudes are kept within what aircraft can really report", () => {
  const withAltitude = (meters: number) => {
    const state = [...STATE];
    state[7] = meters;
    return fromOpenSky(state, 1010)![5];
  };
  assert.equal(withAltitude(-70), 0);
  assert.equal(withAltitude(27_340), null);
  assert.equal(withAltitude(13_716), 45_000);
});

test("readsb traces give the current leg only, without the wait at the gate", () => {
  const track = fromReadsbTrace({
    timestamp: 1000,
    trace: [
      [0, 10, 10, 30_000, 400, 90, 2],
      [100, 11, 11, "ground", 0, 90, 0],
      [200, 11, 11, "ground", 0, 90, 3],
      [300, 11, 11.01, "ground", 5, 90, 0],
      [400, 11, 11.02, "ground", 120, 90, 0],
      [500, 11.1, 11.1, 2_000, 180, 90, 0],
      [600, 11.3, 11.4, 9_000, 280, 90, 0],
    ],
  });
  assert.deepEqual(track.map((point) => point.time), [1400, 1500, 1600]);
  assert.deepEqual(track.map((point) => point.altitudeFt), [0, 2_000, 9_000]);
  assert.deepEqual(fromReadsbTrace({ error: "not found" }), []);
});

test("long traces are thinned but keep the latest position", () => {
  const trace = Array.from({ length: 5_000 }, (_, i) => [i, i / 1000, 0, 30_000, 400, 0, 0]);
  const track = fromReadsbTrace({ timestamp: 0, trace });
  assert.ok(track.length <= 401);
  assert.equal(track.at(-1)!.time, 4_999);
});

test("speeds no airliner could fly are treated as unknown", () => {
  const speed = (kts: number, altitude: number, category = 4) => {
    const row = fromOpenSky(STATE, 1010)!;
    row[5] = altitude;
    row[6] = kts;
    row[12] = category;
    return toFlight(row, 0).speedKts;
  };
  assert.equal(speed(1_053, 13_500), null);
  assert.equal(speed(6, 34_000), null);
  assert.equal(speed(6, 34_000, 10), 6, "balloons drift slowly");
  assert.equal(speed(620, 38_000), 620, "jet stream tailwind");
  assert.equal(speed(40, 1_200), 40);
});

test("a fresh region replaces its own flights and keeps the newest reports", () => {
  const now = 1_000_000;
  const at = (id: string, positionAt: number, region: number) => flight({ id, positionAt, region });
  const known = [
    at("landed", now - 60_000, 1),
    at("elsewhere", now - 60_000, 2),
    at("newer", now - 1_000, 2),
    at("ancient", now - 600_000, 2),
  ];
  const fresh = [flight({ id: "newer", positionAt: now - 9_000 }), flight({ id: "new", positionAt: now })];
  const merged = mergeRegion(known, fresh, 1, now);
  assert.deepEqual(merged.map(({ id }) => id), ["elsewhere", "newer", "new"]);
  assert.equal(merged[1].region, 2);
  assert.equal(merged[2].region, 1);
});

test("flights are found in view even when the map runs past the date line", () => {
  const fiji = flight({ latitude: -18, longitude: 178 });
  const samoa = flight({ latitude: -14, longitude: -172 });
  const paris = flight({ latitude: 49, longitude: 2 });
  const pacific = { south: -30, north: 0, west: 170, east: 200 };
  assert.deepEqual(flightsInBounds([fiji, samoa, paris], pacific), [fiji, samoa]);
});

test("countries are totalled in alphabetical order, skipping unknown ones", () => {
  const from = (country: string | null) => flight({ country });
  assert.deepEqual(countByCountry([from("Peru"), from(null), from("Chile"), from("Peru")]), [
    ["Chile", 1],
    ["Peru", 2],
  ]);
});

test("traffic totals leave out aircraft on the ground", () => {
  const stats = trafficStats([
    flight({ country: "Peru", altitudeFt: 35_000, speedKts: 400, verticalRateFpm: 1_200, onGround: false }),
    flight({ country: "Peru", altitudeFt: 5_000, speedKts: 200, verticalRateFpm: -900, onGround: false }),
    flight({ country: "Chile", altitudeFt: 0, speedKts: 10, verticalRateFpm: 0, onGround: true }),
  ]);
  assert.equal(stats.airborne, 2);
  assert.equal(stats.climbing, 1);
  assert.equal(stats.descending, 1);
  assert.equal(stats.speed, 300);
  assert.deepEqual(stats.countries, [["Peru", 2]]);
  assert.equal(stats.bands.reduce((sum, total) => sum + total, 0), 2);
});

test("traffic rows filter the map and count the same planes", () => {
  const flights = [
    flight({ id: "a", country: "Peru", altitudeFt: 30_000 }),
    flight({ id: "b", country: "Peru", altitudeFt: 29_975 }),
    flight({ id: "c", country: "Chile", altitudeFt: 41_000 }),
  ];
  const rows = trafficRows(flights, DEFAULT_FILTERS);
  rows.bands.forEach((total, index) => {
    const filters = { ...DEFAULT_FILTERS, ...toggleBand(DEFAULT_FILTERS, index) };
    assert.equal(applyFilters(flights, filters).length, total, `band ${index}`);
    assert.deepEqual({ ...filters, ...toggleBand(filters, index) }, DEFAULT_FILTERS, "a second click clears it");
  });
  const peru = { ...DEFAULT_FILTERS, ...toggleCountry(DEFAULT_FILTERS, "Peru") };
  assert.equal(applyFilters(flights, peru).length, 2);
  assert.deepEqual(trafficRows(flights, peru).countries, rows.countries, "other countries stay on offer");
  const units = { altitudeUnit: "ft", speedUnit: "kts" } as Parameters<typeof describeFilters>[1];
  assert.equal(describeFilters({ ...peru, ...toggleBand(peru, 3) }, units), "Peru, 30k to 40k ft");
  assert.equal(describeFilters({ ...DEFAULT_FILTERS, showGround: true }, units), null);
});
