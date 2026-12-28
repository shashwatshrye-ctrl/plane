import type { ExpressionSpecification, LayerSpecification, StyleSpecification } from "maplibre-gl";
import type { MapType } from "../../lib/types";

const COLORS = {
  water: "#111a21",
  land: "#232b31",
  ice: "#323d45",
  wood: "#222d2d",
  town: "#2d363d",
  road: "#3a454e",
  border: "#4b5963",
  region: "#2f3940",
  runway: "#66737c",
  town_text: "#98a3aa",
  country_text: "#74818a",
  water_text: "#4a5c68",
  halo: "#0b1014",
};

const REGULAR = ["Noto Sans Regular"];
const BOLD = ["Noto Sans Bold"];
const NAME: ExpressionSpecification = ["coalesce", ["get", "name:en"], ["get", "name"]];

/** Grows a line from hair-thin to `to` pixels between two zoom levels. */
const widen = (fromZoom: number, from: number, toZoom: number, to: number): ExpressionSpecification => [
  "interpolate",
  ["exponential", 1.6],
  ["zoom"],
  fromZoom,
  from,
  toZoom,
  to,
];

/** The drawn ground, hidden while satellite pictures are on. */
const GROUND: LayerSpecification[] = [
  {
    id: "ice",
    type: "fill",
    source: "world",
    "source-layer": "landcover",
    filter: ["==", ["get", "class"], "ice"],
    paint: { "fill-color": COLORS.ice, "fill-antialias": false },
  },
  {
    id: "wood",
    type: "fill",
    source: "world",
    "source-layer": "landcover",
    minzoom: 5,
    filter: ["==", ["get", "class"], "wood"],
    paint: { "fill-color": COLORS.wood, "fill-antialias": false },
  },
  {
    id: "towns",
    type: "fill",
    source: "world",
    "source-layer": "landuse",
    minzoom: 5,
    filter: ["match", ["get", "class"], ["residential", "suburb", "commercial", "industrial"], true, false],
    paint: { "fill-color": COLORS.town, "fill-antialias": false },
  },
  {
    id: "hills",
    type: "hillshade",
    source: "heights",
    minzoom: 3,
    paint: {
      "hillshade-exaggeration": ["interpolate", ["linear"], ["zoom"], 3, 0.25, 7, 0.5],
      "hillshade-shadow-color": "#07090b",
      "hillshade-highlight-color": "#56636c",
      "hillshade-accent-color": "#0d1114",
    },
  },
  {
    id: "water",
    type: "fill",
    source: "world",
    "source-layer": "water",
    paint: { "fill-color": COLORS.water },
  },
  {
    id: "roads",
    type: "line",
    source: "world",
    "source-layer": "transportation",
    minzoom: 6,
    filter: ["match", ["get", "class"], ["motorway", "trunk", "primary"], true, false],
    paint: { "line-color": COLORS.road, "line-width": widen(6, 0.4, 13, 3) },
  },
];

