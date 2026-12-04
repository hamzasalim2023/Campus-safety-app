"use client";
/** Late-night check-in (Req 3.1.5, CCI-05, HCI-03). Does not import map or routing code. */
import { useEffect, useRef, useState } from "react";
import { CHECKIN_INTERVAL_MIN, CUTOFF, END, RESPONSE_WINDOW_S } from "@/lib/config";
import { api, ApiError, OfflineError } from "@/lib/client/api";
import { formatTime } from "@/lib/sim";
import type { CheckIn } from "@/lib/types";
import { useSim } from "../SimProvider";
import { useSync } from "../SyncProvider";

function hhmmLabel(hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number);
  const d = new Date(2000, 0, 1, h, m);
  return formatTime(d.getTime());
}

const OUTCOME: Record<NonNullable<CheckIn["outcome"]>, { label: string; cls: string }> = {
  CONFIRMED: { label: "Confirmed", cls: "bg-ok-50 text-ok-700" },
  MISSED: { label: "Missed, escalated", cls: "bg-caution-50 text-caution-600" },
  CANCELLED_SAFE_ZONE: { label: "Cancelled: back in safe zone", cls: "bg-navy-100 text-navy-800" },
};

type SaveState =
  | { kind: "idle" }
  | { kind: "saving" }
  | { kind: "retrying"; reason: string }
  | { kind: "confirmed"; at: number; id: string }
  | { kind: "error"; message: string };

