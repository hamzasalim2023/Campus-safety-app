"use client";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { DemoPanel } from "@/components/DemoPanel";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { BellIcon, CheckIcon, MapIcon, PhoneIcon, PinIcon } from "@/components/icons";
import { LocationPermission, hasLocationDecision } from "@/components/LocationPermission";
import { PanicButton } from "@/components/panic/PanicButton";
import { PanicOverlay } from "@/components/panic/PanicOverlay";
import { PanicProvider } from "@/components/panic/PanicProvider";
import { PhoneFrame } from "@/components/PhoneFrame";
import { SimProvider, useSim } from "@/components/SimProvider";
import { Stage } from "@/components/Stage";
import { SyncProvider, useSync } from "@/components/SyncProvider";
import AlertsTab from "@/components/tabs/AlertsTab";
import CheckInTab from "@/components/tabs/CheckInTab";
import ResourcesTab, { primeResourceCache } from "@/components/tabs/ResourcesTab";
import { api, ApiError, getToken, logEvent, setToken } from "@/lib/client/api";
import { ROLE_LABEL } from "@/lib/seed";
import { formatTime } from "@/lib/sim";
import type { User } from "@/lib/types";

// Map is loaded separately and wrapped in an error boundary: if it fails, panic still works.
const MapTab = dynamic(() => import("@/components/tabs/MapTab"), {
  ssr: false,
  loading: () => <div className="flex flex-1 items-center justify-center text-sm text-navy-700">Loading map…</div>,
});

export type Tab = "map" | "checkin" | "alerts" | "resources";

const TABS: { id: Tab; label: string; Icon: typeof MapIcon }[] = [
  { id: "map", label: "Map", Icon: MapIcon },
  { id: "checkin", label: "Check-In", Icon: CheckIcon },
  { id: "alerts", label: "Alerts", Icon: BellIcon },
  { id: "resources", label: "Resources", Icon: PhoneIcon },
];

export default function StudentAppPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [needsPermission, setNeedsPermission] = useState(false);

  const signOut = useCallback(() => {
    setToken(null);
    router.replace("/");
  }, [router]);

  useEffect(() => {
    if (!getToken()) return void router.replace("/");
    api<{ user: User }>("/api/auth/me", { bypassOffline: true })
      .then(({ user }) => {
        if (user.role === "OFFICER") return void router.replace("/officer");
        setUser(user);
        setNeedsPermission(!hasLocationDecision(user.id));
      })
      .catch((e) => {
        if (e instanceof ApiError && e.status === 401) signOut();
      });
  }, [router, signOut]);

  return (
    <SimProvider>
      <Stage side={user ? <DemoPanel user={user} /> : null}>
        <PhoneFrame>
          {!user ? (
            <div className="flex flex-1 items-center justify-center text-sm text-navy-700">Loading…</div>
          ) : needsPermission ? (
            <LocationPermission userId={user.id} onDone={() => setNeedsPermission(false)} />
          ) : (
            <SyncProvider onUnauthorized={signOut}>
              <PanicProvider user={user}>
                <AppShell user={user} onSignOut={signOut} />
              </PanicProvider>
            </SyncProvider>
          )}
        </PhoneFrame>
      </Stage>
    </SimProvider>
  );
}

function openedKey(userId: string) {
  return `csa.openedNotices.${userId}`;
}

