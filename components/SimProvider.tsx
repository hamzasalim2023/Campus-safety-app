"use client";
/**
 * Shared simulated conditions (clock, GPS, network...) polled from the server so every tab
 * sees the same demo state. Also drives the "walk route" animation.
 */
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { POLL_MS, WALK_SPEED_MPS } from "@/lib/config";
import { lineLengthM, pointAlong } from "@/lib/geo";
import { simNow } from "@/lib/sim";
import type { SimState } from "@/lib/types";
import { setSimNetworkOffline } from "@/lib/client/api";

export interface DeviceLocation {
  lat: number;
  lng: number;
  accuracy: number;
  /** Sim ms of the fix. */
  at: number;
  label: string;
  /** True if this is the last known fix because GPS is lost. */
  stale: boolean;
}

interface SimCtx {
  sim: SimState | null;
  /** Current simulated time (ms). */
  now: () => number;
  device: DeviceLocation | null;
  patch: (p: Record<string, unknown>) => Promise<void>;
  startWalk: (coords: [number, number][]) => void;
  stopWalk: () => void;
  walkProgress: number | null;
  /** The route currently shown on the Map tab (used by "Walk route" in the Demo Panel). */
  currentRoute: [number, number][] | null;
  setCurrentRoute: (coords: [number, number][] | null) => void;
}

const Ctx = createContext<SimCtx | null>(null);

export function useSim(): SimCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error("useSim outside SimProvider");
  return c;
}

async function patchSim(p: Record<string, unknown>): Promise<SimState | null> {
  try {
    const res = await fetch("/api/sim/state", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(p),
    });
    const d = await res.json();
    return d.sim as SimState;
  } catch {
    return null;
  }
}

export function SimProvider({ children }: { children: React.ReactNode }) {
  const [sim, setSim] = useState<SimState | null>(null);
  const offsetRef = useRef(0); // server real clock - client real clock
  const [, force] = useState(0);
  const walkRef = useRef<{ coords: [number, number][]; len: number; travelled: number; lastReal: number } | null>(null);
  const [walkProgress, setWalkProgress] = useState<number | null>(null);
  const simRef = useRef<SimState | null>(null);
  const [currentRoute, setCurrentRoute] = useState<[number, number][] | null>(null);

  const apply = useCallback((s: SimState | null) => {
    if (!s) return;
    simRef.current = s;
    setSim(s);
    setSimNetworkOffline(s.networkOffline);
  }, []);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch("/api/sim/state", { cache: "no-store" });
        const d = await res.json();
        if (!alive) return;
        offsetRef.current = d.serverRealNow - Date.now();
        apply(d.sim);
      } catch {
        /* dev server restarting */
      }
    };
    load();
    const id = setInterval(load, POLL_MS);
    const tick = setInterval(() => force((n) => n + 1), 1000);
    return () => {
      alive = false;
      clearInterval(id);
      clearInterval(tick);
    };
  }, [apply]);

  const now = useCallback(() => {
    const s = simRef.current;
    return s ? simNow(s.clock, Date.now() + offsetRef.current) : Date.now();
  }, []);

  const patch = useCallback(async (p: Record<string, unknown>) => apply(await patchSim(p)), [apply]);

  const stopWalk = useCallback(() => {
    walkRef.current = null;
    setWalkProgress(null);
    void patch({ walking: false });
  }, [patch]);

  const startWalk = useCallback(
    (coords: [number, number][]) => {
      if (coords.length < 2) return;
      walkRef.current = { coords, len: lineLengthM(coords), travelled: 0, lastReal: Date.now() };
      setWalkProgress(0);
      const start = pointAlong(coords, 0);
      void patch({ walking: true, moving: true, location: { ...start, accuracy: 8, label: "Walking route" } });
    },
    [patch],
  );

  // Walk animation: advance along the route at walking speed x clock speed (min 10x so demos move).
  useEffect(() => {
    const id = setInterval(() => {
      const w = walkRef.current;
      const s = simRef.current;
      if (!w || !s) return;
      const realNow = Date.now();
      const dt = (realNow - w.lastReal) / 1000;
      w.lastReal = realNow;
      w.travelled = Math.min(w.len, w.travelled + dt * WALK_SPEED_MPS * Math.max(10, s.clock.speed));
      const p = pointAlong(w.coords, w.travelled);
      setWalkProgress(w.travelled / w.len);
      const done = w.travelled >= w.len;
      void patchSim({ walking: !done, location: { ...p, accuracy: 8, label: done ? "Route destination" : "Walking route" } }).then(apply);
      if (done) {
        walkRef.current = null;
        setWalkProgress(null);
      }
    }, 1000);
    return () => clearInterval(id);
  }, [apply]);

  let device: DeviceLocation | null = null;
  if (sim) {
    device = sim.gpsLost
      ? { ...sim.lastFix, stale: true }
      : { ...sim.location, at: now(), stale: false };
  }

  return (
    <Ctx.Provider value={{ sim, now, device, patch, startWalk, stopWalk, walkProgress, currentRoute, setCurrentRoute }}>{children}</Ctx.Provider>
  );
}
