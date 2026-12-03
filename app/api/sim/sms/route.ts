import { isNum, json, readJson, requireUser } from "@/lib/server/http";
import { getStore } from "@/lib/server/store";

/**
 * Simulated SMS gateway (panic fallback). SMS is a separate channel from the app's data
 * connection, so this endpoint is reachable while the "Network offline" toggle is on.
 * Nothing is actually sent: the message is written to the event log.
 */
export async function POST(req: Request) {
  const g = requireUser(req);
  if (g.error) return g.error;
  const b = await readJson<{ alertId: string; text: string; lat: number; lng: number; accuracy: number; locationAt: number }>(req);
  const store = getStore();
  store.addLog("SMS", `SMS to Campus Security dispatch (simulated): "${b.text ?? ""}"`);

  let alert = b.alertId ? store.alerts.find((a) => a.id === b.alertId && a.userId === g.user.id) : undefined;
  if (alert) {
    if (alert.status === "NEW") alert.deliveryStatus = "SMS_FALLBACK";
  } else if (isNum(b.lat) && isNum(b.lng)) {
    // The app never reached the server: the SMS is how dispatch learns about it.
    alert = store.createAlert({
      userId: g.user.id,
      role: g.user.role,
      type: "PANIC",
      lat: b.lat,
      lng: b.lng,
      accuracy: isNum(b.accuracy) ? b.accuracy : 50,
      locationAt: isNum(b.locationAt) ? b.locationAt : store.now(),
      deliveryStatus: "SMS_FALLBACK",
      channel: "SMS",
    });
    store.addLog("PUSH", `Officer dashboard: NEW PANIC alert ${alert.id} (via SMS)`);
  }
  return json({ alertId: alert?.id ?? null });
}
