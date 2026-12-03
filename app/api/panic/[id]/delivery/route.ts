import { json, readJson, requireUser } from "@/lib/server/http";
import { getStore } from "@/lib/server/store";
import type { DeliveryStatus } from "@/lib/types";

const ALLOWED: DeliveryStatus[] = ["SMS_FALLBACK", "NOT_CONFIRMED"];

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = requireUser(req);
  if (g.error) return g.error;
  const { id } = await params;
  const { deliveryStatus } = await readJson<{ deliveryStatus: DeliveryStatus }>(req);
  const alert = getStore().alerts.find((a) => a.id === id && a.userId === g.user.id);
  if (!alert) return json({ error: "Not found" }, 404);
  if (deliveryStatus && ALLOWED.includes(deliveryStatus) && alert.status === "NEW") alert.deliveryStatus = deliveryStatus;
  return json({ alert });
}
