import { beforeEach, describe, expect, it } from "vitest";
import {
  checkinStep,
  eligibility,
  isInCheckinWindow,
  nextZoneStatus,
  respondSafe,
  type CheckinState,
  type StepInput,
} from "@/lib/checkin/engine";
import { CHECKIN_INTERVAL_MIN, RESPONSE_WINDOW_S, SAFE_ZONE_BUFFER_M } from "@/lib/config";
import { IIT_SAFE_ZONE } from "@/lib/places";
import { resetStoreForTests, type Store } from "@/lib/server/store";

const at = (h: number, m: number, day = 3) => new Date(2026, 11, day, h, m, 0, 0).getTime();
const MIN = 60_000;

let seq = 0;
const base = (over: Partial<StepInput> = {}): StepInput => ({
  now: at(23, 45),
  zone: "OUTSIDE",
  inWindow: true,
  moving: true,
  newId: () => `CHK-${++seq}`,
  ...over,
});

/** Run the engine until a prompt opens. */
function openPrompt(now = at(23, 45)) {
  let s: CheckinState = checkinStep({}, base({ now })).state; // starts interval timer
  const due = s.nextDueAt!;
  const r = checkinStep(s, base({ now: due }));
  s = r.state;
  return { s, due, events: r.events };
}

// South edge of the safe zone polygon.
const EDGE_LAT = IIT_SAFE_ZONE.polygon[2][1];
const M = 1 / 111_000; // degrees latitude per meter
const LNG = -87.6262;

describe("Check-in eligibility (Req 3.1.5)", () => {
  it("TC 2.7: active only from 11:30 PM until 6:00 AM", () => {
    expect(isInCheckinWindow(at(23, 29))).toBe(false);
    expect(isInCheckinWindow(at(23, 30))).toBe(true);
    expect(isInCheckinWindow(at(2, 0, 4))).toBe(true);
    expect(isInCheckinWindow(at(5, 59, 4))).toBe(true);
    expect(isInCheckinWindow(at(6, 0, 4))).toBe(false);
    expect(isInCheckinWindow(at(14, 0))).toBe(false);
  });

  it("TC 2.8: only when outside the safe zone", () => {
    expect(eligibility({ zone: "INSIDE", inWindow: true, moving: true }).eligible).toBe(false);
    expect(eligibility({ zone: "OUTSIDE", inWindow: true, moving: true }).eligible).toBe(true);
  });

  it("TC 2.9: only while the user is moving", () => {
    const e = eligibility({ zone: "OUTSIDE", inWindow: true, moving: false });
    expect(e.eligible).toBe(false);
    expect(e.reasons).toContain("Not moving");
  });

  it("TC 2.9: no prompt is scheduled before 11:30 PM", () => {
    const r = checkinStep({}, base({ now: at(22, 0), inWindow: false }));
    expect(r.state.nextDueAt).toBeUndefined();
    expect(r.events).toEqual([]);
  });
});

describe("Check-in timers (Req 3.1.5)", () => {
  it(`TC 2.10: prompts every ${CHECKIN_INTERVAL_MIN} min with a ${RESPONSE_WINDOW_S} s response window`, () => {
    const start = at(23, 45);
    const { due, events } = openPrompt(start);
    expect(due - start).toBe(CHECKIN_INTERVAL_MIN * MIN);
    expect(events).toHaveLength(1);
    expect(events[0].type).toBe("PROMPT");
    if (events[0].type === "PROMPT") expect(events[0].prompt.deadline - due).toBe(120_000);
  });

  it("TC 2.11: tapping I'M SAFE records the response and cancels escalation", () => {
    const { s, due } = openPrompt();
    const r = respondSafe(s, due + 30_000)!;
    expect(r.event.type).toBe("CONFIRMED");
    expect(r.state.active).toBeUndefined();
    // Well past the old deadline: no escalation happens.
    const later = checkinStep(r.state, base({ now: due + 10 * MIN }));
    expect(later.events.find((e) => e.type === "ESCALATE")).toBeUndefined();
    // And the next interval is scheduled from the response.
    expect(r.state.nextDueAt).toBe(due + 30_000 + CHECKIN_INTERVAL_MIN * MIN);
  });

  it("TC 2.12: no response within 120 s escalates", () => {
    const { s, due } = openPrompt();
    expect(checkinStep(s, base({ now: due + 119_000 })).events).toEqual([]);
    const r = checkinStep(s, base({ now: due + 120_000 }));
    expect(r.events.map((e) => e.type)).toEqual(["ESCALATE"]);
    expect(r.state.active).toBeUndefined();
  });

  it("TC 2.12: I'M SAFE after the deadline is refused (already escalated)", () => {
    const { s, due } = openPrompt();
    expect(respondSafe(s, due + 121_000)).toBeNull();
  });

  it("TC 2.13: entering the safe zone stops prompts and cancels an open one", () => {
    const { s, due } = openPrompt();
    const r = checkinStep(s, base({ now: due + 10_000, zone: "INSIDE" }));
    expect(r.events.map((e) => e.type)).toEqual(["CANCELLED_SAFE_ZONE"]);
    expect(r.state).toEqual({});
    // Stays quiet while inside.
    const later = checkinStep(r.state, base({ now: due + 3 * CHECKIN_INTERVAL_MIN * MIN, zone: "INSIDE" }));
    expect(later.events).toEqual([]);
    expect(later.state.nextDueAt).toBeUndefined();
  });
});

