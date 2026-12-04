import { isNum, json, readJson, requireUser } from "@/lib/server/http";
import { getIncidents } from "@/lib/server/incidents";
import { fetchOsrmRoutes, straightLine } from "@/lib/server/routing";
import { getStore } from "@/lib/server/store";
import { rankRoutes } from "@/lib/routing/score";
import type { LatLng } from "@/lib/types";

/**
 * Lower-risk route (Req 3.1.1, CCI-02, TC 2.1, 2.2).
 * Body: { from: {lat,lng}, to: {lat,lng} }.
 * If OSRM fails: a straight line, flagged as NOT risk-checked. We never claim a route is verified.
 */
export async function POST(req: Request) {
  const g = requireUser(req);
  if (g.error) return g.error;
  const store = getStore();
  const b = await readJson<{ from: LatLng; to: LatLng; toLabel: string }>(req);
  if (!b.from || !b.to || !isNum(b.from.lat) || !isNum(b.from.lng) || !isNum(b.to.lat) || !isNum(b.to.lng)) {
    return json({ error: "from and to are required" }, 400);
  }
  const label = b.toLabel ?? "destination";

  try {
    if (store.sim.routingDown) throw new Error("Routing service down (simulated)");
    const [candidates, data] = await Promise.all([
      fetchOsrmRoutes(b.from, b.to),
      getIncidents({ crimeDataDown: store.sim.crimeDataDown }),
    ]);
    const routes = rankRoutes(candidates, data.incidents);
    store.addLog(
      "API",
      `Route to ${label}: ${routes.length} option(s) from OSRM. Recommended ${routes[0].id} (risk ${routes[0].risk}, score ${routes[0].score.toFixed(2)})`,
    );
    return json({ fallback: false, routes, incidentSource: data.source, incidentsOutdated: data.outdated });
  } catch (e) {
    const reason = e instanceof Error ? e.message : "error";
    store.addLog("API", `Routing unavailable (${reason}). Showing direct line to ${label}, not risk-checked.`);
    return json({ fallback: true, reason, line: straightLine(b.from, b.to) });
  }
}
