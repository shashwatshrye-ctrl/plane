import type { LatLng } from "../../lib/geo";
import { mercatorX, mercatorY } from "./cameraView.ts";

/** Enough to cross the screen many times over; the rest is drawn whole. */
const MAX_DASHES = 800;

function lengthOf(line: LatLng[]) {
  let length = 0;
  for (let index = 1; index < line.length; index++) {
    const [from, to] = [line[index - 1], line[index]];
    length += Math.hypot(
      mercatorX(to[1]) - mercatorX(from[1]),
      mercatorY(to[0]) - mercatorY(from[0]),
    );
  }
  return length;
}

/**
 * Cuts a line into dashes that look equally long on the map at any zoom.
 * `period` is one dash and its gap, as a share of the world's width. They are
 * measured from the far end, so they stay put while the near end moves.
 */
export function dashes(line: LatLng[], period: number): [LatLng, LatLng][] {
  const result: [LatLng, LatLng][] = [];
  let travelled = period - (lengthOf(line) % period);
  for (let index = 1; index < line.length; index++) {
    const [from, to] = [line[index - 1], line[index]];
    const length = lengthOf([from, to]);
    if (length === 0) continue;
    if (result.length >= MAX_DASHES) {
      result.push([from, to]);
      continue;
    }
    const along = (distance: number): LatLng => {
      const share = Math.min(1, Math.max(0, distance / length));
      return [from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share];
    };
    // Where the current dash began, which may be on the stretch before.
    let start = -(travelled % period);
    for (; start < length && result.length < MAX_DASHES; start += period) {
      const end = start + period * 0.6;
      if (end > 0) result.push([along(start), along(end)]);
    }
    if (start < length) result.push([along(start), to]);
    travelled += length;
  }
  return result;
}
