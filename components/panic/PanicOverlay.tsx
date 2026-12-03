"use client";
import { pointInPolygon } from "@/lib/geo";
import { IIT_SAFE_ZONE } from "@/lib/places";
import { RESOURCES } from "@/lib/resources";
import { formatTime } from "@/lib/sim";
import { usePanic } from "./PanicProvider";

const IIT_PS = RESOURCES.find((r) => r.id === "iit-ps")!;

function CallButton({ label, phone, primary }: { label: string; phone: string; primary?: boolean }) {
  return (
    <a
      href={`tel:${phone.replace(/[^0-9+]/g, "")}`}
      aria-label={`${label}, ${phone}`}
      className={`flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl px-4 text-lg font-bold ${
        primary ? "bg-alarm-600 text-white" : "border-2 border-navy-900 bg-white text-navy-900"
      }`}
    >
      <span aria-hidden>📞</span> {label}
    </a>
  );
}

/** Full-screen status after the alert fires. Never shows success before the server confirms. */
export function PanicOverlay() {
  const { state, dispatch, smsText, sendCancellationNote, noteStatus, sentLocation } = usePanic();
  if (state.phase === "IDLE" || state.phase === "HOLDING") return null;

  const offCampus = sentLocation ? !pointInPolygon(sentLocation, IIT_SAFE_ZONE.polygon) : false;
  const acked = state.phase === "ACKNOWLEDGED";
  const notConfirmed = state.phase === "NOT_CONFIRMED";

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="panic-title"
      className="absolute inset-0 z-50 flex flex-col overflow-y-auto bg-white"
    >
      <div className={`px-6 pb-6 pt-8 text-white ${acked ? "bg-ok-700" : notConfirmed ? "bg-alarm-700" : "bg-navy-900"}`}>
        <p className="text-xs font-semibold tracking-[0.2em] opacity-80">PANIC ALERT</p>
        <h2 id="panic-title" className="mt-2 text-2xl font-bold leading-tight" aria-live="assertive">
          {state.phase === "SENDING" && "Sending to Campus Security..."}
          {state.phase === "SMS_FALLBACK" && "Sending SMS backup..."}
          {notConfirmed && "Not confirmed. Call Campus Security now"}
          {acked && `Campus Security received your alert at ${formatTime(state.ackAt!, true)}`}
        </h2>
        {state.phase === "SENDING" && (
          <div className="haptic mt-4 flex items-center gap-3">
            <span className="h-5 w-5 animate-spin rounded-full border-[3px] border-white/30 border-t-white" aria-hidden />
            <span className="text-sm">{state.message}</span>
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-4 p-5">
        {/* Delivery status line: sending / delivered / not confirmed */}
        <dl className="grid grid-cols-2 gap-2 rounded-2xl bg-navy-50 p-4 text-sm">
          <dt className="text-navy-700">App delivery</dt>
          <dd className="text-right font-semibold">
            {state.delivered ? "Delivered to server" : state.phase === "SENDING" ? "Sending..." : "Not delivered"}
          </dd>
          <dt className="text-navy-700">Delivery time</dt>
          <dd className="text-right font-semibold">{state.latencyMs !== undefined ? `${state.latencyMs} ms` : "–"}</dd>
          <dt className="text-navy-700">Officer confirmed</dt>
          <dd className={`text-right font-semibold ${acked ? "text-ok-700" : ""}`}>{acked ? "Yes" : "Not yet"}</dd>
          {state.alertId && (
            <>
              <dt className="text-navy-700">Alert ID</dt>
              <dd className="text-right font-mono">{state.alertId}</dd>
            </>
          )}
        </dl>

        {smsText && (
          <div aria-label="Text message sent" className="rounded-2xl border border-navy-100 p-4">
            <p className="text-xs font-semibold text-navy-700">SMS backup (simulated) to Campus Security</p>
            <p className="mt-2 rounded-2xl rounded-bl-sm bg-navy-100 p-3 text-sm leading-snug">{smsText}</p>
          </div>
        )}

        {(notConfirmed || state.phase === "SMS_FALLBACK") && <CallButton label="Call Campus Security" phone={IIT_PS.phone!} primary />}

        {offCampus && (
          <div className="rounded-2xl border-2 border-alarm-600 p-4">
            <p className="mb-3 text-sm font-semibold">
              You are off campus. Chicago police may be closer than Campus Security.
            </p>
            <CallButton label="Call 911" phone="911" primary={!notConfirmed} />
          </div>
        )}

        {acked && (
          <p className="rounded-2xl bg-ok-50 p-4 text-sm text-ok-700">
            Help is coming. If safe, stay where you are and keep your phone with you.
          </p>
        )}

        <p className="text-xs text-navy-700">Phone calls open your dialer. A call is not connected until you hear an answer.</p>

        <div className="mt-auto flex flex-col gap-2">
          {(state.alertId || smsText) && (
            <button
              type="button"
              onClick={sendCancellationNote}
              disabled={noteStatus === "sending" || noteStatus === "sent"}
              className="min-h-[48px] rounded-2xl border border-navy-700 px-4 text-sm font-semibold text-navy-900 disabled:opacity-60"
            >
              {noteStatus === "sent"
                ? "Note sent: officer told this may be a false alarm"
                : noteStatus === "failed"
                  ? "Note not sent. Tap to retry"
                  : "Send cancellation note (false alarm)"}
            </button>
          )}
          {(acked || notConfirmed) && (
            <button
              type="button"
              onClick={() => dispatch({ type: "RESET" })}
              className="min-h-[48px] rounded-2xl bg-navy-900 px-4 font-semibold text-white"
            >
              Close
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
