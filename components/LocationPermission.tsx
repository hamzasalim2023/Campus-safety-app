"use client";
/**
 * Amendment 2.3: ask for location on first sign-in, with a clear reason, so no permission
 * prompt can appear during an emergency.
 */
import { useState } from "react";
import { logEvent } from "@/lib/client/api";
import { PinIcon } from "./icons";

const key = (userId: string) => `csa.locationPermission.${userId}`;

export function hasLocationDecision(userId: string): boolean {
  return typeof window !== "undefined" && localStorage.getItem(key(userId)) !== null;
}

export function LocationPermission({ userId, onDone }: { userId: string; onDone: () => void }) {
  const [busy, setBusy] = useState(false);

  function decide(result: "granted" | "denied") {
    localStorage.setItem(key(userId), result);
    logEvent("SYSTEM", `Location permission ${result} at first sign-in`);
    onDone();
  }

  function allow() {
    setBusy(true);
    if (!("geolocation" in navigator)) return decide("granted");
    // Ask the browser now. The prototype uses simulated GPS either way.
    navigator.geolocation.getCurrentPosition(
      () => decide("granted"),
      (err) => decide(err.code === err.PERMISSION_DENIED ? "denied" : "granted"),
      { timeout: 8000 },
    );
  }

  return (
    <div className="flex flex-1 flex-col bg-white">
      <div className="bg-navy-900 px-6 pb-10 pt-8 text-white">
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/10">
          <PinIcon className="h-8 w-8" />
        </span>
        <h2 className="mt-4 text-2xl font-bold leading-tight">Allow location so help can find you</h2>
      </div>
      <div className="flex flex-1 flex-col gap-4 p-6">
        <ul className="flex flex-col gap-3 text-[15px] leading-snug">
          <li className="rounded-xl bg-navy-50 p-3">
            <b>Panic alert:</b> sends your location to Campus Security.
          </li>
          <li className="rounded-xl bg-navy-50 p-3">
            <b>Late-night check-ins:</b> knows when you leave campus after 11:30 PM.
          </li>
          <li className="rounded-xl bg-navy-50 p-3">
            <b>Routes:</b> shows where you are on the map.
          </li>
        </ul>
        <p className="text-sm text-navy-700">
          We ask now so you never see a permission pop-up during an emergency. Your location is not shared with other
          students.
        </p>
        <div className="mt-auto flex flex-col gap-2">
          <button
            onClick={allow}
            disabled={busy}
            className="min-h-[56px] rounded-2xl bg-navy-900 text-lg font-bold text-white disabled:opacity-60"
          >
            {busy ? "Waiting for your browser…" : "Allow location"}
          </button>
          <button onClick={() => decide("denied")} className="min-h-[48px] rounded-2xl text-sm font-semibold text-navy-700">
            Not now (panic will send less accurate location)
          </button>
        </div>
      </div>
    </div>
  );
}
