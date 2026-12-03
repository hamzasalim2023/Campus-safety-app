"use client";
/** Student heartbeat: sends the simulated GPS fix and receives check-in status and notices every second. */
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { POLL_MS } from "@/lib/config";
import { api, ApiError } from "@/lib/client/api";
import type { CheckinStatus } from "@/lib/server/views";
import type { CampusNotice } from "@/lib/types";
import { useSim } from "./SimProvider";

interface SyncCtx {
  checkin: CheckinStatus | null;
  notices: CampusNotice[];
  online: boolean;
  /** Real ms of the last successful sync. */
  lastSync: number | null;
  refresh: () => Promise<void>;
}

const Ctx = createContext<SyncCtx | null>(null);
export function useSync(): SyncCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error("useSync outside SyncProvider");
  return c;
}

export function SyncProvider({ children, onUnauthorized }: { children: React.ReactNode; onUnauthorized: () => void }) {
  const { device, sim } = useSim();
  const [checkin, setCheckin] = useState<CheckinStatus | null>(null);
  const [notices, setNotices] = useState<CampusNotice[]>([]);
  const [online, setOnline] = useState(true);
  const [lastSync, setLastSync] = useState<number | null>(null);
  const deviceRef = useRef(device);
  deviceRef.current = device;
  const movingRef = useRef(sim?.moving ?? false);
  movingRef.current = Boolean(sim?.moving || sim?.walking);

  const refresh = useCallback(async () => {
    const d = deviceRef.current;
    try {
      const r = await api<{ checkin: CheckinStatus; notices: CampusNotice[] }>("/api/sync", {
        body: d
          ? { lat: d.lat, lng: d.lng, accuracy: d.accuracy, moving: movingRef.current, gpsLost: d.stale, fixAt: d.at }
          : {},
      });
      setCheckin(r.checkin);
      setNotices(r.notices);
      setOnline(true);
      setLastSync(Date.now());
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) onUnauthorized();
      setOnline(false);
    }
  }, [onUnauthorized]);

  useEffect(() => {
    void refresh();
    const id = setInterval(refresh, sim?.lowBattery ? POLL_MS * 3 : POLL_MS);
    return () => clearInterval(id);
  }, [refresh, sim?.lowBattery]);

  return <Ctx.Provider value={{ checkin, notices, online, lastSync, refresh }}>{children}</Ctx.Provider>;
}
