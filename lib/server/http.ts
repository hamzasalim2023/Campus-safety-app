/** Small helpers for API route handlers: JSON responses and server-side role checks. */
import type { User } from "../types";
import { getStore } from "./store";

export const SESSION_HEADER = "x-session-token";

export function json(data: unknown, status = 200): Response {
  return Response.json(data, { status, headers: { "cache-control": "no-store" } });
}

type Guard = { user: User; error?: undefined } | { user?: undefined; error: Response };

/** Any signed-in user. Also advances time-based logic (check-in timers). */
export function requireUser(req: Request): Guard {
  const store = getStore();
  store.tick();
  const user = store.userForToken(req.headers.get(SESSION_HEADER));
  if (!user) return { error: json({ error: "Not signed in" }, 401) };
  return { user };
}

/**
 * Server-side role check for every /api/officer/* route (Req 3.1.4, CCI-07, TC 2.19).
 * Non-officers get 403 no matter what the client UI shows.
 */
export function requireOfficer(req: Request): Guard {
  const g = requireUser(req);
  if (g.error) return g;
  if (g.user.role !== "OFFICER") {
    getStore().addLog("SECURITY", `403 Forbidden: ${g.user.name} (${g.user.role}) tried ${new URL(req.url).pathname}`);
    return { error: json({ error: "Forbidden: officer access only" }, 403) };
  }
  return g;
}

export async function readJson<T>(req: Request): Promise<Partial<T>> {
  try {
    return (await req.json()) as Partial<T>;
  } catch {
    return {};
  }
}

export function isNum(x: unknown): x is number {
  return typeof x === "number" && Number.isFinite(x);
}
