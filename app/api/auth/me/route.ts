import { json, requireUser } from "@/lib/server/http";

export async function GET(req: Request) {
  const g = requireUser(req);
  if (g.error) return g.error;
  return json({ user: g.user });
}
