import { json } from "@/lib/server/http";
import { getStore } from "@/lib/server/store";

export async function POST() {
  getStore().reset();
  return json({ ok: true });
}