const LINES_AND_NAMES: LayerSpecification[] = [
  {
    id: "runway-areas",
    type: "fill",
    source: "world",
    "source-layer": "aeroway",
    filter: ["all", ["==", ["geometry-type"], "Polygon"], ["match", ["get", "class"], ["runway", "taxiway", "apron"], true, false]],
    paint: { "fill-color": COLORS.runway, "fill-opacity": 0.35 },
  },
  {
    id: "runways",
    type: "line",
    source: "world",
    "source-layer": "aeroway",
    filter: ["==", ["get", "class"], "runway"],
    paint: { "line-color": COLORS.runway, "line-width": widen(10, 1.5, 14, 16) },
  },
  {
    id: "regions",
    type: "line",
    source: "world",
    "source-layer": "boundary",
    minzoom: 4,
    filter: ["all", ["==", ["get", "admin_level"], 4], ["!=", ["get", "maritime"], 1]],
    paint: { "line-color": COLORS.region, "line-width": 0.7 },
  },
  {
    id: "borders",
    type: "line",
    source: "world",
    "source-layer": "boundary",
    filter: ["all", ["==", ["get", "admin_level"], 2], ["!=", ["get", "maritime"], 1]],
    paint: { "line-color": COLORS.border, "line-width": widen(1, 0.5, 9, 1.6) },
  },
  {
    id: "sea-names",
    type: "symbol",
    source: "world",
    "source-layer": "water_name",
    minzoom: 2,
    filter: ["match", ["get", "class"], ["ocean", "sea"], true, false],
    layout: {
      "text-field": NAME,
      "text-font": ["Noto Sans Italic"],
      "text-size": 12,
      "text-letter-spacing": 0.12,
      "text-max-width": 6,
    },
    paint: { "text-color": COLORS.water_text },
  },
  {
    id: "town-names",
    type: "symbol",
    source: "world",
    "source-layer": "place",
    minzoom: 3,
    filter: [
      "any",
      ["all", ["==", ["get", "class"], "city"], ["<=", ["get", "rank"], ["step", ["zoom"], 2, 4, 4, 5, 7, 6, 10, 8, 20]]],
      ["all", ["==", ["get", "class"], "town"], [">=", ["zoom"], 8]],
    ],
    layout: {
      "text-field": NAME,
      "text-font": REGULAR,
      "text-size": ["interpolate", ["linear"], ["zoom"], 3, 10.5, 9, 14],
      "text-max-width": 7,
      "symbol-sort-key": ["get", "rank"],
    },
    paint: { "text-color": COLORS.town_text, "text-halo-color": COLORS.halo, "text-halo-width": 1.2 },
  },
  {
    id: "country-names",
    type: "symbol",
    source: "world",
    "source-layer": "place",
    maxzoom: 6,
    filter: ["all", ["==", ["get", "class"], "country"], ["<=", ["get", "rank"], ["step", ["zoom"], 1, 2, 2, 3, 3, 5, 6]]],
    layout: {
      "text-field": NAME,
      "text-font": BOLD,
      "text-size": ["interpolate", ["linear"], ["zoom"], 1, 9.5, 5, 13],
      "text-letter-spacing": 0.08,
      "text-max-width": 7,
      "symbol-sort-key": ["get", "rank"],
    },
    paint: { "text-color": COLORS.country_text, "text-halo-color": COLORS.halo, "text-halo-width": 1 },
  },
  {
    id: "airport-names",
    type: "symbol",
    source: "world",
    "source-layer": "aerodrome_label",
    minzoom: 8,
    filter: ["to-boolean", ["get", "iata"]],
    layout: {
      "text-field": ["get", "iata"],
      "text-font": BOLD,
      "text-size": 12,
      "text-letter-spacing": 0.06,
    },
    paint: { "text-color": "#cdd4d8", "text-halo-color": COLORS.halo, "text-halo-width": 1.4 },
  },
];

const visibility = (shown: boolean) => (shown ? "visible" : "none");

export const SATELLITE_LAYER = "satellite";
export const GROUND_LAYERS = GROUND.map((layer) => layer.id);
/** Rain goes under this layer, so borders and names stay readable. */
export const FIRST_LINE_LAYER = LINES_AND_NAMES[0].id;

export function mapStyle(mapType: MapType): StyleSpecification {
  const satellite = mapType === "satellite";
  return {
    version: 8,
    projection: { type: "globe" },
    glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
    sources: {
      world: { type: "vector", url: "https://tiles.openfreemap.org/planet" },
      heights: {
        type: "raster-dem",
        tiles: ["https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"],
        encoding: "terrarium",
        // Twice the real size: a quarter of the downloads, for softer hills.
        tileSize: 512,
        maxzoom: 8,
        attribution: '<a href="https://registry.opendata.aws/terrain-tiles/">Terrain Tiles</a>',
      },
      satellite: {
        type: "raster",
        tiles: ["https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"],
        tileSize: 256,
        maxzoom: 17,
        attribution: '<a href="https://www.esri.com">Esri</a>',
      },
    },
    sky: {
      "sky-color": "#0a0d10",
      "horizon-color": "#26323a",
      "fog-color": "#151b20",
      "sky-horizon-blend": 0.6,
      "horizon-fog-blend": 0.6,
      "fog-ground-blend": 0.75,
      "atmosphere-blend": ["interpolate", ["linear"], ["zoom"], 0, 0.3, 4, 0.16, 7, 0],
    },
    layers: [
      { id: "land", type: "background", paint: { "background-color": COLORS.land } },
      {
        id: SATELLITE_LAYER,
        type: "raster",
        source: "satellite",
        layout: { visibility: visibility(satellite) },
        // Dimmed, so the planes stay the brightest thing on the map.
        paint: { "raster-brightness-max": 0.72, "raster-saturation": -0.25 },
      },
      ...GROUND.map((layer) => ({ ...layer, layout: { visibility: visibility(!satellite) } }) as LayerSpecification),
      ...LINES_AND_NAMES,
    ],
  };
}
