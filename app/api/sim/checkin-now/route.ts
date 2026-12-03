import { json, requireUser } from "@/lib/server/http";
import { getStore } from "@/lib/server/store";
import { checkinStatus } from "@/lib/server/views";

/** Demo shortcut: send a check-in prompt now (only if the user is eligible). */
export async function POST(req: Request) {
  const g = requireUser(req);
  if (g.error) return g.error;
  const store = getStore();
  const t = store.tracking.get(g.user.id);
  if (!t) return json({ error: "No location reported yet" }, 409);
  const before = checkinStatus(store, g.user.id);
  if (!before.eligible) {
    store.addLog("SYSTEM", `Check-in not sent: ${before.reasons.join(", ")}`);
    return json({ error: `Not eligible: ${before.reasons.join(", ")}` }, 409);
  }
  if (before.active) return json({ error: "A check-in is already open" }, 409);
  t.forcePrompt = true;
  store.tick();
  return json({ checkin: checkinStatus(store, g.user.id) });
}
