/**
 * Walking routes from the public OSRM demo server (no API key).
 * Notes:
 *  - router.project-osrm.org only runs the car profile, whatever the URL says. We keep the
 *    geometry but recompute ETA at walking speed. See docs/known-limitations.md.
 *  - It often returns only one route for short trips. To still compare options, we also ask
 *    for routes through a via point on each side of the direct line, then drop near-duplicates.
 */
import { MAX_ROUTES, OSRM_URL, ROUTING_TIMEOUT_MS, VIA_OFFSET_M } from "../config";
import { distanceM, lineLengthM, pointAlong } from "../geo";
import { walkDurationS, type CandidateRoute } from "../routing/score";
import type { LatLng } from "../types";

interface OsrmResponse {
  code: string;
  message?: string;
  routes?: { distance: number; duration: number; geometry: { coordinates: [number, number][] } }[];
}

async function osrm(points: LatLng[], alternatives: boolean): Promise<[number, number][][]> {
  const url =
    `${OSRM_URL}/${points.map((p) => `${p.lng},${p.lat}`).join(";")}` +
    `?alternatives=${alternatives}&overview=full&geometries=geojson`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ROUTING_TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: ctrl.signal, cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const d = (await res.json()) as OsrmResponse;
    if (d.code !== "Ok" || !d.routes?.length) throw new Error(d.message ?? d.code);
    return d.routes.map((r) => r.geometry.coordinates);
  } finally {
    clearTimeout(timer);
  }
}

/** Via points VIA_OFFSET_M to the left and right of the midpoint of the direct line. */
export function viaPoints(from: LatLng, to: LatLng, offsetM = VIA_OFFSET_M): LatLng[] {
  const mid = { lat: (from.lat + to.lat) / 2, lng: (from.lng + to.lng) / 2 };
  const mLat = 111_000;
  const mLng = 111_000 * Math.cos((mid.lat * Math.PI) / 180);
  const dx = (to.lng - from.lng) * mLng;
  const dy = (to.lat - from.lat) * mLat;
  const len = Math.hypot(dx, dy) || 1;
  // Unit perpendicular in meters, back to degrees.
  const px = -dy / len;
  const py = dx / len;
  return [1, -1].map((s) => ({ lat: mid.lat + (s * py * offsetM) / mLat, lng: mid.lng + (s * px * offsetM) / mLng }));
}

function toCandidate(from: LatLng, to: LatLng, geometry: [number, number][]): CandidateRoute {
  const coords: [number, number][] = [[from.lng, from.lat], ...geometry, [to.lng, to.lat]];
  return { coords, distanceM: lineLengthM(coords), durationS: walkDurationS(coords) };
}

/** Two routes are "the same" if lengths are within 3% and their halfway points are within 40 m. */
function similar(a: CandidateRoute, b: CandidateRoute): boolean {
  if (Math.abs(a.distanceM - b.distanceM) > 0.03 * Math.max(a.distanceM, b.distanceM)) return false;
  return distanceM(pointAlong(a.coords, a.distanceM / 2), pointAlong(b.coords, b.distanceM / 2)) < 40;
}

/** Drop near-duplicates and silly detours (more than 1.6x the shortest). */
export function dedupeRoutes(routes: CandidateRoute[], max = MAX_ROUTES): CandidateRoute[] {
  const out: CandidateRoute[] = [];
  const shortest = Math.min(...routes.map((r) => r.distanceM));
  for (const r of routes) {
    if (r.distanceM > shortest * 1.6) continue;
    if (out.some((o) => similar(o, r))) continue;
    out.push(r);
    if (out.length >= max) break;
  }
  return out;
}

export async function fetchOsrmRoutes(from: LatLng, to: LatLng): Promise<CandidateRoute[]> {
  // The main request must succeed; via-point requests are best effort.
  const [main, ...vias] = await Promise.allSettled([
    osrm([from, to], true),
    ...viaPoints(from, to).map((v) => osrm([from, v, to], false)),
  ]);
  if (main.status === "rejected") throw main.reason;
  const all = [
    ...main.value,
    ...vias.flatMap((v) => (v.status === "fulfilled" ? v.value.slice(0, 1) : [])),
  ].map((g) => toCandidate(from, to, g));
  return dedupeRoutes(all);
}

/** Straight line used when routing is unavailable. Not risk-checked. */
export function straightLine(from: LatLng, to: LatLng): CandidateRoute {
  const coords: [number, number][] = [
    [from.lng, from.lat],
    [to.lng, to.lat],
  ];
  return { coords, distanceM: lineLengthM(coords), durationS: walkDurationS(coords) };
}
