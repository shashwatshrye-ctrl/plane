import L from "leaflet";

type Stop = [grey: number, red: number, green: number, blue: number];

/** What Esri's grey map draws at each grey: sea at 208, land at 230 to 240, roads at 255. */
const TINTS: Record<"day" | "night", Stop[]> = {
  day: [
    [0, 122, 140, 150],
    [190, 184, 210, 223],
    [208, 207, 227, 238],
    [226, 226, 223, 212],
    [240, 244, 241, 232],
    [255, 255, 255, 255],
  ],
  night: [
    [0, 90, 108, 120],
    [190, 16, 24, 31],
    [208, 20, 30, 38],
    [226, 52, 68, 79],
    [240, 38, 52, 62],
    [255, 66, 84, 96],
  ],
};

function lookupTable(stops: Stop[]) {
  const table = new Uint8ClampedArray(256 * 3);
  for (let grey = 0; grey < 256; grey++) {
    const next = Math.max(1, stops.findIndex(([at]) => at >= grey));
    const [low, high] = [stops[next - 1], stops[next]];
    const share = (grey - low[0]) / (high[0] - low[0]);
    for (let channel = 0; channel < 3; channel++) {
      const from = low[channel + 1];
      table[grey * 3 + channel] = from + (high[channel + 1] - from) * share;
    }
  }
  return table;
}

/** Draws a grey tile set in the app's own colours, once per tile as it loads. */
export function tintedTiles(url: string, tint: keyof typeof TINTS, options: L.GridLayerOptions) {
  const table = lookupTable(TINTS[tint]);
  const Layer = L.GridLayer.extend({
    createTile(coords: L.Coords, done: L.DoneCallback) {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 256;
      const image = new Image();
      image.crossOrigin = "anonymous";
      image.onload = () => {
        const context = canvas.getContext("2d", { willReadFrequently: true })!;
        context.drawImage(image, 0, 0);
        const picture = context.getImageData(0, 0, 256, 256);
        const { data } = picture;
        for (let index = 0; index < data.length; index += 4) {
          const at = data[index] * 3;
          data[index] = table[at];
          data[index + 1] = table[at + 1];
          data[index + 2] = table[at + 2];
        }
        context.putImageData(picture, 0, 0);
        done(undefined, canvas);
      };
      image.onerror = () => done(new Error("Map tile failed to load"), canvas);
      image.src = L.Util.template(url, coords);
      return canvas;
    },
  }) as unknown as new (options: L.GridLayerOptions) => L.GridLayer;
  return new Layer(options);
}
