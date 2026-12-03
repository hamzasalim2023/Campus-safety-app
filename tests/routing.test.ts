import { describe, expect, it } from "vitest";
import { areaBaseline, rankRoutes, riskLabel, type CandidateRoute } from "@/lib/routing/score";
import { dedupeRoutes, straightLine, viaPoints } from "@/lib/server/routing";
import { lineLengthM } from "@/lib/geo";
import type { LatLng } from "@/lib/types";

// Two routes from A to B. "Direct" is short but passes a cluster of incidents.
// "Detour" goes a block east, is longer, and passes none.
const A: [number, number] = [-87.627, 41.83];
const B: [number, number] = [-87.627, 41.84];
const direct: [number, number][] = [A, B];
const detour: [number, number][] = [A, [-87.624, 41.83], [-87.624, 41.84], B];

const route = (coords: [number, number][], durationS: number): CandidateRoute => ({
  coords,
  distanceM: lineLengthM(coords),
  durationS,
});

// 40 incidents right on the direct line around 41.835.
const cluster: LatLng[] = Array.from({ length: 40 }, (_, i) => ({ lat: 41.834 + (i % 10) * 0.0002, lng: -87.627 }));

describe("Lower-risk routing (Req 3.1.1)", () => {
  it("TC 2.1: recommends the lower-risk route even when it is longer and slower", () => {
    const ranked = rankRoutes([route(direct, 820), route(detour, 1060)], cluster);
    expect(ranked[0].coords).toBe(detour);
    expect(ranked[0].recommended).toBe(true);
    expect(ranked[0].score).toBeLessThan(ranked[1].score);
    expect(ranked[0].note).toBe("+4 min, passes fewer reported incidents");
    expect(ranked[1].note).toBe("Fastest route");
  });

  it("TC 2.1: with no incidents, the faster route wins the tie", () => {
    const ranked = rankRoutes([route(detour, 1060), route(direct, 820)], []);
    expect(ranked[0].coords).toBe(direct);
  });

  it("TC 2.1: returns at most 3 routes and exactly one is recommended", () => {
    const ranked = rankRoutes([route(direct, 800), route(detour, 900), route(direct, 950), route(detour, 990)], cluster);
    expect(ranked).toHaveLength(3);
    expect(ranked.filter((r) => r.recommended)).toHaveLength(1);
  });

  it("TC 2.1: risk labels are Lower / Medium / Higher relative to the area average, never 'safe'", () => {
    const base = areaBaseline(2000);
    expect(riskLabel(base * 0.5, base)).toBe("Lower");
    expect(riskLabel(base * 1.5, base)).toBe("Medium");
    expect(riskLabel(base * 3, base)).toBe("Higher");
    const labels = rankRoutes([route(direct, 800)], cluster).map((r) => r.risk);
    for (const l of labels) expect(["Lower", "Medium", "Higher"]).toContain(l);
  });

  it("TC 2.2: routing fallback is a straight line from start to destination", () => {
    const line = straightLine({ lat: 41.83, lng: -87.627 }, { lat: 41.84, lng: -87.627 });
    expect(line.coords).toHaveLength(2);
    expect(line.distanceM).toBeGreaterThan(1100);
    expect(line.distanceM).toBeLessThan(1120);
  });

  it("TC 2.1: via points sit on both sides of the direct line; duplicate routes are dropped", () => {
    const [left, right] = viaPoints({ lat: 41.83, lng: -87.627 }, { lat: 41.84, lng: -87.627 });
    expect(left.lng).toBeLessThan(-87.627);
    expect(right.lng).toBeGreaterThan(-87.627);
    const kept = dedupeRoutes([route(direct, 800), route(direct, 800), route(detour, 1000)]);
    expect(kept).toHaveLength(2);
  });
});
