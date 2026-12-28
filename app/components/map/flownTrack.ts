import type { LatLng } from "../../lib/geo";

/** About 30 km. Longer ways back are real. */
const SHORT_DEGREES = 0.27;
/** Cosine of the turn; real turns this sharp are recorded in several steps. */
const REVERSAL = -0.9;

function isFold([aLat, aLon]: LatLng, [bLat, bLon]: LatLng, [cLat, cLon]: LatLng) {
  const squeeze = Math.cos((bLat * Math.PI) / 180);
  const [inX, inY] = [(bLon - aLon) * squeeze, bLat - aLat];
  const [outX, outY] = [(cLon - bLon) * squeeze, cLat - bLat];
  const [before, after] = [Math.hypot(inX, inY), Math.hypot(outX, outY)];
  return (
    before > 0 && after > 0 && after < SHORT_DEGREES &&
    (inX * outX + inY * outY) / (before * after) < REVERSAL
  );
}

/**
 * Recorded points and live reports come from different clocks, so a point can
 * lie a little ahead of the one after it. Leaves such points out, or the line
 * would fold back over itself.
 */
export function withoutFolds<Point extends { position: LatLng }>(track: Point[]): Point[] {
  const kept: Point[] = [];
  for (const point of track) {
    while (
      kept.length >= 2 &&
      isFold(kept[kept.length - 2].position, kept[kept.length - 1].position, point.position)
    ) {
      kept.pop();
    }
    kept.push(point);
  }
  return kept;
}
