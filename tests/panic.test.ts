import { describe, expect, it } from "vitest";
import { ACK_TIMEOUT_MS, HOLD_MS } from "@/lib/config";
import { initialPanicState, panicReducer, type PanicEvent, type PanicState } from "@/lib/panic/machine";

/** Feed events in order; collect every effect. */
function run(events: PanicEvent[], s: PanicState = initialPanicState()) {
  const effects: string[] = [];
  for (const e of events) {
    const r = panicReducer(s, e);
    s = r.state;
    effects.push(...r.effects);
  }
  return { s, effects };
}

/** Simulate a hold with TICKs every 16 ms (like requestAnimationFrame). */
function hold(ms: number) {
  const events: PanicEvent[] = [{ type: "PRESS", t: 0 }];
  for (let t = 16; t < ms; t += 16) events.push({ type: "TICK", t });
  events.push({ type: "RELEASE", t: ms });
  return run(events);
}

describe("Panic button (Req 3.1.2)", () => {
  it("TC 2.3: releasing before 3 s cancels and sends nothing", () => {
    const { s, effects } = hold(2900);
    expect(s.phase).toBe("IDLE");
    expect(s.message).toBe("Cancelled, no alert sent");
    expect(effects).not.toContain("FIRE_ALERT");
  });

  it("TC 2.4: holding for 3 s fires the alert", () => {
    const { s, effects } = hold(HOLD_MS + 50);
    expect(s.phase).toBe("SENDING");
    expect(effects.filter((e) => e === "FIRE_ALERT")).toHaveLength(1);
  });

  it("TC 2.4: an 8 s hold still fires, exactly once (no upper limit on hold length)", () => {
    const { s, effects } = hold(8000);
    expect(s.phase).toBe("SENDING");
    expect(effects.filter((e) => e === "FIRE_ALERT")).toHaveLength(1);
  });

  it("TC 2.4: release exactly at the threshold fires even if no TICK saw it", () => {
    const { s, effects } = run([
      { type: "PRESS", t: 0 },
      { type: "RELEASE", t: HOLD_MS },
    ]);
    expect(s.phase).toBe("SENDING");
    expect(effects).toEqual(["FIRE_ALERT"]);
  });

  it("TC 2.5: no officer ack within 5 s switches to SMS fallback", () => {
    const fired = hold(HOLD_MS + 10).s;
    const firedAt = fired.firedAt!;
    const { s, effects } = run(
      [
        { type: "SEND_OK", alertId: "PNC-1", latencyMs: 120 },
        { type: "TICK", t: firedAt + ACK_TIMEOUT_MS - 1 },
      ],
      fired,
    );
    expect(s.phase).toBe("SENDING");
    expect(effects).toEqual([]);
    const after = panicReducer(s, { type: "TICK", t: firedAt + ACK_TIMEOUT_MS });
    expect(after.state.phase).toBe("SMS_FALLBACK");
    expect(after.effects).toEqual(["SEND_SMS"]);
  });

  it("TC 2.5: network offline (send fails) goes straight to SMS fallback", () => {
    const fired = hold(HOLD_MS + 10).s;
    const r = panicReducer(fired, { type: "SEND_FAIL", reason: "no network" });
    expect(r.state.phase).toBe("SMS_FALLBACK");
    expect(r.effects).toEqual(["SEND_SMS"]);
  });

  it("TC 2.6: after the SMS is sent with no ack, the user sees NOT_CONFIRMED", () => {
    const fired = hold(HOLD_MS + 10).s;
    const { s } = run([{ type: "TICK", t: fired.firedAt! + ACK_TIMEOUT_MS }, { type: "SMS_SENT" }], fired);
    expect(s.phase).toBe("NOT_CONFIRMED");
    expect(s.message).toBe("Not confirmed. Call Campus Security now");
  });

  it("TC 2.6: only an officer ACK shows 'received' (never before)", () => {
    const fired = hold(HOLD_MS + 10).s;
    const delivered = panicReducer(fired, { type: "SEND_OK", alertId: "PNC-1", latencyMs: 80 }).state;
    expect(delivered.phase).toBe("SENDING"); // delivered to server is not the same as confirmed
    const acked = panicReducer(delivered, { type: "ACK", ackAt: 123 }).state;
    expect(acked.phase).toBe("ACKNOWLEDGED");
    expect(acked.ackAt).toBe(123);
    expect(acked.latencyMs).toBe(80);
  });

  it("TC 2.6: a late ack after NOT_CONFIRMED still moves to ACKNOWLEDGED", () => {
    const fired = hold(HOLD_MS + 10).s;
    const { s } = run(
      [{ type: "TICK", t: fired.firedAt! + ACK_TIMEOUT_MS }, { type: "SMS_SENT" }, { type: "ACK", ackAt: 999 }],
      fired,
    );
    expect(s.phase).toBe("ACKNOWLEDGED");
  });

  it("TC 2.4: pressing again while an alert is in progress does nothing", () => {
    const fired = hold(HOLD_MS + 10).s;
    const r = panicReducer(fired, { type: "PRESS", t: 99999 });
    expect(r.state).toBe(fired);
    expect(r.effects).toEqual([]);
  });
});
