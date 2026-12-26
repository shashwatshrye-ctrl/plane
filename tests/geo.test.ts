import assert from "node:assert/strict";
import { test } from "node:test";
import {
  compassPoint,
  deadReckon,
  distanceKm,
  fillGaps,
  flightPathAngle,
  greatCircle,
  routeProgress,
  unwrapLine,
  type LatLng,
} from "../app/lib/geo.ts";
import { formatAltitude, formatDuration, formatSpeed, formatVerticalRate } from "../app/lib/format.ts";

const LHR: LatLng = [51.4706, -0.46194];
const JFK: LatLng = [40.6398, -73.7789];

test("great-circle distance matches the published LHR–JFK figure", () => {
  assert.ok(Math.abs(distanceKm(LHR, JFK) - 5540) < 15);
});

test("dead reckoning covers the right distance in the right direction", () => {
  const next = deadReckon(LHR, 90, 480, 60);
  assert.ok(Math.abs(distanceKm(LHR, next) - 14.8) < 0.2);
  assert.ok(next[1] > LHR[1]);
  assert.equal(next[0].toFixed(4), LHR[0].toFixed(4));
  assert.ok(deadReckon([0, 179.99], 90, 480, 60)[1] < -179, "wraps at the antimeridian");
});

test("lines crossing the antimeridian stay continuous", () => {
  assert.deepEqual(unwrapLine([[0, 179], [0, -179], [0, -178]]), [[0, 179], [0, 181], [0, 182]]);
});

test("great circles start and end at the airports", () => {
  const line = greatCircle(LHR, JFK);
  assert.ok(distanceKm(line[0], LHR) < 1);
  assert.ok(distanceKm(line.at(-1)!, JFK) < 1);
  assert.ok(Math.max(...line.map(([lat]) => lat)) > 52, "arcs north over the Atlantic");
});

test("route progress rejects routes the aircraft is not flying", () => {
  const middle = greatCircle(LHR, JFK)[24];
  assert.ok(Math.abs(routeProgress(LHR, JFK, middle)!.fraction - 0.5) < 0.01);
  assert.equal(routeProgress(LHR, JFK, [28.6, 77.2]), null);
});

test("compass points cover all eight directions", () => {
  assert.deepEqual([0, 44, 90, 216, 337, 338, 360].map(compassPoint), ["N", "NE", "E", "SW", "NW", "N", "N"]);
});

test("a normal descent is about three degrees", () => {
  assert.ok(Math.abs(flightPathAngle(-740, 140) + 3) < 0.1);
  assert.equal(flightPathAngle(500, 0), 0);
});

test("units are converted for display", () => {
  assert.equal(formatAltitude(33_000, "m"), "10,058 m");
  assert.equal(formatAltitude(0, "ft"), "0 ft");
  assert.equal(formatSpeed(431, "km/h"), "798 km/h");
  assert.equal(formatSpeed(null, "kts"), "—");
  assert.equal(formatVerticalRate(-1200, "ft"), "−1,200 ft/min");
  assert.equal(formatVerticalRate(20, "ft"), "Level");
  assert.equal(formatDuration(125), "2 h 05 min");
});

test("long gaps are bridged along the great circle, short ones left alone", () => {
  assert.equal(fillGaps([[51, 0], [51.1, 0.1]]).length, 2);
  const line = fillGaps([LHR, JFK]);
  assert.ok(line.length > 10);
  assert.deepEqual(line[0], LHR);
  assert.deepEqual(line.at(-1), JFK);
});