export default function CheckInTab() {
  const { now } = useSim();
  const { checkin, refresh } = useSync();
  const [save, setSave] = useState<SaveState>({ kind: "idle" });
  const retryRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Reset the save message when a new prompt opens.
  const activeId = checkin?.active?.id ?? null;
  useEffect(() => {
    if (activeId) setSave((s) => (s.kind === "confirmed" && s.id !== activeId ? { kind: "idle" } : s));
  }, [activeId]);
  useEffect(() => () => void (retryRef.current && clearTimeout(retryRef.current)), []);

  async function confirmSafe(id: string) {
    setSave({ kind: "saving" });
    try {
      const r = await api<{ checkIn: CheckIn }>("/api/checkin/respond", {
        body: { checkInId: id },
        logIfOffline: "POST /api/checkin/respond (I'M SAFE)",
      });
      // Only show "Confirmed" once the server has recorded it.
      setSave({ kind: "confirmed", at: r.checkIn.respondedAt!, id });
      void refresh();
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        setSave({ kind: "error", message: e.message });
        return;
      }
      const reason = e instanceof OfflineError ? "No network" : "Server not reachable";
      setSave({ kind: "retrying", reason });
      retryRef.current = setTimeout(() => confirmSafe(id), 2000);
    }
  }

  if (!checkin) {
    return <div className="flex flex-1 items-center justify-center text-sm text-navy-700">Loading check-in status…</div>;
  }

  const inside = checkin.zone === "INSIDE";
  const active = checkin.active;
  const remainingS = active ? Math.max(0, Math.ceil((active.deadline - now()) / 1000)) : 0;
  const mm = String(Math.floor(remainingS / 60)).padStart(2, "0");
  const ss = String(remainingS % 60).padStart(2, "0");
  const lastMissed = checkin.history.find((h) => h.outcome === "MISSED");

  return (
    <div className="flex flex-1 flex-col gap-3 overflow-y-auto p-4 pb-36">
      <h2 className="text-xl font-bold">Late-night check-in</h2>

      <section
        aria-label="Safe zone status"
        className={`rounded-2xl p-4 ${inside ? "bg-ok-50 text-ok-700" : "bg-caution-50 text-caution-600"}`}
      >
        <p className="text-xs font-semibold tracking-wider">SAFE ZONE STATUS</p>
        <p className="mt-1 text-2xl font-black">{inside ? "INSIDE SAFE ZONE" : "OUTSIDE SAFE ZONE"}</p>
        {checkin.gpsLost && checkin.last && (
          <p className="mt-1 text-xs">GPS lost. Using last known location from {formatTime(checkin.last.at)}.</p>
        )}
      </section>

      {active ? (
        <section aria-label="Check-in prompt" className="rounded-2xl border-2 border-navy-900 bg-white p-5 text-center shadow-md">
          <p className="text-lg font-bold">Are you safe?</p>
          <p className="mt-3 font-mono text-5xl font-black tabular-nums" aria-live="polite">
            {mm}:{ss}
          </p>
          <p className="text-sm font-semibold text-navy-700">Time left to confirm</p>
          <button
            onClick={() => confirmSafe(active.id)}
            disabled={save.kind === "saving" || save.kind === "retrying"}
            aria-label="I'm safe. Confirm check-in."
            className="mt-4 min-h-[72px] w-full rounded-2xl bg-ok-700 text-2xl font-black tracking-wide text-white shadow disabled:opacity-70"
          >
            {save.kind === "saving" ? "Saving…" : "I'M SAFE"}
          </button>
          {save.kind === "retrying" && (
            <p role="alert" className="mt-3 rounded-lg bg-caution-50 p-2 text-sm font-semibold text-caution-600">
              Not saved: {save.reason}. Retrying… Your contact will be told if this is not saved in time.
            </p>
          )}
          {save.kind === "error" && (
            <p role="alert" className="mt-3 rounded-lg bg-caution-50 p-2 text-sm text-caution-600">{save.message}</p>
          )}
          <p className="mt-3 text-xs text-navy-700">
            If you do not answer, your emergency contact and Campus Security get your last location.
          </p>
        </section>
      ) : (
        save.kind === "confirmed" && (
          <p role="status" className="rounded-2xl bg-ok-50 p-4 text-center text-lg font-bold text-ok-700">
            Confirmed at {formatTime(save.at)}
          </p>
        )
      )}
      {!active && save.kind === "error" && (
        <p role="alert" className="rounded-2xl bg-caution-50 p-3 text-sm text-caution-600">{save.message}</p>
      )}

      <section className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold text-navy-700">Check-ins active</p>
          <p className="mt-1 font-bold">
            After {hhmmLabel(CUTOFF)}
          </p>
          <p className="text-xs text-navy-700">until {hhmmLabel(END)}</p>
          <p className={`mt-2 text-xs font-semibold ${checkin.inWindow ? "text-caution-600" : "text-navy-700"}`}>
            {checkin.inWindow ? "Active now" : "Not active yet"}
          </p>
        </div>
        <div className="rounded-2xl bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold text-navy-700">Next check-in due</p>
          <p className="mt-1 text-xl font-bold">
            {active ? "Now" : checkin.nextDueAt ? formatTime(checkin.nextDueAt) : "–"}
          </p>
          <p className="text-xs text-navy-700">Every {CHECKIN_INTERVAL_MIN} min · {RESPONSE_WINDOW_S / 60} min to answer</p>
        </div>
      </section>

      {!checkin.eligible && !active && (
        <p className="rounded-2xl bg-white p-3 text-sm text-navy-700 shadow-sm">
          No check-ins right now: {checkin.reasons.join(" · ")}.
        </p>
      )}
      {lastMissed && (
        <p className="rounded-2xl bg-caution-50 p-3 text-sm text-caution-600">
          Missed check-in at {formatTime(lastMissed.deadline)}. Your emergency contact and Campus Security were notified.
        </p>
      )}

      <section>
        <h3 className="mb-2 text-sm font-bold text-navy-700">Recent check-ins</h3>
        {checkin.history.length === 0 ? (
          <p className="text-sm text-navy-700">None yet tonight.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {checkin.history.map((h) => (
              <li key={h.id} className="flex items-center justify-between rounded-xl bg-white px-3 py-2 text-sm shadow-sm">
                <span>
                  {formatTime(h.promptedAt)}
                  {h.respondedAt ? ` → ${formatTime(h.respondedAt)}` : ""}
                </span>
                {h.outcome ? (
                  <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${OUTCOME[h.outcome].cls}`}>
                    {OUTCOME[h.outcome].label}
                  </span>
                ) : (
                  <span className="rounded-full bg-navy-900 px-2 py-0.5 text-xs font-semibold text-white">Waiting</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
