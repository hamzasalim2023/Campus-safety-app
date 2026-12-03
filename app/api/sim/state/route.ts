import { isNum, json, readJson } from "@/lib/server/http";
import { getStore } from "@/lib/server/store";
import { formatTime, withSpeed, withTimeOfDay } from "@/lib/sim";
import type { SimState } from "@/lib/types";

/** Demo Control Panel state. Presenter tool: not part of the "device", so it works while the network toggle is offline. */
export async function GET() {
  const store = getStore();
  store.tick();
  return json({ sim: store.sim, serverRealNow: Date.now() });
}

type Patch = Partial<Omit<SimState, "clock" | "lastFix">> & {
  setTime?: string;
  speed?: number;
};

const TOGGLES = [
  "moving",
  "walking",
  "gpsLost",
  "networkOffline",
  "officerOffline",
  "autoAck",
  "routingDown",
  "crimeDataDown",
  "lowBattery",
  "mapCrash",
] as const;

export async function PATCH(req: Request) {
  const store = getStore();
  store.tick();
  const b = await readJson<Patch>(req);
  const sim = store.sim;
  const changes: string[] = [];

  if (typeof b.setTime === "string" && /^\d{1,2}:\d{2}$/.test(b.setTime)) {
    sim.clock = withTimeOfDay(sim.clock, b.setTime);
    changes.push(`clock -> ${formatTime(store.now())}`);
  }
  if (isNum(b.speed) && b.speed > 0 && b.speed <= 600) {
    sim.clock = withSpeed(sim.clock, b.speed);
    changes.push(`speed -> ${b.speed}x`);
  }
  if (b.location && isNum(b.location.lat) && isNum(b.location.lng)) {
    sim.location = {
      lat: b.location.lat,
      lng: b.location.lng,
      accuracy: isNum(b.location.accuracy) ? b.location.accuracy : 10,
      label: b.location.label ?? "Custom",
    };
    if (!b.walking && !sim.walking) changes.push(`location -> ${sim.location.label}`);
  }
  for (const k of TOGGLES) {
    if (typeof b[k] === "boolean" && sim[k] !== b[k]) {
      sim[k] = b[k] as boolean;
      if (k !== "walking") changes.push(`${k} -> ${b[k] ? "ON" : "OFF"}`);
    }
  }
  // Keep the last good fix up to date unless GPS is lost.
  if (!sim.gpsLost) sim.lastFix = { ...sim.location, at: store.now() };

  if (changes.length) store.addLog("SYSTEM", `Demo: ${changes.join(", ")}`);
  return json({ sim });
}
