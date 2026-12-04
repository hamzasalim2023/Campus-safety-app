import { json, requireUser } from "@/lib/server/http";
import { getIncidents } from "@/lib/server/incidents";
import { getStore } from "@/lib/server/store";

/** Incidents for the heat map. Any signed-in user. */
export async function GET(req: Request) {
  const g = requireUser(req);
  if (g.error) return g.error;
  const store = getStore();
  const data = await getIncidents({ crimeDataDown: store.sim.crimeDataDown, log: (m) => store.addLog("API", m) });
  return json(data);
}
