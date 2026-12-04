import { json, requireOfficer } from "@/lib/server/http";
import { getStore } from "@/lib/server/store";
import { officerAlertView } from "@/lib/server/views";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = requireOfficer(req);
  if (g.error) return g.error;
  const store = getStore();
  if (store.sim.officerOffline) return json({ error: "Officer console offline (simulated)" }, 503);
  const { id } = await params;
  const a = store.acknowledge(id, g.user.name);
  if (!a) return json({ error: "Not found" }, 404);
  return json({ alert: officerAlertView(store, a) });
}
