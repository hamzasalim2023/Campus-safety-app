"use client";
/**
 * Map tab (Req 3.1.1, CCI-01 to 03, HCI-01, TC 2.1, 2.2, 2.14, 2.16).
 * Heat map of reported incidents, the user's simulated GPS dot, and lower-risk routing.
 * Loaded on its own and wrapped in an error boundary: panic and check-in never depend on it.
 */
import { maplibregl } from "@/lib/client/maplibre";
import { useEffect, useMemo, useRef, useState } from "react";
import sampleIncidents from "@/data/incidents-sample.json";
import { HOME_INCIDENT_RADIUS_M, IIT_CENTER, MAP_STYLE_URL, MAP_ZOOM } from "@/lib/config";
import { api, OfflineError } from "@/lib/client/api";
import { distanceM } from "@/lib/geo";
import { DESTINATIONS, IIT_SAFE_ZONE, type Place } from "@/lib/places";
import type { ScoredRoute } from "@/lib/routing/score";
import { formatTime } from "@/lib/sim";
import type { Incident, LatLng, User } from "@/lib/types";
import { useSim } from "../SimProvider";

interface IncidentResponse {
  incidents: Incident[];
  source: "chicago" | "cache" | "sample";
  updatedAt: number;
  outdated: boolean;
  note?: string;
}

type RouteResult =
  | { fallback: false; routes: ScoredRoute[]; incidentsOutdated: boolean }
  | { fallback: true; reason: string; line: { coords: [number, number][]; distanceM: number; durationS: number } };

const INCIDENT_CACHE_KEY = "csa.incidents.v1";
const SAMPLE_BUILT_AT = new Date("2026-11-30T12:00:00Z").getTime();

const RISK_CLS: Record<ScoredRoute["risk"], string> = {
  Lower: "bg-ok-50 text-ok-700",
  Medium: "bg-caution-50 text-caution-600",
  Higher: "bg-navy-900 text-white",
};

function minutes(s: number) {
  return `${Math.max(1, Math.round(s / 60))} min`;
}

function parseLatLng(text: string): LatLng | null {
  const m = text.match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/);
  if (!m) return null;
  const lat = Number(m[1]);
  const lng = Number(m[2]);
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
}

