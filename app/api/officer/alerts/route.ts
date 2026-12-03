import { json, requireOfficer } from "@/lib/server/http";
import { getStore } from "@/lib/server/store";
import { officerAlertView } from "@/lib/server/views";

/** Officer alert queue. Server-side role check: non-officers get 403. */
export async function GET(req: Request) {
  const g = requireOfficer(req);
  if (g.error) return g.error;
  const store = getStore();
  return json({
    simNow: store.now(),
    alerts: store.alerts.map((a) => officerAlertView(store, a)),
  });
}
