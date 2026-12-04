"use client";
/**
 * Runs the panic state machine (lib/panic/machine.ts) and its side effects.
 * Architecture rule: nothing here imports map or routing code, so panic works if the map crashes.
 */
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { POLL_MS, SMS_FALLBACK_DISPLAY_MS } from "@/lib/config";
import { api, ApiError, OfflineError, logEvent } from "@/lib/client/api";
import { initialPanicState, panicReducer, panicSmsText, type PanicEvent, type PanicState } from "@/lib/panic/machine";
import { formatTime } from "@/lib/sim";
import type { Alert, User } from "@/lib/types";
import { useSim } from "../SimProvider";

interface PanicCtx {
  state: PanicState;
  dispatch: (e: PanicEvent) => void;
  smsText: string | null;
  sendCancellationNote: () => Promise<void>;
  noteStatus: "idle" | "sending" | "sent" | "failed";
  /** Location sent with the alert (for the off-campus 911 rule). */
  sentLocation: { lat: number; lng: number } | null;
}

const Ctx = createContext<PanicCtx | null>(null);
export function usePanic(): PanicCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error("usePanic outside PanicProvider");
  return c;
}

export function PanicProvider({ user, children }: { user: User; children: React.ReactNode }) {
  const { device, now } = useSim();
  const [state, setState] = useState<PanicState>(() => initialPanicState());
  const stateRef = useRef(state);
  const [smsText, setSmsText] = useState<string | null>(null);
  const smsAlertId = useRef<string | null>(null);
  const [noteStatus, setNoteStatus] = useState<PanicCtx["noteStatus"]>("idle");
  const [sentLocation, setSentLocation] = useState<PanicCtx["sentLocation"]>(null);
  const deviceRef = useRef(device);
  deviceRef.current = device;

  const dispatch = useCallback((e: PanicEvent) => {
    const r = panicReducer(stateRef.current, e);
    stateRef.current = r.state;
    setState(r.state);
    for (const eff of r.effects) runEffect(eff);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function locationPayload() {
    const d = deviceRef.current;
    return d
      ? { lat: d.lat, lng: d.lng, accuracy: d.accuracy, timestamp: d.at }
      : { lat: NaN, lng: NaN, accuracy: 0, timestamp: now() };
  }

  function runEffect(eff: "FIRE_ALERT" | "SEND_SMS") {
    if (eff === "FIRE_ALERT") {
      if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate?.([200, 100, 200]);
      const loc = locationPayload();
      setSentLocation({ lat: loc.lat, lng: loc.lng });
      setSmsText(null);
      setNoteStatus("idle");
      smsAlertId.current = null;
      const firedAtReal = Date.now();
      // Minimal payload: userId, role, lat/lng, accuracy, timestamp, type.
      api<{ alert: Alert }>("/api/panic", {
        body: { userId: user.id, role: user.role, ...loc, type: "PANIC", firedAtReal },
        logIfOffline: "POST /api/panic",
        timeoutMs: 10000,
      })
        .then((d) => dispatch({ type: "SEND_OK", alertId: d.alert.id, latencyMs: Date.now() - firedAtReal }))
        .catch((err) =>
          dispatch({
            type: "SEND_FAIL",
            reason: err instanceof OfflineError ? "no network" : err instanceof ApiError ? err.message : "timeout",
          }),
        );
    } else if (eff === "SEND_SMS") {
      const loc = locationPayload();
      const text = panicSmsText({ name: user.name, ...loc, time: formatTime(now(), true) });
      setSmsText(text);
      const alertId = stateRef.current.alertId;
      // SMS is a separate channel: it bypasses the simulated data-network switch.
      api<{ alertId: string | null }>("/api/sim/sms", {
        body: { alertId, text, ...loc, locationAt: loc.timestamp },
        bypassOffline: true,
      })
        .then((d) => {
          if (d.alertId) smsAlertId.current = d.alertId;
        })
        .catch(() => logEvent("SMS", "Simulated SMS gateway unreachable"));
      setTimeout(() => {
        dispatch({ type: "SMS_SENT" });
        const id = stateRef.current.alertId;
        if (id) {
          api(`/api/panic/${id}/delivery`, { body: { deliveryStatus: "NOT_CONFIRMED" } }).catch(() => {});
        }
      }, SMS_FALLBACK_DISPLAY_MS);
    }
  }

  // Timer: hold progress + ack timeout.
  useEffect(() => {
    if (state.phase !== "HOLDING" && state.phase !== "SENDING") return;
    let raf = 0;
    const loop = () => {
      dispatch({ type: "TICK", t: performance.now() });
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [state.phase, dispatch]);

  // Poll for the officer's acknowledgement. Only a server-confirmed ack changes the screen.
  useEffect(() => {
    if (state.phase !== "SENDING" && state.phase !== "SMS_FALLBACK" && state.phase !== "NOT_CONFIRMED") return;
    const id = setInterval(async () => {
      const alertId = stateRef.current.alertId ?? smsAlertId.current;
      if (!alertId) return;
      try {
        const d = await api<{ alert: Alert }>(`/api/panic/${alertId}`);
        if (d.alert.ackAt && d.alert.status !== "NEW") dispatch({ type: "ACK", ackAt: d.alert.ackAt });
      } catch {
        /* offline: keep waiting */
      }
    }, POLL_MS);
    return () => clearInterval(id);
  }, [state.phase, dispatch]);

  const sendCancellationNote = useCallback(async () => {
    const alertId = stateRef.current.alertId ?? smsAlertId.current;
    if (!alertId) return;
    setNoteStatus("sending");
    try {
      await api(`/api/panic/${alertId}/note`, { body: {}, logIfOffline: "POST cancellation note" });
      setNoteStatus("sent");
    } catch {
      setNoteStatus("failed");
    }
  }, []);

  return (
    <Ctx.Provider value={{ state, dispatch, smsText, sendCancellationNote, noteStatus, sentLocation }}>
      {children}
    </Ctx.Provider>
  );
}
