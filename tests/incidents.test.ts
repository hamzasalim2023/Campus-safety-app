import { describe, expect, it } from "vitest";
import { chicagoQueryUrl, getIncidents, parseChicagoRows, sampleIncidents } from "@/lib/server/incidents";
import { distanceM } from "@/lib/geo";
import { IIT_CENTER } from "@/lib/config";

describe("Crime data for the heat map (Req 3.1.1)", () => {
  it("TC 2.14: 'Crime data down' uses fallback data and flags it as possibly outdated", async () => {
    const d = await getIncidents({ crimeDataDown: true });
    expect(d.outdated).toBe(true);
    expect(["cache", "sample"]).toContain(d.source);
    expect(d.incidents.length).toBeGreaterThan(0);
  });

  it("TC 2.14: bundled sample has about 300 simulated points around IIT", () => {
    const s = sampleIncidents();
    expect(s.length).toBeGreaterThanOrEqual(250);
    expect(s.every((i) => i.source === "simulated")).toBe(true);
    expect(s.every((i) => distanceM(i, IIT_CENTER) < 5000)).toBe(true);
  });

  it("TC 2.14: City of Chicago query asks for the last 90 days within 3 km of IIT", () => {
    const url = new URL(chicagoQueryUrl(new Date("2026-12-01T00:00:00Z").getTime()));
    const where = url.searchParams.get("$where")!;
    expect(where).toContain("within_circle(location, 41.8349, -87.627, 3000)");
    expect(where).toContain("date > '2026-09-02");
    expect(url.searchParams.get("$limit")).toBe("2000");
  });

  it("TC 2.14: rows without coordinates are skipped", () => {
    const rows = parseChicagoRows([
      { id: "1", primary_type: "THEFT", date: "2026-11-01", latitude: "41.83", longitude: "-87.62" },
      { id: "2", primary_type: "THEFT", date: "2026-11-01" },
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0].source).toBe("chicago");
  });
});
