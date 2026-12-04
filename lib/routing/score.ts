/**
 * Route risk scoring (Req 3.1.1, CCI-02, TC 2.1). Pure functions, no network.
 *
 * Each route is sampled every ROUTE_SAMPLE_M meters. At each sample we count reported incidents
 * within ROUTE_INCIDENT_RADIUS_M. The route's risk score is the average count per sample, so a
 * longer route is not punished just for being longer. The lowest score is recommended, even if
 * that route is slower. We never call a route "safe": labels are Lower / Medium / Higher.
 */
import {
  CRIME_RADIUS_M,
  MAX_ROUTES,
  RISK_THRESHOLDS,
  ROUTE_INCIDENT_RADIUS_M,
  ROUTE_SAMPLE_M,
  WALK_SPEED_MPS,
} from "../config";
import { distanceM, lineLengthM, samplesAlong } from "../geo";
import type { LatLng } from "../types";

export type RiskLabel = "Lower" | "Medium" | "Higher";

export interface CandidateRoute {
  /** [lng, lat] polyline. */
  coords: [number, number][];
  distanceM: number;
  /** Walking duration in seconds. */
  durationS: number;
}

export interface ScoredRoute extends CandidateRoute {
  id: string;
  /** Average incidents near each sample point. */
  score: number;
  /** Total incidents passed (sum over samples, may count one incident more than once). */
  exposure: number;
  risk: RiskLabel;
  recommended: boolean;
  /** Human summary vs. the fastest route, e.g. "+4 min, passes fewer reported incidents". */
  note: string;
}

/**
 * Simple spatial index: incidents bucketed into a grid so density lookups stay fast with
 * 2000 points and hundreds of samples.
 */
export class IncidentIndex {
  private cells = new Map<string, LatLng[]>();
  private readonly cellDeg: number;

  constructor(
    points: LatLng[],
    private readonly radiusM: number = ROUTE_INCIDENT_RADIUS_M,
  ) {
    // ~111 km per degree latitude; cells at least as big as the radius.
    this.cellDeg = Math.max(radiusM / 111_000, 0.0005);
    for (const p of points) {
      const k = this.key(p.lat, p.lng);
      const arr = this.cells.get(k);
      if (arr) arr.push(p);
      else this.cells.set(k, [p]);
    }
  }

  private key(lat: number, lng: number): string {
    return `${Math.floor(lat / this.cellDeg)}:${Math.floor(lng / this.cellDeg)}`;
  }

  /** Number of incidents within the radius of p. */
  countNear(p: LatLng): number {
    const ci = Math.floor(p.lat / this.cellDeg);
    const cj = Math.floor(p.lng / this.cellDeg);
    let n = 0;
    // Longitude cells are narrower than latitude cells at 42 N, so look 2 cells east/west.
    for (let di = -1; di <= 1; di++) {
      for (let dj = -2; dj <= 2; dj++) {
        const arr = this.cells.get(`${ci + di}:${cj + dj}`);
        if (!arr) continue;
        for (const q of arr) if (distanceM(p, q) <= this.radiusM) n++;
      }
    }
    return n;
  }
}

/**
 * Expected incidents near a random point in the data area: the "area average" a route is
 * compared with. n incidents spread over a circle of radius areaM, counted within radiusM.
 */
export function areaBaseline(n: number, radiusM = ROUTE_INCIDENT_RADIUS_M, areaM = CRIME_RADIUS_M): number {
  return (n * radiusM * radiusM) / (areaM * areaM);
}

/** Label a score relative to the area average (see RISK_THRESHOLDS). */
export function riskLabel(score: number, baseline: number): RiskLabel {
  const ratio = baseline > 0 ? score / baseline : 0;
  if (ratio >= RISK_THRESHOLDS.higher) return "Higher";
  if (ratio >= RISK_THRESHOLDS.medium) return "Medium";
  return "Lower";
}

export function scoreRoute(coords: [number, number][], index: IncidentIndex, spacingM = ROUTE_SAMPLE_M) {
  const samples = samplesAlong(coords, spacingM);
  let exposure = 0;
  for (const s of samples) exposure += index.countNear(s);
  return { score: exposure / samples.length, exposure };
}

/**
 * Score and rank candidate routes. Recommended = lowest risk score; ties go to the faster route.
 * Returns at most MAX_ROUTES, recommended first.
 */
export function rankRoutes(candidates: CandidateRoute[], incidents: LatLng[], maxRoutes = MAX_ROUTES): ScoredRoute[] {
  if (candidates.length === 0) return [];
  const index = new IncidentIndex(incidents);
  const baseline = areaBaseline(incidents.length);
  const scored = candidates.slice(0, maxRoutes).map((c, i) => {
    const { score, exposure } = scoreRoute(c.coords, index);
    return { ...c, id: `route-${i + 1}`, score, exposure, risk: riskLabel(score, baseline) };
  });
  const sorted = [...scored].sort((a, b) => a.score - b.score || a.durationS - b.durationS);
  const fastest = [...scored].sort((a, b) => a.durationS - b.durationS)[0];
  return sorted.map((r, i) => ({ ...r, recommended: i === 0, note: compareNote(r, fastest) }));
}

function compareNote(r: { durationS: number; score: number; id: string }, fastest: { durationS: number; score: number; id: string }) {
  if (r.id === fastest.id) return "Fastest route";
  const extraMin = Math.max(0, Math.round((r.durationS - fastest.durationS) / 60));
  const fewer = r.score < fastest.score;
  const more = r.score > fastest.score;
  const time = extraMin > 0 ? `+${extraMin} min` : "About the same time";
  return fewer ? `${time}, passes fewer reported incidents` : more ? `${time}, passes more reported incidents` : time;
}

/** Walking duration for a polyline at WALK_SPEED_MPS. */
export function walkDurationS(coords: [number, number][]): number {
  return lineLengthM(coords) / WALK_SPEED_MPS;
}