export default function MapTab({ user }: { user: User }) {
  const { sim, device, setCurrentRoute } = useSim();
  if (sim?.mapCrash) throw new Error("Simulated map crash (Demo Panel)");

  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const youRef = useRef<maplibregl.Marker | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState<string | null>(null);

  const [data, setData] = useState<IncidentResponse | null>(null);
  const [query, setQuery] = useState("");
  const [dest, setDest] = useState<Place | null>(null);
  const [routing, setRouting] = useState<"idle" | "loading">("idle");
  const [result, setResult] = useState<RouteResult | null>(null);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [showList, setShowList] = useState(true);

  // ---------- incidents ----------
  const crimeDown = sim?.crimeDataDown ?? false;
  const offline = sim?.networkOffline ?? false;
  useEffect(() => {
    let alive = true;
    api<IncidentResponse>("/api/incidents", { logIfOffline: "GET /api/incidents" })
      .then((d) => {
        if (!alive) return;
        setData(d);
        if (d.source === "chicago") {
          try {
            localStorage.setItem(INCIDENT_CACHE_KEY, JSON.stringify({ incidents: d.incidents, updatedAt: d.updatedAt }));
          } catch {
            /* storage full: fine */
          }
        }
      })
      .catch((e) => {
        if (!alive) return;
        // Offline: last good copy on this device, else the bundled sample. Always flagged outdated.
        let cached: { incidents: Incident[]; updatedAt: number } | null = null;
        try {
          cached = JSON.parse(localStorage.getItem(INCIDENT_CACHE_KEY) ?? "null");
        } catch {
          cached = null;
        }
        const note = e instanceof OfflineError ? "No network" : "Could not load crime data";
        setData(
          cached
            ? { incidents: cached.incidents, source: "cache", updatedAt: cached.updatedAt, outdated: true, note }
            : { incidents: sampleIncidents as Incident[], source: "sample", updatedAt: SAMPLE_BUILT_AT, outdated: true, note },
        );
      });
    return () => {
      alive = false;
    };
  }, [crimeDown, offline]);

  // ---------- map ----------
  useEffect(() => {
    if (!containerRef.current) return;
    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container: containerRef.current,
        style: MAP_STYLE_URL,
        center: [IIT_CENTER.lng, IIT_CENTER.lat],
        zoom: MAP_ZOOM,
        attributionControl: { compact: true },
      });
    } catch (e) {
      setMapError(e instanceof Error ? e.message : "Map failed to start");
      return;
    }
    mapRef.current = map;
    map.on("error", (e) => {
      // Tile/style errors (e.g. offline) should not crash the tab.
      if (!map.isStyleLoaded()) setMapError(e.error?.message ?? "Map tiles unavailable");
    });
    map.on("load", () => {
      map.addSource("zone", {
        type: "geojson",
        data: { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [IIT_SAFE_ZONE.polygon] } },
      });
      map.addLayer({ id: "zone-fill", type: "fill", source: "zone", paint: { "fill-color": "#0f6b3f", "fill-opacity": 0.06 } });
      map.addLayer({
        id: "zone-line",
        type: "line",
        source: "zone",
        paint: { "line-color": "#0f6b3f", "line-width": 2, "line-dasharray": [2, 2] },
      });
      map.addSource("incidents", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      map.addLayer({
        id: "heat",
        type: "heatmap",
        source: "incidents",
        paint: {
          "heatmap-radius": ["interpolate", ["linear"], ["zoom"], 12, 10, 15, 22, 17, 40],
          "heatmap-intensity": ["interpolate", ["linear"], ["zoom"], 12, 0.6, 16, 1.4],
          "heatmap-opacity": 0.75,
          "heatmap-color": [
            "interpolate",
            ["linear"],
            ["heatmap-density"],
            0,
            "rgba(11,31,58,0)",
            0.2,
            "rgba(29,65,112,0.35)",
            0.45,
            "rgba(19,48,90,0.55)",
            0.7,
            "rgba(11,31,58,0.75)",
            1,
            "rgba(6,20,40,0.9)",
          ],
        },
      });
      map.addSource("routes", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      map.addLayer({
        id: "routes-alt",
        type: "line",
        source: "routes",
        filter: ["==", ["get", "kind"], "alt"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#6b7280", "line-width": 5, "line-opacity": 0.8 },
      });
      map.addLayer({
        id: "routes-main",
        type: "line",
        source: "routes",
        filter: ["==", ["get", "kind"], "main"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#13305a", "line-width": 7 },
      });
      map.addLayer({
        id: "routes-fallback",
        type: "line",
        source: "routes",
        filter: ["==", ["get", "kind"], "fallback"],
        paint: { "line-color": "#b45309", "line-width": 4, "line-dasharray": [2, 2] },
      });
      setMapReady(true);
    });
    return () => {
      map.remove();
      mapRef.current = null;
      youRef.current = null;
    };
  }, []);

  // Heat map data.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !data) return;
    const src = map.getSource("incidents") as maplibregl.GeoJSONSource | undefined;
    src?.setData({
      type: "FeatureCollection",
      features: data.incidents.map((i) => ({
        type: "Feature",
        properties: { type: i.type },
        geometry: { type: "Point", coordinates: [i.lng, i.lat] },
      })),
    });
  }, [data, mapReady]);

  // "You" dot.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !device) return;
    if (!youRef.current) {
      const el = document.createElement("div");
      el.className = "you-dot";
      el.setAttribute("aria-label", "Your location");
      youRef.current = new maplibregl.Marker({ element: el }).setLngLat([device.lng, device.lat]).addTo(map);
    }
    youRef.current.setLngLat([device.lng, device.lat]);
    youRef.current.getElement().classList.toggle("stale", device.stale);
  }, [device?.lat, device?.lng, device?.stale, mapReady]); // eslint-disable-line react-hooks/exhaustive-deps

  // Home marker (off-campus students).
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !user.homeLocation) return;
    const el = document.createElement("div");
    el.className = "rounded-md bg-white px-1.5 py-0.5 text-[11px] font-bold text-navy-900 shadow ring-1 ring-navy-700";
    el.textContent = "Home";
    const m = new maplibregl.Marker({ element: el }).setLngLat([user.homeLocation.lng, user.homeLocation.lat]).addTo(map);
    return () => void m.remove();
  }, [mapReady, user.homeLocation]);

  // Route lines.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const src = map.getSource("routes") as maplibregl.GeoJSONSource | undefined;
    if (!src) return;
    const features: GeoJSON.Feature[] = [];
    if (result?.fallback) {
      features.push({ type: "Feature", properties: { kind: "fallback" }, geometry: { type: "LineString", coordinates: result.line.coords } });
    } else if (result) {
      const main = selected ?? result.routes[0]?.id;
      for (const r of result.routes) {
        features.push({
          type: "Feature",
          properties: { kind: r.id === main ? "main" : "alt" },
          geometry: { type: "LineString", coordinates: r.coords },
        });
      }
    }
    src.setData({ type: "FeatureCollection", features });
    if (features.length) {
      const b = new maplibregl.LngLatBounds();
      for (const f of features) for (const c of (f.geometry as GeoJSON.LineString).coordinates) b.extend(c as [number, number]);
      map.fitBounds(b, { padding: { top: 230, bottom: 60, left: 40, right: 40 }, maxZoom: 16, duration: 600 });
    }
  }, [result, selected, mapReady]);

  // ---------- routing ----------
  const suggestions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || dest?.label === query) return [];
    return DESTINATIONS.filter((d) => d.label.toLowerCase().includes(q));
  }, [query, dest]);

  async function findRoute(target?: Place) {
    setRouteError(null);
    let to: Place | null = target ?? dest;
    if (!to) {
      const q = query.trim().toLowerCase();
      const match = DESTINATIONS.find((d) => d.label.toLowerCase().includes(q));
      const ll = parseLatLng(query);
      to = q && match ? match : ll ? { id: "custom", label: query.trim(), ...ll } : null;
    }
    if (!to) {
      setRouteError("Pick a destination below, or type a place from the list.");
      return;
    }
    if (!device) {
      setRouteError("Waiting for your location.");
      return;
    }
    setDest(to);
    setQuery(to.label);
    setRouting("loading");
    setSelected(null);
    setShowList(true);
    try {
      const r = await api<RouteResult>("/api/route", {
        body: { from: { lat: device.lat, lng: device.lng }, to: { lat: to.lat, lng: to.lng }, toLabel: to.label },
        logIfOffline: "POST /api/route",
        timeoutMs: 15000,
      });
      setResult(r);
      setCurrentRoute(r.fallback ? r.line.coords : r.routes[0]?.coords ?? null);
    } catch (e) {
      // No network: we can still draw a direct line, clearly marked.
      const coords: [number, number][] = [
        [device.lng, device.lat],
        [to.lng, to.lat],
      ];
      const d = distanceM(device, to);
      setResult({
        fallback: true,
        reason: e instanceof OfflineError ? "No network" : "Routing request failed",
        line: { coords, distanceM: d, durationS: d / 1.35 },
      });
      setCurrentRoute(coords);
    } finally {
      setRouting("idle");
    }
  }

  function clearRoute() {
    setResult(null);
    setDest(null);
    setQuery("");
    setSelected(null);
    setCurrentRoute(null);
  }

  // ---------- role content ----------
  const nearHome = useMemo(() => {
    if (!user.homeLocation || !data) return null;
    return data.incidents.filter((i) => distanceM(i, user.homeLocation!) <= HOME_INCIDENT_RADIUS_M).length;
  }, [data, user.homeLocation]);

  const updatedLabel = data
    ? new Date(data.updatedAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })
    : "…";

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div className="absolute inset-0">
        <div ref={containerRef} className="h-full w-full" aria-label="Map of IIT campus with incident heat map" role="region" />
      </div>
      {mapError && !mapReady && (
        <div className="absolute inset-0 flex items-center justify-center bg-navy-50 p-8 text-center text-sm text-navy-700">
          Map tiles unavailable ({mapError}). Routing and panic still work.
        </div>
      )}

      {/* Search panel */}
      <div className="absolute inset-x-3 top-3 z-10 flex flex-col gap-2">
        <div className="rounded-2xl bg-white p-3 shadow-lg">
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void findRoute();
            }}
          >
            <label htmlFor="dest" className="sr-only">
              Destination
            </label>
            <input
              id="dest"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setDest(null);
              }}
              placeholder="Where are you going?"
              autoComplete="off"
              className="min-h-[48px] min-w-0 flex-1 rounded-xl border border-navy-100 bg-navy-50 px-3 text-[15px] outline-none focus:border-navy-700"
            />
            {result && (
              <button
                type="button"
                onClick={clearRoute}
                aria-label="Clear route"
                className="min-h-[48px] rounded-xl px-2 text-sm font-semibold text-navy-700"
              >
                Clear
              </button>
            )}
          </form>
          {suggestions.length > 0 && (
            <ul className="mt-1 overflow-hidden rounded-xl border border-navy-100">
              {suggestions.map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setDest(s);
                      setQuery(s.label);
                    }}
                    className="min-h-[44px] w-full px-3 text-left text-sm hover:bg-navy-50"
                  >
                    {s.label}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-2 flex gap-1.5 overflow-x-auto pb-1" role="list" aria-label="Preset destinations">
            {DESTINATIONS.map((d) => (
              <button
                key={d.id}
                role="listitem"
                onClick={() => void findRoute(d)}
                className={`min-h-[36px] shrink-0 rounded-full border px-3 text-xs font-semibold ${
                  dest?.id === d.id ? "border-navy-900 bg-navy-900 text-white" : "border-navy-100 bg-white text-navy-900"
                }`}
              >
                {d.label}
              </button>
            ))}
          </div>
          <button
            onClick={() => void findRoute()}
            disabled={routing === "loading"}
            className="mt-2 min-h-[48px] w-full rounded-xl bg-navy-900 text-[15px] font-bold text-white disabled:opacity-70"
          >
            {routing === "loading" ? "Finding routes…" : "Find Lower-Risk Route"}
          </button>
          {routeError && (
            <p role="alert" className="mt-2 text-sm font-semibold text-caution-600">
              {routeError}
            </p>
          )}
        </div>

        {device?.stale && (
          <div role="status" className="rounded-2xl bg-caution-50 p-3 text-xs text-caution-600 shadow">
            <b>GPS unavailable.</b> Using last known location from {formatTime(device.at)}. To turn location back on: open
            Settings &gt; Privacy &gt; Location and allow it for IIT Safety.
          </div>
        )}

        {result && showList && (
          <section aria-label="Route options" className="max-h-[230px] overflow-y-auto rounded-2xl bg-white p-3 shadow-lg">
            {result.fallback ? (
              <div role="alert" className="text-sm text-caution-600">
                <p className="font-bold">Routing unavailable. Showing direct line. Not risk-checked.</p>
                <p className="mt-1 text-xs">
                  {result.reason}. About {minutes(result.line.durationS)} walking in a straight line. Use streets you know.
                </p>
              </div>
            ) : (
              <ul className="flex flex-col gap-2">
                {result.routes.map((r) => {
                  const isMain = (selected ?? result.routes[0].id) === r.id;
                  return (
                    <li key={r.id}>
                      <button
                        onClick={() => {
                          setSelected(r.id);
                          setCurrentRoute(r.coords);
                        }}
                        aria-pressed={isMain}
                        className={`flex min-h-[56px] w-full items-center gap-3 rounded-xl border p-2.5 text-left ${
                          isMain ? "border-navy-900 bg-navy-50" : "border-navy-100"
                        }`}
                      >
                        <span className="flex-1">
                          <span className="flex items-center gap-2">
                            <span className="font-bold">{minutes(r.durationS)}</span>
                            <span className="text-xs text-navy-700">{(r.distanceM / 1000).toFixed(1)} km</span>
                            {r.recommended && (
                              <span className="rounded bg-navy-900 px-1.5 py-0.5 text-[10px] font-bold text-white">
                                RECOMMENDED
                              </span>
                            )}
                          </span>
                          <span className="block text-xs text-navy-700">{r.note}</span>
                        </span>
                        <span className={`rounded-full px-2 py-1 text-xs font-bold ${RISK_CLS[r.risk]}`}>{r.risk} risk</span>
                      </button>
                    </li>
                  );
                })}
                <li className="text-[11px] leading-snug text-navy-700">
                  Lower-risk = passes fewer reported incidents. No route is guaranteed. Stay alert.
                  {result.incidentsOutdated && " Crime data may be outdated."}
                </li>
              </ul>
            )}
          </section>
        )}
        {result && (
          <button
            onClick={() => setShowList((v) => !v)}
            className="self-start rounded-full bg-white px-3 py-1.5 text-xs font-semibold shadow"
          >
            {showList ? "Hide routes" : "Show routes"}
          </button>
        )}
      </div>

      {/* Legend + data freshness */}
      <div className="absolute bottom-3 left-3 z-10 max-w-[230px] rounded-xl bg-white/95 p-2.5 text-[11px] leading-snug shadow">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-16 rounded-full bg-gradient-to-r from-navy-100 to-navy-950" aria-hidden />
          <span className="font-semibold">Darker = more reported incidents</span>
        </div>
        <p className="mt-1 text-navy-700">Data last updated: {updatedLabel}</p>
        {data?.outdated && (
          <p className="font-semibold text-caution-600">
            May be outdated{data.source === "sample" ? " (simulated sample data)" : ""}
          </p>
        )}
        {nearHome !== null && (
          <p className="mt-1 border-t border-navy-100 pt-1 font-semibold">
            {nearHome} reported incidents within {HOME_INCIDENT_RADIUS_M} m of your home (last 90 days)
          </p>
        )}
      </div>
    </div>
  );
}
