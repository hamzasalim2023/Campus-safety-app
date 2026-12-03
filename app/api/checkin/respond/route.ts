import { json, readJson, requireUser } from "@/lib/server/http";
import { getStore } from "@/lib/server/store";

/** "I'M SAFE": records the response and cancels escalation. */
export async function POST(req: Request) {
  const g = requireUser(req);
  if (g.error) return g.error;
  const { checkInId } = await readJson<{ checkInId: string }>(req);
  if (!checkInId) return json({ error: "checkInId required" }, 400);
  const r = getStore().respondCheckin(g.user.id, checkInId);
  if ("error" in r) return json(r, 409);
  return json({ checkIn: r });
}
