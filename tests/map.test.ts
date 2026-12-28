import assert from "node:assert/strict";
import test from "node:test";
import { greatCircle, unwrapLine } from "../app/lib/geo.ts";
import { mercatorX, mercatorY, toScreen, type CameraView } from "../app/components/map/cameraView.ts";
import { dashes } from "../app/components/map/dashes.ts";
import { withoutFolds } from "../app/components/map/flownTrack.ts";
import { placeInView, routeView } from "../app/components/map/routeView.ts";
import { buildModels, MESH_FLOATS, modelFor } from "../app/components/map/planeModels.ts";

const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
/** Looks at the globe from straight above 0° N 0° E, without perspective. */
const VIEW: CameraView = {
  flat: IDENTITY,
  globe: IDENTITY,
  globeness: 1,
  horizon: [0, 0, 1, 0],
  worldSize: 512,
  radius: 100,
  centerX: 0.5,
  width: 200,
  height: 200,
  zoom: 1,
  pitch: 0,
  topPx: 10,
};
const at = (lat: number, lon: number, share = 0) => toScreen(VIEW, mercatorX(lon), mercatorY(lat), share);

test("mercator puts the equator in the middle and north at the top", () => {
  assert.equal(mercatorX(0), 0.5);
  assert.ok(Math.abs(mercatorY(0) - 0.5) < 1e-12);
  assert.ok(mercatorY(60) < 0.5);
  assert.ok(Math.abs(mercatorY(90)) < 0.001);
});

test("the globe places points on screen by latitude and longitude", () => {
  const middle = at(0, 0)!;
  assert.ok(Math.abs(middle.x - 100) < 1e-6 && Math.abs(middle.y - 100) < 1e-6);
  const north = at(30, 0)!;
  assert.ok(Math.abs(north.y - 50) < 1e-6);
  assert.ok(at(0, 30)!.x > 100);
});

test("the far side of the globe is hidden", () => {
  assert.equal(at(0, 180), null);
  assert.equal(at(0, -120), null);
});

test("height lifts a point away from the globe's centre", () => {
  assert.ok(at(30, 0, 1)!.y < at(30, 0)!.y);
});

test("the flat map uses the nearest copy of the world", () => {
  const flat = { ...VIEW, globeness: 0, centerX: 0.99 };
  // 179° W lies just past the right edge, not back at the left one.
  assert.ok(toScreen(flat, mercatorX(-179), 0.5, 0)!.x > toScreen(flat, mercatorX(179), 0.5, 0)!.x);
});

test("every model is made of whole triangles with unit normals", () => {
  for (const detail of ["far", "near", "hero"] as const) {
    for (const mesh of Object.values(buildModels(detail))) {
      assert.ok(mesh.length > 0);
      assert.equal(mesh.length % (3 * MESH_FLOATS), 0);
      for (let index = 0; index < mesh.length; index += MESH_FLOATS) {
        const length = Math.hypot(mesh[index + 3], mesh[index + 4], mesh[index + 5]);
        assert.ok(Math.abs(length - 1) < 1e-5);
      }
    }
  }
});

test("emitter categories pick a model", () => {
  assert.equal(modelFor(0), "airliner");
  assert.equal(modelFor(2), "light");
  assert.equal(modelFor(8), "helicopter");
  assert.equal(modelFor(17), "vehicle");
});

test("dashes keep their length across the corners of a line", () => {
  // A tenth of the world's width along the equator, given in two uneven parts.
  const cut = dashes([[0, 0], [0, 7], [0, 36]], 0.01);
  assert.equal(cut.length, 10);
  const drawn = cut.reduce((sum, [from, to]) => sum + to[1] - from[1], 0);
  assert.ok(Math.abs(drawn - 36 * 0.6) < 1e-9);
});

test("dashes stay where they are while the near end moves", () => {
  const before = dashes([[0, 0], [0, 36]], 0.01);
  const after = dashes([[0, 1], [0, 36]], 0.01);
  assert.ok(Math.abs(before.at(-1)![0][1] - after.at(-1)![0][1]) < 1e-9);
});

test("very long dashed lines stop growing but still reach the end", () => {
  const cut = dashes([[0, 0], [0, 90], [0, 170]], 1e-6);
  assert.ok(cut.length < 810);
  assert.deepEqual(cut.at(-1)![1], [0, 170]);
});

test("a track does not fold back over itself", () => {
  const line = (...lons: number[]) => lons.map((lon) => ({ position: [50, lon] as [number, number] }));
  const lons = (track: ReturnType<typeof line>) => track.map(({ position }) => position[1]);
  // One point too far along in the middle, then two at the end.
  assert.deepEqual(lons(withoutFolds(line(0, 0.2, 0.15, 0.4))), [0, 0.15, 0.4]);
  assert.deepEqual(lons(withoutFolds(line(0, 0.2, 0.3, 0.1))), [0, 0.1]);
  // A long way back is a real return flight.
  assert.deepEqual(lons(withoutFolds(line(0, 5, 0))), [0, 5, 0]);
});

test("any route fits on screen, however long and wherever it goes", () => {
  const airports: Record<string, [number, number]> = {
    AMS: [52.31, 4.76], LHR: [51.47, -0.45], CDG: [49.01, 2.55], JFK: [40.64, -73.78],
    SIN: [1.36, 103.99], AKL: [-37.01, 174.79], DOH: [25.27, 51.61], LAX: [33.94, -118.41],
    DXB: [25.25, 55.36], SYD: [-33.95, 151.18], SCL: [-33.39, -70.79], PER: [-31.94, 115.97],
    NAN: [-17.76, 177.44], HNL: [21.32, -157.92],
  };
  const routes = "LHR-CDG AMS-JFK SIN-JFK AKL-DOH DXB-LAX SYD-SCL PER-LHR NAN-HNL".split(" ");
  const screens = [
    { width: 1096, height: 804, screenHeight: 804 }, // desktop, beside the card
    { width: 375, height: 385, screenHeight: 700 }, // phone, above the card
  ];
  for (const route of routes) {
    const [from, to] = route.split("-").map((code) => airports[code]);
    for (const area of screens) {
      const view = routeView(from, to, from, area);
      const points = [from, to].map((place) => placeInView(place, view, area.screenHeight));
      for (const point of points) {
        assert.ok(point, `${route} hides an airport`);
        assert.ok(Math.abs(point.x) < area.width / 2 && Math.abs(point.y) < area.height / 2, route);
      }
      const span = Math.hypot(points[0]!.x - points[1]!.x, points[0]!.y - points[1]!.y);
      assert.ok(span > 0.35 * Math.min(area.width, area.height), `${route} is needlessly small`);
    }
  }
});

test("a route over the date line does not run the other way round the globe", () => {
  const line = dashes(unwrapLine(greatCircle([33.94, -118.41], [1.36, 103.99], 120)), 0.004);
  for (const [from, to] of line) assert.ok(Math.abs(to[1] - from[1]) < 5);
});
