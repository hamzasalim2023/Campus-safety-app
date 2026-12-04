"use client";
/**
 * Client API wrapper.
 *  - Session token is kept per browser tab (sessionStorage), so a student tab and an officer
 *    tab can be signed in at the same time in one browser.
 *  - When the Demo Panel's "Network offline" toggle is on, app calls fail like a real dead
 *    connection. Presenter endpoints (/api/sim/*) and the simulated SMS channel still work.
 */

const TOKEN_KEY = "csa.session";

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return sessionStorage.getItem(TOKEN_KEY);
}
export function setToken(token: string | null): void {
  if (token) sessionStorage.setItem(TOKEN_KEY, token);
  else sessionStorage.removeItem(TOKEN_KEY);
}

let networkOffline = false;
export function setSimNetworkOffline(v: boolean): void {
  networkOffline = v;
}
export function isSimNetworkOffline(): boolean {
  return networkOffline;
}

export class OfflineError extends Error {
  constructor() {
    super("No network connection");
    this.name = "OfflineError";
  }
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

interface ApiOptions {
  method?: string;
  body?: unknown;
  /** Bypass the simulated offline switch (presenter tools, simulated SMS channel). */
  bypassOffline?: boolean;
  /** Write a line to the event log if the call is blocked by the offline switch. */
  logIfOffline?: string;
  timeoutMs?: number;
}

export async function api<T>(path: string, opts: ApiOptions = {}): Promise<T> {
  if (networkOffline && !opts.bypassOffline) {
    if (opts.logIfOffline) logEvent("API", `${opts.logIfOffline} blocked: network offline (simulated)`);
    throw new OfflineError();
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs ?? 15000);
  try {
    const token = getToken();
    const res = await fetch(path, {
      method: opts.method ?? (opts.body ? "POST" : "GET"),
      headers: {
        ...(opts.body ? { "content-type": "application/json" } : {}),
        ...(token ? { "x-session-token": token } : {}),
      },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      signal: ctrl.signal,
      cache: "no-store",
    });
    const data = (await res.json().catch(() => ({}))) as T & { error?: string };
    if (!res.ok) throw new ApiError(res.status, data.error ?? `HTTP ${res.status}`);
    return data;
  } finally {
    clearTimeout(timer);
  }
}

/** Add a line to the shared event log (fire and forget). */
export function logEvent(kind: "SMS" | "PUSH" | "API" | "SYSTEM" | "SECURITY", message: string): void {
  void fetch("/api/sim/log", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ kind, message }),
  }).catch(() => {});
}
