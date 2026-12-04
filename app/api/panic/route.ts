import { isNum, json, readJson, requireUser } from "@/lib/server/http";
import { getStore } from "@/lib/server/store";

/**
 * Create a PANIC alert. Payload is minimal: userId, role, lat/lng, accuracy, timestamp, type.
 * `firedAtReal` is the client's real clock at fire time, used to measure delivery latency.
 */
export async function POST(req: Request) {
  const g = requireUser(req);
  if (g.error) return g.error;
  const b = await readJson<{ lat: number; lng: number; accuracy: number; timestamp: number; type: string; firedAtReal: number }>(req);
  if (!isNum(b.lat) || !isNum(b.lng)) return json({ error: "Location required" }, 400);
  const store = getStore();
  const latencyMs = isNum(b.firedAtReal) ? Math.max(0, Date.now() - b.firedAtReal) : undefined;
  const alert = store.createAlert({
    userId: g.user.id,
    role: g.user.role,
    type: "PANIC",
    lat: b.lat,
    lng: b.lng,
    accuracy: isNum(b.accuracy) ? b.accuracy : 50,
    locationAt: isNum(b.timestamp) ? b.timestamp : store.now(),
    deliveryStatus: "DELIVERED",
    channel: "APP",
    latencyMs,
  });
  store.addLog("API", `POST /api/panic -> 201 ${alert.id} from ${g.user.name} (${latencyMs ?? "?"} ms)`);
  store.addLog("PUSH", `Officer dashboard: NEW PANIC alert ${alert.id}`);
  return json({ alert }, 201);
}
