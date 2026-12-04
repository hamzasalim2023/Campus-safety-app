"use client";
/**
 * Demo Control Panel (presenter only). Sits outside the phone frame and simulates conditions
 * so exception cases can be shown live. The event log is the evidence for our test results.
 * Presenter calls bypass the simulated "Network offline" switch: they are not the phone.
 */
import { useEffect, useRef, useState } from "react";
import { api, ApiError } from "@/lib/client/api";
import { IIT_SAFE_ZONE, SIM_LOCATIONS } from "@/lib/places";
import { formatTime } from "@/lib/sim";
import type { EventLogEntry, SimState, User } from "@/lib/types";
import { useSim } from "./SimProvider";

const TIME_PRESETS = [
  { label: "9:00 PM", value: "21:00" },
  { label: "11:29 PM", value: "23:29" },
  { label: "11:45 PM", value: "23:45" },
  { label: "2:00 AM", value: "02:00" },
  { label: "7:00 AM", value: "07:00" },
];
const SPEEDS = [1, 10, 60];

type ToggleKey = keyof Pick<
  SimState,
  "moving" | "gpsLost" | "networkOffline" | "officerOffline" | "autoAck" | "routingDown" | "crimeDataDown" | "lowBattery" | "mapCrash"
>;

const TOGGLES: { key: ToggleKey; label: string; hint: string }[] = [
  { key: "moving", label: "User is moving", hint: "Check-ins only run while moving" },
  { key: "gpsLost", label: "GPS lost", hint: "Use last known fix (TC 2.15)" },
  { key: "networkOffline", label: "Network offline", hint: "Forces SMS fallback + cached data" },
  { key: "officerOffline", label: "Officer offline / no ack", hint: "No acknowledgement arrives" },
  { key: "autoAck", label: "Simulated officer auto-ack", hint: "Acks new alerts after 2 s" },
  { key: "routingDown", label: "Routing service down", hint: "Straight-line fallback" },
  { key: "crimeDataDown", label: "Crime data down", hint: "Cached / sample data" },
  { key: "lowBattery", label: "Low battery", hint: "Banner; panic still works" },
  { key: "mapCrash", label: "Crash the map", hint: "Error boundary demo" },
];

const KIND_CLS: Record<EventLogEntry["kind"], string> = {
  SMS: "bg-caution-50 text-caution-600",
  PUSH: "bg-navy-100 text-navy-800",
  API: "bg-white text-navy-900 ring-1 ring-navy-100",
  SYSTEM: "bg-navy-50 text-navy-700",
  SECURITY: "bg-alarm-50 text-alarm-700",
};

// South edge of the safe zone, for the GPS flicker demo.
const EDGE_LAT = IIT_SAFE_ZONE.polygon[2][1];
const EDGE_LNG = -87.6262;
const M_PER_DEG_LAT = 111_000;

