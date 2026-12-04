"use client";
/** Officer dashboard map: alert locations as markers. Click a marker to open its detail. */
import { maplibregl } from "@/lib/client/maplibre";
import { useEffect, useRef, useState } from "react";
import { IIT_CENTER, MAP_STYLE_URL } from "@/lib/config";
import { IIT_SAFE_ZONE } from "@/lib/places";
import type { OfficerAlertView } from "@/lib/server/views";

export default function OfficerMap({
  alerts,
  selectedId,
  onSelect,
}: {
  alerts: OfficerAlertView[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markers = useRef(new Map<string, maplibregl.Marker>());
  const [ready, setReady] = useState(false);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  useEffect(() => {
    if (!ref.current) return;
    const map = new maplibregl.Map({
      container: ref.current,
      style: MAP_STYLE_URL,
      center: [IIT_CENTER.lng, IIT_CENTER.lat],
      zoom: 14,
      attributionControl: { compact: true },
    });
    mapRef.current = map;
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    map.on("load", () => {
      map.addSource("zone", {
        type: "geojson",
        data: { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [IIT_SAFE_ZONE.polygon] } },
      });
      map.addLayer({
        id: "zone-line",
        type: "line",
        source: "zone",
        paint: { "line-color": "#0f6b3f", "line-width": 2, "line-dasharray": [2, 2] },
      });
      setReady(true);
    });
    const ms = markers.current;
    return () => {
      ms.clear();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Sync markers with the active alerts.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const active = alerts.filter((a) => a.status !== "RESOLVED");
    const keep = new Set(active.map((a) => a.id));
    for (const [id, m] of markers.current) {
      if (!keep.has(id)) {
        m.remove();
        markers.current.delete(id);
      }
    }
    for (const a of active) {
      let m = markers.current.get(a.id);
      if (!m) {
        const el = document.createElement("button");
        el.type = "button";
        el.setAttribute("aria-label", `${a.type} alert ${a.id}`);
        el.addEventListener("click", () => onSelectRef.current(a.id));
        m = new maplibregl.Marker({ element: el }).setLngLat([a.lng, a.lat]).addTo(map);
        markers.current.set(a.id, m);
      }
      const el = m.getElement();
      // classList, not className: MapLibre keeps its own positioning classes on this element.
      el.classList.add("officer-marker", a.type === "PANIC" ? "panic" : "missed");
      el.classList.toggle("new", a.status === "NEW");
      el.classList.toggle("selected", a.id === selectedId);
      el.textContent = a.type === "PANIC" ? "P" : "C";
      m.setLngLat([a.lng, a.lat]);
    }
  }, [alerts, selectedId, ready]);

  // Fly to the selected alert.
  useEffect(() => {
    const map = mapRef.current;
    const a = alerts.find((x) => x.id === selectedId);
    if (map && a) map.flyTo({ center: [a.lng, a.lat], zoom: Math.max(map.getZoom(), 15), duration: 600 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  return (
    <div className="absolute inset-0">
      <div ref={ref} className="h-full w-full" role="region" aria-label="Map of alert locations" />
    </div>
  );
}
