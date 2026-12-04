import { json, requireUser } from "@/lib/server/http";
import { getStore } from "@/lib/server/store";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = requireUser(req);
  if (g.error) return g.error;
  const { id } = await params;
  const alert = getStore().alerts.find((a) => a.id === id && a.userId === g.user.id);
  if (!alert) return json({ error: "Not found" }, 404);
  return json({ alert });
}
