import { json, readJson, requireOfficer } from "@/lib/server/http";
import { getStore } from "@/lib/server/store";
import type { Severity } from "@/lib/types";

const SEVERITIES: Severity[] = ["CRITICAL", "WARNING", "ADVISORY"];

/** Send Campus Alert: broadcast to all student apps. */
export async function POST(req: Request) {
  const g = requireOfficer(req);
  if (g.error) return g.error;
  const b = await readJson<{ title: string; body: string; severity: Severity }>(req);
  if (!b.title?.trim() || !b.body?.trim()) return json({ error: "Title and message are required" }, 400);
  if (!b.severity || !SEVERITIES.includes(b.severity)) return json({ error: "Invalid severity" }, 400);
  const notice = getStore().addNotice({ title: b.title.trim(), body: b.body.trim(), severity: b.severity, createdBy: g.user.name });
  return json({ notice }, 201);
}
