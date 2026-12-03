import { isNum, json, readJson, requireUser } from "@/lib/server/http";
import { getStore } from "@/lib/server/store";
import { checkinStatus } from "@/lib/server/views";

/**
 * Student heartbeat + live data in one call (polled every second).
 * Body: current simulated device location.
 */
export async function POST(req: Request) {
  const g = requireUser(req);
  if (g.error) return g.error;
  const store = getStore();
  const b = await readJson<{ lat: number; lng: number; accuracy: number; moving: boolean; gpsLost: boolean; fixAt: number }>(req);
  if (g.user.role !== "OFFICER" && isNum(b.lat) && isNum(b.lng)) {
    store.reportLocation(g.user.id, {
      lat: b.lat,
      lng: b.lng,
      accuracy: isNum(b.accuracy) ? b.accuracy : 20,
      moving: Boolean(b.moving),
      gpsLost: Boolean(b.gpsLost),
      fixAt: isNum(b.fixAt) ? b.fixAt : undefined,
    });
    store.tick();
  }
  return json({
    checkin: checkinStatus(store, g.user.id),
    notices: store.notices,
  });
}
