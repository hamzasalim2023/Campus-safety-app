/**
 * Crime data for the heat map and route scoring (Req 3.1.1, CCI-01, TC 2.14).
 * Tries the City of Chicago open data API (last 90 days, ~3 km around IIT). If that fails, or
 * the Demo Panel has "Crime data down" on, uses the last good copy, then the bundled sample.
 */
import sample from "@/data/incidents-sample.json";
import {
  CRIME_API_URL,
  CRIME_CACHE_TTL_MS,
  CRIME_LIMIT,
  CRIME_LOOKBACK_DAYS,
  CRIME_RADIUS_M,
  IIT_CENTER,
} from "../config";
import type { Incident } from "../types";

export interface IncidentData {
  incidents: Incident[];
  source: "chicago" | "cache" | "sample";
  /** Real ms when this data was fetched (or when the sample was built). */
  updatedAt: number;
  /** True when we could not get fresh data: UI shows "May be outdated". */
  outdated: boolean;
  note?: string;
}

const SAMPLE = sample as Incident[];
const SAMPLE_BUILT_AT = new Date("2026-11-30T12:00:00Z").getTime();
/** The City API often takes 5-10 s for this query. */
const FETCH_TIMEOUT_MS = 15000;

const g = globalThis as unknown as {
  __crimeCache?: { incidents: Incident[]; at: number };
  /** One shared request at a time, so parallel page loads do not each hit the City API. */
  __crimeInFlight?: Promise<Incident[]>;
};

interface ChicagoRow {
  id?: string;
  primary_type?: string;
  date?: string;
  latitude?: string;
  longitude?: string;
}

export function chicagoQueryUrl(now = Date.now()): string {
  const since = new Date(now - CRIME_LOOKBACK_DAYS * 86400_000).toISOString().slice(0, 19);
  const where = `date > '${since}' AND within_circle(location, ${IIT_CENTER.lat}, ${IIT_CENTER.lng}, ${CRIME_RADIUS_M})`;
  const params = new URLSearchParams({
    $select: "id,primary_type,date,latitude,longitude",
    $where: where,
    $limit: String(CRIME_LIMIT),
    $order: "date DESC",
  });
  return `${CRIME_API_URL}?${params}`;
}

export function parseChicagoRows(rows: ChicagoRow[]): Incident[] {
  const out: Incident[] = [];
  for (const r of rows) {
    const lat = Number(r.latitude);
    const lng = Number(r.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat === 0) continue;
    out.push({
      id: `chi-${r.id ?? out.length}`,
      type: r.primary_type ?? "UNKNOWN",
      datetime: r.date ?? "",
      lat,
      lng,
      source: "chicago",
    });
  }
  return out;
}

async function fetchChicago(): Promise<Incident[]> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(chicagoQueryUrl(), { signal: ctrl.signal, cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const rows = (await res.json()) as ChicagoRow[];
    const incidents = parseChicagoRows(rows);
    if (incidents.length === 0) throw new Error("no rows");
    return incidents;
  } finally {
    clearTimeout(timer);
  }
}

function fallback(reason: string): IncidentData {
  const c = g.__crimeCache;
  if (c) return { incidents: c.incidents, source: "cache", updatedAt: c.at, outdated: true, note: reason };
  return { incidents: SAMPLE, source: "sample", updatedAt: SAMPLE_BUILT_AT, outdated: true, note: reason };
}

export async function getIncidents(opts: { crimeDataDown: boolean; log?: (msg: string) => void }): Promise<IncidentData> {
  if (opts.crimeDataDown) return fallback("Crime data service down (simulated)");
  const c = g.__crimeCache;
  if (c && Date.now() - c.at < CRIME_CACHE_TTL_MS) {
    return { incidents: c.incidents, source: "chicago", updatedAt: c.at, outdated: false };
  }
  try {
    g.__crimeInFlight ??= fetchChicago().finally(() => {
      g.__crimeInFlight = undefined;
    });
    const incidents = await g.__crimeInFlight;
    g.__crimeCache = { incidents, at: Date.now() };
    opts.log?.(`Crime data: ${incidents.length} incidents from City of Chicago open data`);
    return { incidents, source: "chicago", updatedAt: Date.now(), outdated: false };
  } catch (e) {
    const reason = `City of Chicago API unavailable (${e instanceof Error ? e.message : "error"})`;
    opts.log?.(`${reason}. Using fallback data.`);
    return fallback(reason);
  }
}

/** Bundled simulated incidents (tests, last resort). */
export function sampleIncidents(): Incident[] {
  return SAMPLE;
}
