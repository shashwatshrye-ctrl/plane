import assert from "node:assert/strict";
import { test } from "node:test";
import { flightsOnRoutes, searchAirports, toAirport } from "../app/lib/airports.ts";
import { compactRoutes, findRoutes, parseAirports } from "../app/lib/routes.ts";
import type { Flight } from "../app/components/types.ts";

const ROUTES = compactRoutes(
  [
    "\uFEFFCallsign,Code,Number,AirlineCode,AirportCodes",
    "UAE59,UAE,59,UAE,OMDB-EDDH",
    "UAE60,UAE,60,UAE,EDDH-OMDB",
    "QFA1,QFA,1,QFA,YSSY-WSSS-EGLL",
    "",
  ].join("\r\n"),
);
const AIRPORTS = parseAirports(
  [
    "Code,Name,ICAO,IATA,Location,CountryISO2,Latitude,Longitude,AltitudeFeet",
    "EDDH,Hamburg Airport,EDDH,HAM,Hamburg,DE,53.630402,9.988230,53",
    'OMDB,"Dubai ""DXB"", International",OMDB,DXB,Dubai,AE,25.252800,55.364399,62',
    "EGLL,London Heathrow Airport,EGLL,LHR,London,GB,51.470600,-0.461941,83",
    "YSSY,Sydney Airport,YSSY,SYD,Sydney,AU,-33.946,151.177,21",
    "WSSS,Changi,WSSS,SIN,Singapore,SG,1.35,103.99,22",
    "44AK,Unused Strip,44AK,,Wasilla,US,61.5,-150.1,230",
  ].join("\n"),
  ROUTES,
);

test("route files are cut down to callsign and airports", () => {
  assert.equal(ROUTES, "UAE59,OMDB-EDDH\nUAE60,EDDH-OMDB\nQFA1,YSSY-WSSS-EGLL");
});

test("only airports with routes are kept, quoted names included", () => {
  assert.equal(AIRPORTS.length, 5);
  assert.deepEqual(
    AIRPORTS.find(([code]) => code === "OMDB"),
    ["OMDB", "DXB", 'Dubai "DXB", International', "Dubai", 25.2528, 55.364399],
  );
});

test("routes are matched in the direction flown, across stops", () => {
  assert.deepEqual(Object.keys(findRoutes(ROUTES, "OMDB", "EDDH")), ["UAE59"]);
  assert.deepEqual(Object.keys(findRoutes(ROUTES, "YSSY", "EGLL")), ["QFA1"]);
  assert.deepEqual(Object.keys(findRoutes(ROUTES, "OMDB", null)), ["UAE59"]);
  assert.deepEqual(Object.keys(findRoutes(ROUTES, null, "OMDB")), ["UAE60"]);
  assert.deepEqual(findRoutes(ROUTES, "EGLL", "YSSY"), {});
});

test("airports are found by code, city or name", () => {
  const airports = AIRPORTS.map(toAirport);
  for (const query of ["ham", "EDDH", "hamb"]) {
    assert.equal(searchAirports(airports, query)[0].icao, "EDDH", query);
  }
  assert.equal(searchAirports(airports, "heathrow")[0].icao, "EGLL");
  assert.equal(searchAirports([{ ...airports[0], city: "São Paulo" }], "sao").length, 1);
});

test("a flight far from its listed route is left out", () => {
  const airports = new Map(AIRPORTS.map((row) => [row[0], toAirport(row)]));
  const at = (latitude: number, longitude: number) =>
    ({ callsign: "UAE59", onGround: false, latitude, longitude }) as Flight;
  const matches = findRoutes(ROUTES, "OMDB", "EDDH");
  assert.equal(flightsOnRoutes([at(44.8, 25.6)], matches, airports).length, 1);
  assert.equal(flightsOnRoutes([at(-33, 151)], matches, airports).length, 0);
});
