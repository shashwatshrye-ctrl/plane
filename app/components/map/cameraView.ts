import type { CustomRenderMethodInput, Map as MapLibreMap } from "maplibre-gl";

/** Flight levels are drawn against this height. */
const TOP_FT = 40_000;

/**
 * What it takes to place something on screen for one frame. The map is a globe
 * when zoomed out, flat when zoomed in and a mix of the two in between, so
 * both matrices are kept.
 */
export interface CameraView {
  flat: ArrayLike<number>;
  globe: ArrayLike<number>;
  /** 1 on the globe, 0 on the flat map. */
  globeness: number;
  /** Plane through the horizon; points behind it are hidden by the Earth. */
  horizon: [number, number, number, number];
  /** Size of the whole flat world, and of the globe's radius, in pixels. */
  worldSize: number;
  radius: number;
  centerX: number;
  width: number;
  height: number;
  zoom: number;
  pitch: number;
  /** Pixels between the ground and 40,000 ft. */
  topPx: number;
}

export const mercatorX = (lon: number) => lon / 360 + 0.5;
export const mercatorY = (lat: number) => {
  const sin = Math.sin((Math.max(-85.05, Math.min(85.05, lat)) * Math.PI) / 180);
  return 0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI);
};

/**
 * True heights would be invisible from afar and out of frame close up, so the
 * height of the sky is set per zoom level instead.
 */
function skyHeight(zoom: number) {
  return 12 + 150 * Math.min(1, Math.max(0, (zoom - 2) / 7)) ** 1.4;
}

export function readCamera(map: MapLibreMap, input: CustomRenderMethodInput): CameraView {
  const { mainMatrix, fallbackMatrix, projectionTransition, clippingPlane } =
    input.defaultProjectionData;
  const { lng, lat } = map.getCenter();
  const zoom = map.getZoom();
  const worldSize = 512 * 2 ** zoom;
  const { clientWidth: width, clientHeight: height } = map.getCanvas();
  return {
    flat: fallbackMatrix,
    globe: mainMatrix,
    globeness: projectionTransition,
    horizon: clippingPlane,
    worldSize,
    radius: worldSize / (2 * Math.PI) / Math.cos((lat * Math.PI) / 180),
    centerX: mercatorX(lng),
    width,
    height,
    zoom,
    pitch: map.getPitch(),
    topPx: skyHeight(zoom),
  };
}

export const heightShare = (feet: number | null) => Math.max(0, feet ?? 0) / TOP_FT;

function multiply(m: ArrayLike<number>, x: number, y: number, z: number) {
  return [
    m[0] * x + m[4] * y + m[8] * z + m[12],
    m[1] * x + m[5] * y + m[9] * z + m[13],
    m[3] * x + m[7] * y + m[11] * z + m[15],
  ];
}

/** Screen position and distance of a flat-map point, or null when it is not visible. */
export function toScreen(view: CameraView, x: number, y: number, share: number) {
  const lift = share * view.topPx;
  let clip = [0, 0, 0];
  if (view.globeness > 0) {
    const longitude = (x - 0.5) * 2 * Math.PI;
    const latitude = 2 * Math.atan(Math.exp(Math.PI - y * 2 * Math.PI)) - Math.PI / 2;
    const up = [
      Math.sin(longitude) * Math.cos(latitude),
      Math.sin(latitude),
      Math.cos(longitude) * Math.cos(latitude),
    ];
    const [a, b, c, d] = view.horizon;
    const reach = 1 + lift / view.radius;
    if (up[0] * reach * a + up[1] * reach * b + up[2] * reach * c + d < 0) return null;
    clip = multiply(view.globe, up[0] * reach, up[1] * reach, up[2] * reach);
  }
  if (view.globeness < 1) {
    const near = x + Math.round(view.centerX - x);
    const flat = multiply(view.flat, near, y, lift / view.worldSize);
    clip = clip.map((value, index) => value * view.globeness + flat[index] * (1 - view.globeness));
  }
  if (clip[2] <= 0) return null;
  return {
    x: (clip[0] / clip[2] / 2 + 0.5) * view.width,
    y: (0.5 - clip[1] / clip[2] / 2) * view.height,
    depth: clip[2],
  };
}
