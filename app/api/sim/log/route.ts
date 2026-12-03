import { json, readJson } from "@/lib/server/http";
import { getStore } from "@/lib/server/store";
import type { EventLogEntry } from "@/lib/types";

export async function GET() {
  return json({ log: getStore().log.slice(0, 200) });
}

const KINDS: EventLogEntry["kind"][] = ["SMS", "PUSH", "API", "SYSTEM", "SECURITY"];

/** Client-side events (e.g. a request blocked because the simulated network is offline). */
export async function POST(req: Request) {
  const b = await readJson<{ kind: EventLogEntry["kind"]; message: string }>(req);
  if (!b.message || !b.kind || !KINDS.includes(b.kind)) return json({ error: "bad entry" }, 400);
  getStore().addLog(b.kind, String(b.message).slice(0, 500));
  return json({ ok: true });
}
