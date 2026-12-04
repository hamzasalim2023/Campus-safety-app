import type { LatLng } from "./types";

const R = 6371000;
const toRad = (d: number) => (d * Math.PI) / 180;

/** Great-circle distance in meters. */
export function distanceM(a: LatLng, b: LatLng): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const s =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

/** Ray-casting point-in-polygon. Ring is [lng, lat] pairs. */
export function pointInPolygon(p: LatLng, ring: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const intersect = yi > p.lat !== yj > p.lat && p.lng < ((xj - xi) * (p.lat - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/** Local equirectangular projection to meters around a reference latitude. */
function project(p: LatLng, refLat: number): { x: number; y: number } {
  return { x: toRad(p.lng) * R * Math.cos(toRad(refLat)), y: toRad(p.lat) * R };
}

/** Distance in meters from a point to a segment. */
function distToSegmentM(p: LatLng, a: LatLng, b: LatLng): number {
  const P = project(p, p.lat);
  const A = project(a, p.lat);
  const B = project(b, p.lat);
  const dx = B.x - A.x;
  const dy = B.y - A.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((P.x - A.x) * dx + (P.y - A.y) * dy) / len2));
  const cx = A.x + t * dx;
  const cy = A.y + t * dy;
  return Math.hypot(P.x - cx, P.y - cy);
}

/**
 * Signed distance to the polygon boundary in meters.
 * Positive = inside the polygon, negative = outside.
 */
export function signedDistanceToPolygonM(p: LatLng, ring: [number, number][]): number {
  let min = Infinity;
  for (let i = 0; i < ring.length - 1; i++) {
    const a = { lng: ring[i][0], lat: ring[i][1] };
    const b = { lng: ring[i + 1][0], lat: ring[i + 1][1] };
    min = Math.min(min, distToSegmentM(p, a, b));
  }
  return pointInPolygon(p, ring) ? min : -min;
}

/** Total length of a [lng, lat] polyline in meters. */
export function lineLengthM(coords: [number, number][]): number {
  let total = 0;
  for (let i = 1; i < coords.length; i++) {
    total += distanceM({ lng: coords[i - 1][0], lat: coords[i - 1][1] }, { lng: coords[i][0], lat: coords[i][1] });
  }
  return total;
}

/** Point at a given distance (meters) along a [lng, lat] polyline. */
export function pointAlong(coords: [number, number][], targetM: number): LatLng {
  if (coords.length === 0) throw new Error("empty line");
  let travelled = 0;
  for (let i = 1; i < coords.length; i++) {
    const a = { lng: coords[i - 1][0], lat: coords[i - 1][1] };
    const b = { lng: coords[i][0], lat: coords[i][1] };
    const seg = distanceM(a, b);
    if (travelled + seg >= targetM) {
      const t = seg === 0 ? 0 : (targetM - travelled) / seg;
      return { lat: a.lat + (b.lat - a.lat) * t, lng: a.lng + (b.lng - a.lng) * t };
    }
    travelled += seg;
  }
  const last = coords[coords.length - 1];
  return { lng: last[0], lat: last[1] };
}

/** Evenly spaced sample points along a polyline (always includes both ends). */
export function samplesAlong(coords: [number, number][], spacingM: number): LatLng[] {
  const len = lineLengthM(coords);
  const n = Math.max(1, Math.ceil(len / spacingM));
  const out: LatLng[] = [];
  for (let i = 0; i <= n; i++) out.push(pointAlong(coords, (len * i) / n));
  return out;
}