describe("Safe-zone boundary buffer (risk R5)", () => {
  it(`TC 2.13: GPS jitter of ±15 m does not flip status (${SAFE_ZONE_BUFFER_M} m buffer)`, () => {
    let zone = nextZoneStatus(undefined, { lat: EDGE_LAT + 100 * M, lng: LNG }, IIT_SAFE_ZONE.polygon);
    expect(zone).toBe("INSIDE");
    for (let i = 0; i < 10; i++) {
      const lat = EDGE_LAT + (i % 2 ? 15 : -15) * M;
      zone = nextZoneStatus(zone, { lat, lng: LNG }, IIT_SAFE_ZONE.polygon);
      expect(zone).toBe("INSIDE");
    }
  });

  it("TC 2.13: moving clearly past the buffer does change status, both ways", () => {
    let zone = nextZoneStatus("INSIDE", { lat: EDGE_LAT - 40 * M, lng: LNG }, IIT_SAFE_ZONE.polygon);
    expect(zone).toBe("OUTSIDE");
    zone = nextZoneStatus(zone, { lat: EDGE_LAT + 15 * M, lng: LNG }, IIT_SAFE_ZONE.polygon);
    expect(zone).toBe("OUTSIDE"); // just inside the line, but within the buffer
    zone = nextZoneStatus(zone, { lat: EDGE_LAT + 40 * M, lng: LNG }, IIT_SAFE_ZONE.polygon);
    expect(zone).toBe("INSIDE");
  });
});

describe("Check-in escalation end to end (server store)", () => {
  let store: Store;
  const freeze = (ms: number) => (store.sim.clock = { baseSimMs: ms, baseRealMs: Date.now(), speed: 0 });

  beforeEach(() => {
    store = resetStoreForTests();
  });

  function promptUser(userId: string) {
    freeze(at(23, 45));
    store.reportLocation(userId, { lat: 41.8445, lng: -87.619, accuracy: 8, moving: true, gpsLost: false });
    store.tick();
    store.tracking.get(userId)!.forcePrompt = true;
    store.tick();
    return store.tracking.get(userId)!.engine.active!;
  }

  it("TC 2.12: a missed check-in notifies the emergency contact and creates a MISSED_CHECKIN alert", () => {
    const p = promptUser("u-offcampus");
    freeze(p.deadline + 1000);
    store.tick();
    const alert = store.alerts.find((a) => a.type === "MISSED_CHECKIN");
    expect(alert).toBeDefined();
    expect(alert!.userId).toBe("u-offcampus");
    expect(alert!.lat).toBeCloseTo(41.8445);
    expect(store.checkins.find((c) => c.id === p.id)!.outcome).toBe("MISSED");
    expect(store.log.some((l) => l.kind === "SMS" && l.message.includes("Li Zhang"))).toBe(true);
  });

  it("TC 2.11: a confirmed check-in is recorded and never escalates", () => {
    const p = promptUser("u-offcampus");
    freeze(p.promptedAt + 30_000);
    const c = store.respondCheckin("u-offcampus", p.id);
    expect("error" in c).toBe(false);
    expect(store.checkins.find((x) => x.id === p.id)!.outcome).toBe("CONFIRMED");
    freeze(p.deadline + 60_000);
    store.tick();
    expect(store.alerts.filter((a) => a.type === "MISSED_CHECKIN")).toHaveLength(0);
  });
});
