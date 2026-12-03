/**
 * Panic button state machine (Req 3.1.2, CCI-04, CCI-06).
 *
 *   IDLE -> HOLDING -> SENDING -> ACKNOWLEDGED
 *                        |
 *                        +-> SMS_FALLBACK -> NOT_CONFIRMED (-> ACKNOWLEDGED if an ack arrives later)
 *
 * Pure reducer: no timers, no network. The UI feeds it events with timestamps and runs the
 * returned effects. This module must not import map or routing code.
 *
 * Fix vs. design pseudocode: there is NO upper limit on hold length. Any hold >= HOLD_MS fires
 * exactly once, whether the user lets go at 3 s or keeps holding for 30 s.
 */
import { ACK_TIMEOUT_MS, HOLD_MS } from "../config";

export type PanicPhase = "IDLE" | "HOLDING" | "SENDING" | "ACKNOWLEDGED" | "SMS_FALLBACK" | "NOT_CONFIRMED";

export interface PanicState {
  phase: PanicPhase;
  /** Real-time ms when the hold started. */
  holdStart?: number;
  /** Real-time ms when the alert fired. */
  firedAt?: number;
  /** Server alert id, once the server has accepted it. */
  alertId?: string;
  /** True once the server has stored the alert. */
  delivered: boolean;
  latencyMs?: number;
  /** Simulated-clock ms of the officer acknowledgement. */
  ackAt?: number;
  /** Short status line for the UI. */
  message?: string;
  holdMs: number;
  ackTimeoutMs: number;
}

export type PanicEvent =
  | { type: "PRESS"; t: number }
  | { type: "RELEASE"; t: number }
  | { type: "TICK"; t: number }
  | { type: "SEND_OK"; alertId: string; latencyMs: number }
  | { type: "SEND_FAIL"; reason: string }
  | { type: "ACK"; ackAt: number }
  | { type: "SMS_SENT" }
  | { type: "RESET" };

/** Side effects the UI must perform after a transition. */
export type PanicEffect = "FIRE_ALERT" | "SEND_SMS";

export interface PanicResult {
  state: PanicState;
  effects: PanicEffect[];
}

export function initialPanicState(opts?: { holdMs?: number; ackTimeoutMs?: number }): PanicState {
  return {
    phase: "IDLE",
    delivered: false,
    holdMs: opts?.holdMs ?? HOLD_MS,
    ackTimeoutMs: opts?.ackTimeoutMs ?? ACK_TIMEOUT_MS,
  };
}

/** Hold progress 0..1 for the ring. */
export function holdProgress(s: PanicState, t: number): number {
  if (s.phase !== "HOLDING" || s.holdStart === undefined) return s.phase === "IDLE" ? 0 : 1;
  return Math.min(1, (t - s.holdStart) / s.holdMs);
}

function fire(s: PanicState, t: number): PanicResult {
  return {
    state: { ...s, phase: "SENDING", firedAt: t, message: "Sending to Campus Security..." },
    effects: ["FIRE_ALERT"],
  };
}

function toSmsFallback(s: PanicState, message: string): PanicResult {
  return { state: { ...s, phase: "SMS_FALLBACK", message }, effects: ["SEND_SMS"] };
}

export function panicReducer(s: PanicState, e: PanicEvent): PanicResult {
  const none = (state: PanicState): PanicResult => ({ state, effects: [] });

  switch (e.type) {
    case "PRESS":
      if (s.phase !== "IDLE") return none(s);
      return none({ ...initialPanicState({ holdMs: s.holdMs, ackTimeoutMs: s.ackTimeoutMs }), phase: "HOLDING", holdStart: e.t });

    case "RELEASE":
      if (s.phase !== "HOLDING" || s.holdStart === undefined) return none(s);
      // Released after the threshold but before a TICK noticed it: still fire (once).
      if (e.t - s.holdStart >= s.holdMs) return fire(s, e.t);
      return none({ ...s, phase: "IDLE", holdStart: undefined, message: "Cancelled, no alert sent" });

    case "TICK":
      if (s.phase === "HOLDING" && s.holdStart !== undefined && e.t - s.holdStart >= s.holdMs) {
        return fire(s, e.t);
      }
      if (s.phase === "SENDING" && s.firedAt !== undefined && e.t - s.firedAt >= s.ackTimeoutMs) {
        return toSmsFallback(s, "No confirmation in time. Sending SMS backup...");
      }
      return none(s);

    case "SEND_OK":
      if (s.phase !== "SENDING") {
        // A late server response still records the id so a later ack can be shown.
        return none({ ...s, alertId: e.alertId, delivered: true, latencyMs: e.latencyMs });
      }
      return none({
        ...s,
        alertId: e.alertId,
        delivered: true,
        latencyMs: e.latencyMs,
        message: "Delivered. Waiting for Campus Security to confirm...",
      });

    case "SEND_FAIL":
      if (s.phase !== "SENDING") return none(s);
      return toSmsFallback(s, `App could not reach server (${e.reason}). Sending SMS backup...`);

    case "SMS_SENT":
      if (s.phase !== "SMS_FALLBACK") return none(s);
      return none({ ...s, phase: "NOT_CONFIRMED", message: "Not confirmed. Call Campus Security now" });

    case "ACK":
      // Only an explicit officer acknowledgement moves to ACKNOWLEDGED. Never before.
      if (s.phase === "SENDING" || s.phase === "SMS_FALLBACK" || s.phase === "NOT_CONFIRMED") {
        return none({ ...s, phase: "ACKNOWLEDGED", ackAt: e.ackAt, message: "Campus Security received your alert" });
      }
      return none(s);

    case "RESET":
      return none(initialPanicState({ holdMs: s.holdMs, ackTimeoutMs: s.ackTimeoutMs }));
  }
}

/** The exact simulated SMS text (shown to the user and logged). */
export function panicSmsText(p: { name: string; lat: number; lng: number; accuracy: number; time: string }): string {
  return (
    `IIT SAFETY ALERT: PANIC from ${p.name}. ` +
    `Location ${p.lat.toFixed(5)}, ${p.lng.toFixed(5)} (+/-${Math.round(p.accuracy)} m) at ${p.time}. ` +
    `Map: https://maps.google.com/?q=${p.lat.toFixed(5)},${p.lng.toFixed(5)}`
  );
}
