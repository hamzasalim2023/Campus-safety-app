"use client";
/**
 * Campus notices (Section 4.5, TC 2.16). CRITICAL is pinned to the top and is never hidden by
 * user dismissals (severity floor). Adaptive learning is not implemented.
 */
import { useEffect, useState } from "react";
import { formatTime } from "@/lib/sim";
import type { CampusNotice, Severity } from "@/lib/types";

const ORDER: Record<Severity, number> = { CRITICAL: 0, WARNING: 1, ADVISORY: 2 };
const STYLE: Record<Severity, { badge: string; card: string }> = {
  CRITICAL: { badge: "bg-alarm-600 text-white", card: "border-alarm-600 border-2" },
  WARNING: { badge: "bg-caution-600 text-white", card: "border-caution-600/40 border" },
  ADVISORY: { badge: "bg-navy-100 text-navy-900", card: "border-navy-100 border" },
};

export default function AlertsTab({
  notices,
  opened,
  markOpened,
  focusId,
}: {
  notices: CampusNotice[];
  opened: string[];
  markOpened: (id: string) => void;
  focusId: string | null;
}) {
  const [expanded, setExpanded] = useState<string | null>(focusId);
  useEffect(() => setExpanded(focusId), [focusId]);

  const sorted = [...notices].sort((a, b) => ORDER[a.severity] - ORDER[b.severity] || b.createdAt - a.createdAt);

  return (
    <div className="flex flex-1 flex-col gap-3 overflow-y-auto p-4 pb-8">
      <h2 className="text-xl font-bold">Campus alerts</h2>
      {sorted.length === 0 && <p className="text-sm text-navy-700">No alerts right now.</p>}
      <ul className="flex flex-col gap-3">
        {sorted.map((n) => {
          const isOpen = expanded === n.id;
          const unread = !opened.includes(n.id);
          return (
            <li key={n.id} className={`rounded-2xl bg-white shadow-sm ${STYLE[n.severity].card}`}>
              <button
                onClick={() => {
                  setExpanded(isOpen ? null : n.id);
                  markOpened(n.id);
                }}
                aria-expanded={isOpen}
                className="flex min-h-[56px] w-full flex-col gap-1 p-4 text-left"
              >
                <span className="flex items-center gap-2">
                  <span className={`rounded px-1.5 py-0.5 text-[11px] font-black ${STYLE[n.severity].badge}`}>{n.severity}</span>
                  {n.severity === "CRITICAL" && <span className="text-[11px] font-semibold text-alarm-700">Pinned</span>}
                  {unread && <span className="ml-auto h-2.5 w-2.5 rounded-full bg-navy-900" aria-label="Unread" />}
                </span>
                <span className="font-semibold leading-snug">{n.title}</span>
                <span className="text-xs text-navy-700">
                  {formatTime(n.createdAt)} · {n.createdBy}
                </span>
                {isOpen && <span className="mt-2 text-[15px] leading-snug">{n.body}</span>}
              </button>
            </li>
          );
        })}
      </ul>
      <p className="text-xs text-navy-700">Critical alerts always show, even if you have turned off other alerts.</p>
    </div>
  );
}