export function DemoPanel({ user }: { user: User }) {
  const { sim, now, patch, startWalk, stopWalk, walkProgress, currentRoute } = useSim();
  const [open, setOpen] = useState(true);
  const [log, setLog] = useState<EventLogEntry[]>([]);
  const [customTime, setCustomTime] = useState("23:45");
  const [msg, setMsg] = useState<string | null>(null);
  const [kindFilter, setKindFilter] = useState<EventLogEntry["kind"] | "ALL">("ALL");
  const jitterRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch("/api/sim/log", { cache: "no-store" })
        .then((r) => r.json())
        .then((d) => alive && setLog(d.log))
        .catch(() => {});
    load();
    const id = setInterval(load, 1000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  useEffect(() => () => void (jitterRef.current && clearInterval(jitterRef.current)), []);

  function flash(m: string) {
    setMsg(m);
    setTimeout(() => setMsg((cur) => (cur === m ? null : cur)), 6000);
  }

  async function tryOfficerAsStudent() {
    try {
      await api("/api/officer/alerts", { bypassOffline: true });
      flash("Unexpected: server allowed it.");
    } catch (e) {
      if (e instanceof ApiError && e.status === 403) {
        flash(`Server said 403 Forbidden ("${e.message}"). Handled: no officer data shown to ${user.name}.`);
      } else flash(`Request failed: ${e instanceof Error ? e.message : "error"}`);
    }
  }

  async function checkinNow() {
    try {
      await api("/api/sim/checkin-now", { body: {}, bypassOffline: true });
      flash("Check-in prompt sent.");
    } catch (e) {
      flash(e instanceof Error ? e.message : "Could not send");
    }
  }

  async function reset() {
    stopWalk();
    await fetch("/api/sim/reset", { method: "POST" });
    flash("Demo reset: alerts, check-ins and toggles cleared.");
  }

  function jitter() {
    if (jitterRef.current) clearInterval(jitterRef.current);
    let n = 0;
    const offset = 15 / M_PER_DEG_LAT; // 15 m either side of the line: inside the 30 m buffer
    jitterRef.current = setInterval(() => {
      n++;
      const lat = EDGE_LAT + (n % 2 === 0 ? offset : -offset);
      void patch({ location: { lat, lng: EDGE_LNG, accuracy: 15, label: `Campus edge (jitter ${n % 2 ? "-15 m" : "+15 m"})` } });
      if (n >= 10 && jitterRef.current) {
        clearInterval(jitterRef.current);
        jitterRef.current = null;
      }
    }, 1000);
    flash("GPS jitters ±15 m across the boundary for 10 s. Status should NOT flip (30 m buffer).");
  }

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="sticky top-6 min-h-[48px] rounded-xl bg-navy-900 px-4 text-sm font-bold text-white shadow-lg"
      >
        Open Demo Panel
      </button>
    );
  }

  const filtered = kindFilter === "ALL" ? log : log.filter((l) => l.kind === kindFilter);

  return (
    <aside
      aria-label="Demo Control Panel"
      className="sticky top-6 flex max-h-[calc(100vh-3rem)] w-[360px] shrink-0 flex-col overflow-hidden rounded-2xl border-2 border-dashed border-navy-700/40 bg-white shadow-xl"
    >
      <div className="flex items-center justify-between bg-navy-100 px-4 py-2">
        <div>
          <p className="text-[11px] font-bold tracking-widest text-navy-700">PRESENTER ONLY</p>
          <h2 className="font-bold">Demo Control Panel</h2>
        </div>
        <button onClick={() => setOpen(false)} className="min-h-[40px] rounded-lg px-2 text-sm font-semibold" aria-label="Collapse demo panel">
          Hide
        </button>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4 text-sm">
        {msg && (
          <p role="status" className="rounded-lg bg-navy-900 p-2 text-xs font-semibold text-white">
            {msg}
          </p>
        )}

        {/* Clock */}
        <section>
          <h3 className="mb-1 text-xs font-bold tracking-wider text-navy-700">SIMULATED CLOCK</h3>
          <p className="mb-2 font-mono text-lg font-bold">
            {sim ? new Date(now()).toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit", second: "2-digit" }) : "…"}
            <span className="ml-2 text-xs font-semibold text-navy-700">{sim?.clock.speed ?? 1}x</span>
          </p>
          <div className="flex flex-wrap gap-1.5">
            {TIME_PRESETS.map((t) => (
              <button key={t.value} onClick={() => void patch({ setTime: t.value })} className="chip">
                {t.label}
              </button>
            ))}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1 text-xs">
              Set
              <input
                type="time"
                value={customTime}
                onChange={(e) => setCustomTime(e.target.value)}
                className="rounded border border-navy-100 px-1 py-1"
              />
            </label>
            <button onClick={() => void patch({ setTime: customTime })} className="chip">
              Go
            </button>
            <span className="ml-auto text-xs text-navy-700">Speed</span>
            {SPEEDS.map((s) => (
              <button
                key={s}
                onClick={() => void patch({ speed: s })}
                aria-pressed={sim?.clock.speed === s}
                className={`chip ${sim?.clock.speed === s ? "chip-on" : ""}`}
              >
                {s}x
              </button>
            ))}
          </div>
        </section>

        {/* Location */}
        <section>
          <h3 className="mb-1 text-xs font-bold tracking-wider text-navy-700">SIMULATED LOCATION</h3>
          <p className="mb-2 text-xs">
            Now: <b>{sim?.location.label ?? "…"}</b>
            {walkProgress !== null && ` · walking ${Math.round(walkProgress * 100)}%`}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {SIM_LOCATIONS.map((p) => (
              <button
                key={p.id}
                onClick={() => {
                  stopWalk();
                  void patch({ location: { lat: p.lat, lng: p.lng, accuracy: 8, label: p.label } });
                }}
                className={`chip ${sim?.location.label === p.label ? "chip-on" : ""}`}
              >
                {p.label}
              </button>
            ))}
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {walkProgress === null ? (
              <button
                onClick={() => currentRoute && startWalk(currentRoute)}
                disabled={!currentRoute}
                title={currentRoute ? "" : "Find a route on the Map tab first"}
                className="chip disabled:opacity-50"
              >
                Walk current route
              </button>
            ) : (
              <button onClick={stopWalk} className="chip chip-on">
                Stop walking
              </button>
            )}
            <button onClick={jitter} className="chip">
              GPS jitter at boundary
            </button>
          </div>
          {!currentRoute && <p className="mt-1 text-[11px] text-navy-700">Find a route on the Map tab to enable walking.</p>}
        </section>

        {/* Toggles */}
        <section>
          <h3 className="mb-1 text-xs font-bold tracking-wider text-navy-700">CONDITIONS</h3>
          <ul className="flex flex-col gap-1">
            {TOGGLES.map((t) => {
              const on = Boolean(sim?.[t.key]);
              return (
                <li key={t.key}>
                  <label className="flex min-h-[40px] cursor-pointer items-center gap-3 rounded-lg px-2 hover:bg-navy-50">
                    <input
                      type="checkbox"
                      role="switch"
                      checked={on}
                      onChange={(e) => void patch({ [t.key]: e.target.checked })}
                      className="h-5 w-5 accent-navy-900"
                    />
                    <span className="flex-1">
                      <span className="block font-semibold">{t.label}</span>
                      <span className="block text-[11px] text-navy-700">{t.hint}</span>
                    </span>
                    {on && <span className="rounded bg-navy-900 px-1.5 text-[10px] font-bold text-white">ON</span>}
                  </label>
                </li>
              );
            })}
          </ul>
        </section>

        {/* Actions */}
        <section>
          <h3 className="mb-1 text-xs font-bold tracking-wider text-navy-700">ACTIONS</h3>
          <div className="flex flex-wrap gap-1.5">
            <button onClick={() => void checkinNow()} className="chip">
              Send check-in prompt now
            </button>
            <button onClick={() => void tryOfficerAsStudent()} className="chip">
              Try officer action as student
            </button>
            <a href="/officer" target="_blank" rel="noreferrer" className="chip">
              Open officer dashboard ↗
            </a>
            <button onClick={() => void reset()} className="chip">
              Reset demo
            </button>
          </div>
        </section>

        {/* Event log */}
        <section className="flex min-h-[220px] flex-col">
          <div className="mb-1 flex items-center justify-between">
            <h3 className="text-xs font-bold tracking-wider text-navy-700">EVENT LOG</h3>
            <select
              value={kindFilter}
              onChange={(e) => setKindFilter(e.target.value as typeof kindFilter)}
              aria-label="Filter event log"
              className="rounded border border-navy-100 px-1 py-0.5 text-xs"
            >
              {["ALL", "SMS", "PUSH", "API", "SYSTEM", "SECURITY"].map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </div>
          <ol className="flex flex-col gap-1 font-mono text-[11px] leading-snug" aria-live="polite">
            {filtered.slice(0, 80).map((l) => (
              <li key={l.id} className="rounded bg-navy-50/60 p-1.5">
                <span className="text-navy-700">
                  {formatTime(l.at, true)} <span className="opacity-70">(sim {formatTime(l.simAt)})</span>
                </span>{" "}
                <span className={`rounded px-1 font-bold ${KIND_CLS[l.kind]}`}>{l.kind}</span> {l.message}
              </li>
            ))}
          </ol>
        </section>
      </div>
    </aside>
  );
}
