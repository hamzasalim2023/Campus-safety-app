import { json, readJson } from "@/lib/server/http";
import { getStore } from "@/lib/server/store";

export async function POST(req: Request) {
  const { userId } = await readJson<{ userId: string }>(req);
  const store = getStore();
  const token = userId ? store.signIn(userId) : null;
  if (!token) return json({ error: "Unknown account" }, 400);
  return json({ token, user: store.user(userId!) });
}
