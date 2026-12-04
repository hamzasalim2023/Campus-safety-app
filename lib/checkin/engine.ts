/**
 * Late-night check-in engine (Req 3.1.5, CCI-05). Pure functions, driven by the simulated clock.
 * Must not import map or routing code.
 *
 * Fixes vs. Implementation Plan:
 *  - Two separate timers: an INTERVAL timer (prompt every CHECKIN_INTERVAL_MIN) and a
 *    RESPONSE timer (RESPONSE_WINDOW_S = 120 s, not 180 s).
 *  - "I'M SAFE" records the response AND cancels escalation (the pseudocode had this inverted).
 *  - 30 m hysteresis buffer at the safe-zone boundary so GPS flicker does not toggle status.
 */
import { CHECKIN_INTERVAL_MIN, CUTOFF, END, RESPONSE_WINDOW_S, SAFE_ZONE_BUFFER_M, hhmmToMinutes } from "../config";
import { signedDistanceToPolygonM } from "../geo";
import type { LatLng, ZoneStatus } from "../types";

export interface CheckinConfig {
  intervalMin: number;
  responseWindowS: number;
  cutoff: string;
  end: string;
  bufferM: number;
}

export const DEFAULT_CHECKIN_CONFIG: CheckinConfig = {
  intervalMin: CHECKIN_INTERVAL_MIN,
  responseWindowS: RESPONSE_WINDOW_S,
  cutoff: CUTOFF,
  end: END,
  bufferM: SAFE_ZONE_BUFFER_M,
};

/** True between CUTOFF (e.g. 23:30) and END (e.g. 06:00), crossing midnight. Local time. */
export function isInCheckinWindow(simMs: number, cfg: CheckinConfig = DEFAULT_CHECKIN_CONFIG): boolean {
  const d = new Date(simMs);
  const mins = d.getHours() * 60 + d.getMinutes();
  const start = hhmmToMinutes(cfg.cutoff);
  const end = hhmmToMinutes(cfg.end);
  return start > end ? mins >= start || mins < end : mins >= start && mins < end;
}

/**
 * Safe-zone status with hysteresis. Status only changes once the user is more than
 * `bufferM` past the boundary, so a fix that jitters across the line keeps its old status.
 */
export function nextZoneStatus(
  prev: ZoneStatus | undefined,
  p: LatLng,
  polygon: [number, number][],
  bufferM: number = SAFE_ZONE_BUFFER_M,
): ZoneStatus {
  const d = signedDistanceToPolygonM(p, polygon); // + inside, - outside
  if (prev === undefined) return d >= 0 ? "INSIDE" : "OUTSIDE";
  if (prev === "INSIDE") return d < -bufferM ? "OUTSIDE" : "INSIDE";
  return d > bufferM ? "INSIDE" : "OUTSIDE";
}

export interface EligibilityInput {
  zone: ZoneStatus;
  inWindow: boolean;
  moving: boolean;
}

export function eligibility(i: EligibilityInput): { eligible: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (i.zone !== "OUTSIDE") reasons.push("Inside safe zone");
  if (!i.inWindow) reasons.push("Before 11:30 PM");
  if (!i.moving) reasons.push("Not moving");
  return { eligible: reasons.length === 0, reasons };
}

export interface ActivePrompt {
  id: string;
  promptedAt: number;
  deadline: number;
}

export interface CheckinState {
  active?: ActivePrompt;
  /** Sim ms when the next prompt is due (interval timer). Undefined when not eligible. */
  nextDueAt?: number;
}

export type CheckinEvent =
  | { type: "PROMPT"; prompt: ActivePrompt }
  | { type: "ESCALATE"; prompt: ActivePrompt }
  | { type: "CANCELLED_SAFE_ZONE"; prompt: ActivePrompt }
  | { type: "CONFIRMED"; prompt: ActivePrompt; at: number };

export interface StepInput extends EligibilityInput {
  now: number;
  /** Generates ids for new prompts. */
  newId: () => string;
  /** Demo control: prompt now if eligible. */
  forcePrompt?: boolean;
}

/** Advance the engine to `now`. Returns the new state and any events that happened. */
export function checkinStep(
  s: CheckinState,
  i: StepInput,
  cfg: CheckinConfig = DEFAULT_CHECKIN_CONFIG,
): { state: CheckinState; events: CheckinEvent[] } {
  const events: CheckinEvent[] = [];
  const intervalMs = cfg.intervalMin * 60_000;
  const { eligible } = eligibility(i);
  let state: CheckinState = { ...s };

  // An open prompt: entering the safe zone cancels it; otherwise the response timer runs.
  if (state.active) {
    if (i.zone === "INSIDE") {
      events.push({ type: "CANCELLED_SAFE_ZONE", prompt: state.active });
      return { state: {}, events };
    }
    if (i.now >= state.active.deadline) {
      events.push({ type: "ESCALATE", prompt: state.active });
      state = { nextDueAt: eligible ? i.now + intervalMs : undefined };
    }
    return { state, events };
  }

  if (!eligible) return { state: {}, events };

  // Interval timer.
  if (i.forcePrompt || (state.nextDueAt !== undefined && i.now >= state.nextDueAt)) {
    const prompt: ActivePrompt = { id: i.newId(), promptedAt: i.now, deadline: i.now + cfg.responseWindowS * 1000 };
    events.push({ type: "PROMPT", prompt });
    return { state: { active: prompt, nextDueAt: undefined }, events };
  }
  if (state.nextDueAt === undefined) state.nextDueAt = i.now + intervalMs;
  return { state, events };
}

/**
 * "I'M SAFE": records the response and cancels escalation for the open prompt.
 * Returns null if there is no open prompt (e.g. it already expired and escalated).
 */
export function respondSafe(
  s: CheckinState,
  now: number,
  cfg: CheckinConfig = DEFAULT_CHECKIN_CONFIG,
): { state: CheckinState; event: CheckinEvent } | null {
  if (!s.active || now > s.active.deadline) return null;
  return {
    state: { active: undefined, nextDueAt: now + cfg.intervalMin * 60_000 },
    event: { type: "CONFIRMED", prompt: s.active, at: now },
  };
}