function AppShell({ user, onSignOut }: { user: User; onSignOut: () => void }) {
  const [tab, setTab] = useState<Tab>("map");
  const { sim, device } = useSim();
  const { checkin, notices, online } = useSync();
  const [opened, setOpened] = useState<string[]>([]);
  const [focusNotice, setFocusNotice] = useState<string | null>(null);

  // Cache emergency numbers now, while online (TC 2.17).
  useEffect(() => primeResourceCache(), []);

  useEffect(() => {
    try {
      setOpened(JSON.parse(localStorage.getItem(openedKey(user.id)) ?? "[]"));
    } catch {
      setOpened([]);
    }
  }, [user.id]);

  const markOpened = useCallback(
    (id: string) => {
      setOpened((prev) => {
        if (prev.includes(id)) return prev;
        const next = [...prev, id];
        localStorage.setItem(openedKey(user.id), JSON.stringify(next));
        return next;
      });
    },
    [user.id],
  );

  // Severity floor: unopened CRITICAL notices always show a banner. Only opening clears it.
  const unopenedCritical = notices.filter((n) => n.severity === "CRITICAL" && !opened.includes(n.id));
  const offline = sim?.networkOffline || !online;

  const zoneLabel = !device
    ? "Locating…"
    : device.stale
      ? `GPS lost · last fix ${formatTime(device.at)}`
      : checkin?.zone === "OUTSIDE"
        ? `Location: off campus`
        : "Location: IIT campus";

  return (
    <>
      <header className="shrink-0 bg-navy-900 px-4 pb-3 pt-2 text-white">
        <div className="flex items-center justify-between">
          <h1 className="text-[15px] font-black tracking-[0.14em]">IIT CAMPUS SAFETY</h1>
          <button
            onClick={onSignOut}
            className="min-h-[40px] rounded-lg px-2 text-xs text-navy-100 underline-offset-2 hover:underline"
            aria-label="Sign out"
          >
            Sign out
          </button>
        </div>
        <div className="mt-1 flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${
              device?.stale ? "bg-caution-50 text-caution-600" : "bg-navy-800 text-white"
            }`}
            aria-label={zoneLabel}
          >
            <PinIcon /> {zoneLabel}
          </span>
          <span className="truncate text-xs text-navy-100">{ROLE_LABEL[user.role]}</span>
        </div>
      </header>

      {/* Banners */}
      <div className="shrink-0">
        {unopenedCritical.map((n) => (
          <button
            key={n.id}
            onClick={() => {
              setTab("alerts");
              setFocusNotice(n.id);
              markOpened(n.id);
            }}
            className="flex min-h-[52px] w-full items-center gap-3 bg-alarm-600 px-4 py-2 text-left text-white"
            aria-label={`Critical alert: ${n.title}. Tap to open.`}
          >
            <span className="rounded bg-white px-1.5 py-0.5 text-[11px] font-black text-alarm-700">CRITICAL</span>
            <span className="flex-1 text-sm font-semibold leading-tight">{n.title}</span>
            <span className="text-xs underline">Open</span>
          </button>
        ))}
        {checkin?.active && tab !== "checkin" && (
          <button
            onClick={() => setTab("checkin")}
            className="flex min-h-[52px] w-full items-center justify-between bg-navy-700 px-4 py-2 text-left text-white"
            aria-label="Check-in due. Tap to confirm you are safe."
          >
            <span className="text-sm font-semibold">Check-in: are you safe?</span>
            <span className="rounded-lg bg-white px-3 py-1 text-xs font-bold text-navy-900">Open</span>
          </button>
        )}
        {offline && (
          <p role="status" className="bg-caution-50 px-4 py-2 text-xs font-semibold text-caution-600">
            No network. Core contact numbers available offline. Panic will use SMS backup.
          </p>
        )}
        {sim?.lowBattery && (
          <p role="status" className="bg-caution-50 px-4 py-2 text-xs font-semibold text-caution-600">
            Low battery mode: fewer updates. Panic button still works.
          </p>
        )}
      </div>

      <main className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
        {tab === "map" && (
          <ErrorBoundary
            onError={(e) => logEvent("SYSTEM", `Map crashed: ${e.message}. Panic and check-in unaffected.`)}
            fallback={(_e, reset) => (
              <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
                <p className="text-lg font-bold">Map unavailable</p>
                <p className="text-sm text-navy-700">The map had a problem. The panic button and check-in still work.</p>
                <button onClick={reset} className="min-h-[48px] rounded-xl bg-navy-900 px-5 font-semibold text-white">
                  Try again
                </button>
              </div>
            )}
          >
            <MapTab user={user} />
          </ErrorBoundary>
        )}
        {tab === "checkin" && <CheckInTab />}
        {tab === "alerts" && <AlertsTab notices={notices} opened={opened} markOpened={markOpened} focusId={focusNotice} />}
        {tab === "resources" && <ResourcesTab user={user} />}

        {tab !== "alerts" && <PanicButton />}
      </main>

      <nav className="shrink-0 border-t border-navy-100 bg-white pb-5" aria-label="Main">
        <ul className="grid grid-cols-4">
          {TABS.map(({ id, label, Icon }) => {
            const active = tab === id;
            const badge = id === "alerts" ? notices.filter((n) => !opened.includes(n.id)).length : id === "checkin" && checkin?.active ? 1 : 0;
            return (
              <li key={id}>
                <button
                  onClick={() => setTab(id)}
                  aria-current={active ? "page" : undefined}
                  aria-label={label}
                  className={`relative flex min-h-[60px] w-full flex-col items-center justify-center gap-0.5 text-xs font-semibold ${
                    active ? "text-navy-900" : "text-navy-700/70"
                  }`}
                >
                  {active && <span className="absolute top-0 h-1 w-10 rounded-b bg-navy-900" aria-hidden />}
                  <Icon />
                  {label}
                  {badge > 0 && (
                    <span className="absolute right-6 top-2 min-w-[18px] rounded-full bg-navy-900 px-1 text-[10px] text-white">
                      {badge}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      <PanicOverlay />
    </>
  );
}
