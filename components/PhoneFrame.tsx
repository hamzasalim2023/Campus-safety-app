"use client";
import { useSim } from "./SimProvider";
import { formatTime } from "@/lib/sim";

/** Phone-shaped frame (about 390x844) so screenshots look like a phone app. */
export function PhoneFrame({ children }: { children: React.ReactNode }) {
  const { sim, now } = useSim();
  const offline = sim?.networkOffline;
  const lowBattery = sim?.lowBattery;
  return (
    <div className="relative shrink-0 rounded-[52px] bg-navy-950 p-3 shadow-2xl ring-1 ring-black/40">
      <div className="relative flex h-[844px] w-[390px] flex-col overflow-hidden rounded-[42px] bg-navy-50">
        {/* Status bar */}
        <div className="flex h-11 shrink-0 items-center justify-between bg-navy-900 px-7 text-[13px] font-semibold text-white">
          <span aria-label="Simulated time">{sim ? formatTime(now()) : "--:--"}</span>
          <span className="absolute left-1/2 top-2 h-7 w-28 -translate-x-1/2 rounded-full bg-black" aria-hidden />
          <span className="flex items-center gap-2">
            <span aria-label={offline ? "No network" : "Network connected"}>{offline ? "No signal" : "LTE"}</span>
            <span
              aria-label={lowBattery ? "Battery 8 percent" : "Battery 82 percent"}
              className={lowBattery ? "rounded bg-alarm-600 px-1 text-white" : ""}
            >
              {lowBattery ? "8%" : "82%"}
            </span>
          </span>
        </div>
        <div className="relative flex min-h-0 flex-1 flex-col">{children}</div>
      </div>
    </div>
  );
}
