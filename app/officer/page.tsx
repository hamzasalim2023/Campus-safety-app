"use client";
/**
 * Security Dashboard (Req 3.1.4, CCI-04, HCI-06, TC 2.18). Desktop layout.
 * Every call goes to /api/officer/*, which checks the officer role on the server.
 */
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError, getToken, setToken } from "@/lib/client/api";
import { POLL_MS } from "@/lib/config";
import { ROLE_LABEL } from "@/lib/seed";
import type { OfficerAlertView } from "@/lib/server/views";
import { formatTime } from "@/lib/sim";
import type { Severity, User } from "@/lib/types";

const OfficerMap = dynamic(() => import("@/components/officer/OfficerMap"), {
  ssr: false,
  loading: () => <div className="flex h-full items-center justify-center text-sm text-navy-700">Loading map…</div>,
});

function ago(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${s % 60}s ago`;
  return `${Math.floor(m / 60)}h ${m % 60}m ago`;
}

const STATUS_CLS: Record<OfficerAlertView["status"], string> = {
  NEW: "bg-alarm-600 text-white",
  ACKNOWLEDGED: "bg-caution-50 text-caution-600 ring-1 ring-caution-600/40",
  RESOLVED: "bg-ok-50 text-ok-700",
};

/** Short alarm beep (Web Audio, no files). Browsers allow it after the first click on the page. */
function beep() {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "square";
    o.frequency.value = 880;
    g.gain.setValueAtTime(0.08, ctx.currentTime);
    o.connect(g).connect(ctx.destination);
    o.start();
    o.frequency.setValueAtTime(660, ctx.currentTime + 0.18);
    o.stop(ctx.currentTime + 0.4);
    o.onended = () => void ctx.close();
  } catch {
    /* no audio */
  }
}

export default function OfficerPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [alerts, setAlerts] = useState<OfficerAlertView[]>([]);
  const [simNow, setSimNow] = useState<number>(Date.now());
  const [connError, setConnError] = useState<string | null>(null);
  const [view, setView] = useState<"live" | "history">("live");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [flashIds, setFlashIds] = useState<string[]>([]);
  const [actionMsg, setActionMsg] = useState<{ text: string; error?: boolean } | null>(null);
  const seen = useRef<Set<string> | null>(null);

  const signOut = useCallback(() => {
    setToken(null);
    router.replace("/");
  }, [router]);

  useEffect(() => {
    if (!getToken()) return void router.replace("/");
    api<{ user: User }>("/api/auth/me", { bypassOffline: true })
      .then(({ user }) => {
        if (user.role !== "OFFICER") return void router.replace("/app");
        setUser(user);
      })
      .catch(() => signOut());
  }, [router, signOut]);

  const load = useCallback(async () => {
    try {
      const d = await api<{ simNow: number; alerts: OfficerAlertView[] }>("/api/officer/alerts", { bypassOffline: true });
      setAlerts(d.alerts);
      setSimNow(d.simNow);
      setConnError(null);
      // New alerts flash and play a sound (not on the first load).
      if (seen.current) {
        const fresh = d.alerts.filter((a) => !seen.current!.has(a.id) && a.status === "NEW").map((a) => a.id);
        if (fresh.length) {
          beep();
          setFlashIds((prev) => [...prev, ...fresh]);
          setTimeout(() => setFlashIds((prev) => prev.filter((id) => !fresh.includes(id))), 3500);
          setSelectedId((cur) => cur ?? fresh[0]);
        }
      }
      seen.current = new Set(d.alerts.map((a) => a.id));
    } catch (e) {
      if (e instanceof ApiError && (e.status === 401 || e.status === 403)) return signOut();
      setConnError("Connection lost. Retrying…");
    }
  }, [signOut]);

  useEffect(() => {
    if (!user) return;
    void load();
    const id = setInterval(load, POLL_MS);
    return () => clearInterval(id);
  }, [user, load]);

  async function act(id: string, action: "ack" | "resolve") {
    setActionMsg(null);
    try {
      await api(`/api/officer/alerts/${id}/${action}`, { body: {}, bypassOffline: true });
      setActionMsg({ text: action === "ack" ? `Acknowledged ${id}. The student now sees it.` : `Resolved ${id}.` });
      await load();
    } catch (e) {
      setActionMsg({ text: e instanceof Error ? e.message : "Failed", error: true });
    }
  }

  const active = alerts.filter((a) => a.status !== "RESOLVED");
  const resolved = alerts.filter((a) => a.status === "RESOLVED");
  const list = view === "live" ? active : resolved;
  const selected = alerts.find((a) => a.id === selectedId) ?? null;

  if (!user) return <div className="flex min-h-screen items-center justify-center text-sm">Checking officer access…</div>;

  return (
    <div className="flex h-screen flex-col bg-navy-50">
      <header className="flex shrink-0 items-center gap-6 bg-navy-900 px-6 py-3 text-white">
        <h1 className="text-lg font-black tracking-[0.16em]">SECURITY DASHBOARD</h1>
        <span
          className={`rounded-full px-3 py-1 text-sm font-bold ${active.length ? "bg-alarm-600" : "bg-navy-800"}`}
          aria-live="polite"
        >
          {active.length} active alert{active.length === 1 ? "" : "s"}
        </span>
        <span className="text-sm text-navy-100">Sim time {formatTime(simNow, true)}</span>
        {connError && <span className="rounded bg-caution-50 px-2 py-1 text-xs font-bold text-caution-600">{connError}</span>}
        <span className="ml-auto text-sm text-navy-100">{user.name}</span>
        <button onClick={signOut} className="min-h-[40px] rounded-lg px-3 text-sm underline-offset-2 hover:underline">
          Sign out
        </button>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-[360px_1fr_400px]">
        {/* Queue */}
        <section aria-label="Alert queue" className="flex min-h-0 flex-col border-r border-navy-100 bg-white">
          <div className="flex shrink-0 border-b border-navy-100" role="tablist">
            {(
              [
                ["live", `Live queue (${active.length})`],
                ["history", `History (${resolved.length})`],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                role="tab"
                aria-selected={view === k}
                onClick={() => setView(k)}
                className={`min-h-[48px] flex-1 text-sm font-bold ${view === k ? "border-b-4 border-navy-900" : "text-navy-700"}`}
              >
                {label}
              </button>
            ))}
          </div>
          <ul className="min-h-0 flex-1 overflow-y-auto">
            {list.length === 0 && (
              <li className="p-6 text-center text-sm text-navy-700">
                {view === "live" ? "No active alerts." : "No resolved alerts yet."}
              </li>
            )}
            {list.map((a) => (
              <li key={a.id}>
                <button
                  onClick={() => setSelectedId(a.id)}
                  aria-current={a.id === selectedId}
                  className={`flex w-full flex-col gap-1 border-b border-navy-100 p-3 text-left ${
                    flashIds.includes(a.id) ? "flash" : ""
                  } ${a.id === selectedId ? "bg-navy-50 ring-2 ring-inset ring-navy-700" : "hover:bg-navy-50"}`}
                >
                  <span className="flex items-center gap-2">
                    <span
                      className={`rounded px-1.5 py-0.5 text-[11px] font-black ${
                        a.type === "PANIC" ? "bg-alarm-600 text-white" : "bg-caution-600 text-white"
                      }`}
                    >
                      {a.type === "PANIC" ? "PANIC" : "MISSED CHECK-IN"}
                    </span>
                    <span className="font-mono text-xs">{a.id}</span>
                    <span className={`ml-auto rounded-full px-2 py-0.5 text-[11px] font-bold ${STATUS_CLS[a.status]}`}>{a.status}</span>
                  </span>
                  <span className="text-sm font-semibold">
                    {ROLE_LABEL[a.role]} · {a.userName}
                  </span>
                  <span className="flex flex-wrap gap-x-3 text-xs text-navy-700">
                    <span>{ago(simNow - a.createdAt)}</span>
                    <span>±{Math.round(a.accuracy)} m</span>
                    <span>via {a.channel}</span>
                    {a.cancellationNote && <span className="font-bold text-caution-600">Possible false alarm</span>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>

        {/* Map */}
        <section className="relative min-h-0">
          <OfficerMap alerts={alerts} selectedId={selectedId} onSelect={setSelectedId} />
          <p className="absolute bottom-3 left-3 rounded-lg bg-white/95 px-2 py-1 text-xs shadow">
            <b className="text-alarm-600">P</b> Panic · <b className="text-caution-600">C</b> Missed check-in · dashed line = safe zone
          </p>
        </section>

        {/* Detail + broadcast */}
        <section className="flex min-h-0 flex-col gap-4 overflow-y-auto border-l border-navy-100 bg-white p-4">
          {selected ? (
            <AlertDetail a={selected} simNow={simNow} onAct={act} />
          ) : (
            <p className="rounded-xl bg-navy-50 p-4 text-sm text-navy-700">Select an alert in the queue or on the map.</p>
          )}
          {actionMsg && (
            <p role="status" className={`rounded-lg p-2 text-sm font-semibold ${actionMsg.error ? "bg-caution-50 text-caution-600" : "bg-ok-50 text-ok-700"}`}>
              {actionMsg.text}
            </p>
          )}
          <BroadcastForm />
        </section>
      </div>
    </div>
  );
}

function AlertDetail({ a, simNow, onAct }: { a: OfficerAlertView; simNow: number; onAct: (id: string, action: "ack" | "resolve") => void }) {
  const active = a.status !== "RESOLVED";
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <h2 className="text-lg font-bold">{a.type === "PANIC" ? "Panic alert" : "Missed check-in"}</h2>
        <span className="font-mono text-sm text-navy-700">{a.id}</span>
        <span className={`ml-auto rounded-full px-2 py-0.5 text-xs font-bold ${STATUS_CLS[a.status]}`}>{a.status}</span>
      </div>
      <dl className="grid grid-cols-[130px_1fr] gap-x-3 gap-y-1.5 text-sm">
        <dt className="text-navy-700">Created</dt>
        <dd>
          {formatTime(a.createdAt, true)} ({ago(simNow - a.createdAt)})
        </dd>
        <dt className="text-navy-700">Last location</dt>
        <dd className="font-mono text-xs">
          {a.lat.toFixed(5)}, {a.lng.toFixed(5)}
        </dd>
        <dt className="text-navy-700">Accuracy / age</dt>
        <dd>
          ±{Math.round(a.accuracy)} m · fix {ago(simNow - a.locationAt)}
        </dd>
        <dt className="text-navy-700">User role</dt>
        <dd>{ROLE_LABEL[a.role]}</dd>
        <dt className="text-navy-700">Delivery</dt>
        <dd>
          {a.deliveryStatus} via {a.channel}
          {a.latencyMs !== undefined && ` · ${a.latencyMs} ms`}
        </dd>
        {a.ackAt && (
          <>
            <dt className="text-navy-700">Acknowledged</dt>
            <dd>{formatTime(a.ackAt, true)}</dd>
          </>
        )}
        {a.resolvedAt && (
          <>
            <dt className="text-navy-700">Resolved</dt>
            <dd>{formatTime(a.resolvedAt, true)}</dd>
          </>
        )}
      </dl>
      {a.cancellationNote && (
        <p className="rounded-lg bg-caution-50 p-2 text-sm font-semibold text-caution-600">Student note: {a.cancellationNote}</p>
      )}
      {active && a.contact ? (
        <div className="rounded-xl bg-navy-50 p-3 text-sm">
          <p className="text-xs font-bold tracking-wider text-navy-700">CONTACT (shown while active only)</p>
          <p className="mt-1">
            <b>{a.userName}</b> ·{" "}
            <a className="underline" href={`tel:${a.contact.phone}`}>
              {a.contact.phone}
            </a>
          </p>
          <p>Emergency contact: {a.contact.emergencyContact}</p>
        </div>
      ) : (
        <p className="rounded-xl bg-navy-50 p-3 text-xs text-navy-700">Contact details hidden after resolve (data minimization).</p>
      )}
      {active && (
        <div className="flex gap-2">
          <button
            onClick={() => onAct(a.id, "ack")}
            disabled={a.status !== "NEW"}
            className="min-h-[48px] flex-1 rounded-xl bg-navy-900 font-bold text-white disabled:opacity-40"
          >
            Acknowledge
          </button>
          <button
            onClick={() => onAct(a.id, "resolve")}
            className="min-h-[48px] flex-1 rounded-xl border-2 border-navy-900 font-bold text-navy-900"
          >
            Mark Resolved
          </button>
        </div>
      )}
    </div>
  );
}

function BroadcastForm() {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [severity, setSeverity] = useState<Severity>("WARNING");
  const [status, setStatus] = useState<{ text: string; error?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  async function send() {
    setBusy(true);
    setStatus(null);
    try {
      await api("/api/officer/notices", { body: { title, body, severity }, bypassOffline: true });
      setStatus({ text: `Sent ${severity} alert to all student apps.` });
      setTitle("");
      setBody("");
    } catch (e) {
      setStatus({ text: e instanceof Error ? e.message : "Not sent", error: true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className="mt-auto flex flex-col gap-2 rounded-2xl border border-navy-100 p-4"
      onSubmit={(e) => {
        e.preventDefault();
        void send();
      }}
    >
      <h2 className="font-bold">Send Campus Alert</h2>
      <label className="flex flex-col gap-1 text-xs font-semibold text-navy-700">
        Title
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={80}
          className="min-h-[44px] rounded-lg border border-navy-100 px-3 text-sm font-normal text-navy-900"
          placeholder="e.g. Police activity near 35th & State"
        />
      </label>
      <label className="flex flex-col gap-1 text-xs font-semibold text-navy-700">
        Message
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={3}
          maxLength={400}
          className="rounded-lg border border-navy-100 px-3 py-2 text-sm font-normal text-navy-900"
          placeholder="Short and clear. Say what to do."
        />
      </label>
      <fieldset className="flex gap-2 text-sm">
        <legend className="mb-1 text-xs font-semibold text-navy-700">Severity</legend>
        {(["CRITICAL", "WARNING", "ADVISORY"] as Severity[]).map((s) => (
          <label
            key={s}
            className={`flex min-h-[40px] flex-1 cursor-pointer items-center justify-center rounded-lg border text-xs font-bold ${
              severity === s
                ? s === "CRITICAL"
                  ? "border-alarm-600 bg-alarm-600 text-white"
                  : "border-navy-900 bg-navy-900 text-white"
                : "border-navy-100"
            }`}
          >
            <input type="radio" name="severity" value={s} checked={severity === s} onChange={() => setSeverity(s)} className="sr-only" />
            {s}
          </label>
        ))}
      </fieldset>
      <button
        type="submit"
        disabled={busy || !title.trim() || !body.trim()}
        className="min-h-[48px] rounded-xl bg-navy-900 font-bold text-white disabled:opacity-40"
      >
        {busy ? "Sending…" : "Broadcast to all students"}
      </button>
      {status && (
        <p role="status" className={`text-sm font-semibold ${status.error ? "text-caution-600" : "text-ok-700"}`}>
          {status.text}
        </p>
      )}
    </form>
  );
}
