import { json, requireUser } from "@/lib/server/http";
import { getStore } from "@/lib/server/store";

export async function GET(req: Request) {
  const g = requireUser(req);
  if (g.error) return g.error;
  return json({ notices: getStore().notices });
}
