"use client";
/** MapLibre with its worker served from /public (see scripts/copy-maplibre-worker.mjs). */
import * as maplibregl from "maplibre-gl";

maplibregl.setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");

export { maplibregl };
