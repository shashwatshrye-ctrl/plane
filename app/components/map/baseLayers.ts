import L from "leaflet";
import type { MapType } from "../../lib/types";
import { tintedTiles } from "./tintedTiles";

const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services";
const ESRI_CREDIT = 'Map &copy; <a href="https://www.esri.com">Esri</a>';

const GREY = `${ESRI}/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}`;

const BASE_LAYERS: Record<MapType, { base: (options: L.GridLayerOptions) => L.GridLayer; labels: string }> = {
  light: {
    base: (options) => tintedTiles(GREY, "day", options),
    labels: `${ESRI}/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}`,
  },
  dark: {
    base: (options) => tintedTiles(GREY, "night", options),
    labels: `${ESRI}/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}`,
  },
  satellite: {
    base: (options) => L.tileLayer(`${ESRI}/World_Imagery/MapServer/tile/{z}/{y}/{x}`, options),
    labels: `${ESRI}/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}`,
  },
};

/** Puts the land and the place names on the map; call the result to remove them. */
export function addBaseLayers(map: L.Map, mapType: MapType) {
  const { base, labels } = BASE_LAYERS[mapType];
  const options = { maxZoom: 16, maxNativeZoom: 16, attribution: ESRI_CREDIT };
  const layers = [base({ ...options, zIndex: 1 }), L.tileLayer(labels, { ...options, zIndex: 2 })];
  layers.forEach((layer) => layer.addTo(map));
  return () => layers.forEach((layer) => layer.remove());
}
