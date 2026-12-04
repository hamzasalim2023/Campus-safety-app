"use client";
import { useEffect, useRef, useState } from "react";
import { holdProgress } from "@/lib/panic/machine";
import { usePanic } from "./PanicProvider";

const R = 44;
const C = 2 * Math.PI * R;

/** Press-and-hold panic button with a 3-second progress ring. No upper limit on hold length. */
export function PanicButton() {
  const { state, dispatch } = usePanic();
  const [progress, setProgress] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const holding = state.phase === "HOLDING";
  const lastMsg = useRef<string | undefined>(undefined);

  // Ring animation.
  useEffect(() => {
    if (!holding) {
      setProgress(0);
      return;
    }
    let raf = 0;
    const loop = () => {
      setProgress(holdProgress(state, performance.now()));
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [holding, state]);

  // "Cancelled, no alert sent" toast.
  useEffect(() => {
    if (state.phase === "IDLE" && state.message && state.message !== lastMsg.current) {
      setToast(state.message);
      const id = setTimeout(() => setToast(null), 2500);
      lastMsg.current = state.message;
      return () => clearTimeout(id);
    }
    lastMsg.current = state.message;
  }, [state.phase, state.message]);

  const press = () => dispatch({ type: "PRESS", t: performance.now() });
  const release = () => dispatch({ type: "RELEASE", t: performance.now() });
  const secondsLeft = Math.max(0, Math.ceil((1 - progress) * (state.holdMs / 1000)));
  const disabled = state.phase !== "IDLE" && state.phase !== "HOLDING";

  return (
    <div className="pointer-events-none absolute bottom-[92px] right-4 z-30 flex flex-col items-end gap-2">
      {(holding || toast) && (
        <div
          role="status"
          aria-live="assertive"
          className="pointer-events-none rounded-xl bg-navy-900 px-3 py-2 text-sm font-semibold text-white shadow-lg"
        >
          {holding ? `Keep holding… ${secondsLeft}s` : toast}
        </div>
      )}
      <button
        type="button"
        aria-label="Panic button. Press and hold for 3 seconds to alert Campus Security."
        disabled={disabled}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          press();
        }}
        onPointerUp={release}
        onPointerCancel={release}
        onKeyDown={(e) => {
          if ((e.key === " " || e.key === "Enter") && !e.repeat) {
            e.preventDefault();
            press();
          }
        }}
        onKeyUp={(e) => {
          if (e.key === " " || e.key === "Enter") release();
        }}
        onContextMenu={(e) => e.preventDefault()}
        className={`pointer-events-auto relative flex h-[104px] w-[104px] touch-none select-none flex-col items-center justify-center rounded-full bg-alarm-600 text-white shadow-[0_8px_24px_rgba(200,30,30,0.45)] transition active:scale-95 disabled:opacity-50 ${
          holding ? "scale-105" : ""
        }`}
      >
        <svg className="absolute inset-0 -rotate-90" viewBox="0 0 104 104" aria-hidden>
          <circle cx="52" cy="52" r={R} fill="none" stroke="rgba(255,255,255,0.25)" strokeWidth="6" />
          <circle
            cx="52"
            cy="52"
            r={R}
            fill="none"
            stroke="white"
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={C}
            strokeDashoffset={C * (1 - progress)}
          />
        </svg>
        <span className="text-lg font-black leading-none tracking-wide">SOS</span>
        <span className="mt-1 text-[11px] font-semibold leading-tight">Hold 3 sec</span>
      </button>
    </div>
  );
}
