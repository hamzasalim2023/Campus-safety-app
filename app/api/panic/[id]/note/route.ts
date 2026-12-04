import { json, requireUser } from "@/lib/server/http";
import { getStore } from "@/lib/server/store";

/** "Send cancellation note": tells the officer this may be a false alarm. Does not cancel the alert. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = requireUser(req);
  if (g.error) return g.error;
  const { id } = await params;
  const store = getStore();
  const alert = store.alerts.find((a) => a.id === id && a.userId === g.user.id);
  if (!alert) return json({ error: "Not found" }, 404);
  alert.cancellationNote = "User says this may be a false alarm.";
  store.addLog("API", `Cancellation note on ${alert.id}: user says it may be a false alarm`);
  return json({ alert });
}
