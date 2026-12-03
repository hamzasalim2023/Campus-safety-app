/** Simulated clock + default demo state. Shared by client and server. */
import { SIM_LOCATIONS } from "./places";
import type { SimState } from "./types";

export function simNow(clock: SimState["clock"], realNow: number = Date.now()): number {
  return clock.baseSimMs + (realNow - clock.baseRealMs) * clock.speed;
}

/** Rebase the clock so that the current sim time is kept and a new speed applies from now. */
export function withSpeed(clock: SimState["clock"], speed: number, realNow = Date.now()): SimState["clock"] {
  return { baseSimMs: simNow(clock, realNow), baseRealMs: realNow, speed };
}

/** Jump the sim clock to HH:MM. Times before 06:00 are treated as "tonight" (the next day). */
export function withTimeOfDay(clock: SimState["clock"], hhmm: string, realNow = Date.now()): SimState["clock"] {
  const [h, m] = hhmm.split(":").map(Number);
  const cur = new Date(simNow(clock, realNow));
  const d = new Date(cur);
  d.setHours(h, m, 0, 0);
  if (h < 12 && cur.getHours() >= 12) d.setDate(d.getDate() + 1);
  if (h >= 12 && cur.getHours() < 12) d.setDate(d.getDate() - 1);
  return { baseSimMs: d.getTime(), baseRealMs: realNow, speed: clock.speed };
}

export function defaultSimState(realNow = Date.now()): SimState {
  const campus = SIM_LOCATIONS[0];
  return {
    clock: { baseSimMs: realNow, baseRealMs: realNow, speed: 1 },
    location: { lat: campus.lat, lng: campus.lng, accuracy: 8, label: campus.label },
    lastFix: { lat: campus.lat, lng: campus.lng, accuracy: 8, at: realNow, label: campus.label },
    moving: true,
    walking: false,
    gpsLost: false,
    networkOffline: false,
    officerOffline: false,
    autoAck: false,
    routingDown: false,
    crimeDataDown: false,
    lowBattery: false,
    mapCrash: false,
  };
}

export function formatTime(ms: number, seconds = false): string {
  return new Date(ms).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    ...(seconds ? { second: "2-digit" } : {}),
  });
}
