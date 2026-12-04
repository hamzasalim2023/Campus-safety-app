"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { PhoneFrame } from "@/components/PhoneFrame";
import { SimProvider } from "@/components/SimProvider";
import { Stage } from "@/components/Stage";
import { api, setToken } from "@/lib/client/api";
import { ROLE_LABEL, SEED_USERS } from "@/lib/seed";
import type { Role, User } from "@/lib/types";

const ROLE_HINT: Record<Role, string> = {
  ON_CAMPUS_STUDENT: "Lives in campus housing",
  OFF_CAMPUS_STUDENT: "Lives near campus, walks home late",
  COMMUTER: "Comes by train or car",
  FACULTY: "Teaches and advises students",
  OFFICER: "Opens the Security Dashboard",
};

export default function SignInPage() {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function signIn(u: User) {
    setBusy(u.id);
    setError(null);
    try {
      const d = await api<{ token: string; user: User }>("/api/auth/signin", { body: { userId: u.id }, bypassOffline: true });
      setToken(d.token);
      router.push(d.user.role === "OFFICER" ? "/officer" : "/app");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Sign-in failed");
      setBusy(null);
    }
  }

  return (
    <SimProvider>
      <Stage>
        <PhoneFrame>
          <div className="bg-navy-900 px-6 pb-8 pt-6 text-white">
            <p className="text-xs font-semibold tracking-[0.2em] text-navy-100">ILLINOIS TECH</p>
            <h1 className="mt-1 text-2xl font-bold">IIT Campus Safety</h1>
            <p className="mt-2 text-sm text-navy-100">Choose a demo account to sign in.</p>
          </div>
          <ul className="-mt-4 flex flex-1 flex-col gap-3 overflow-y-auto px-4 pb-6">
            {SEED_USERS.map((u) => (
              <li key={u.id}>
                <button
                  onClick={() => signIn(u)}
                  disabled={busy !== null}
                  aria-label={`Sign in as ${ROLE_LABEL[u.role]}`}
                  className={`flex min-h-[64px] w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left shadow-sm transition hover:border-navy-700 disabled:opacity-60 ${
                    u.role === "OFFICER" ? "border-navy-800 bg-navy-900 text-white" : "border-navy-100 bg-white"
                  }`}
                >
                  <span
                    aria-hidden
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                      u.role === "OFFICER" ? "bg-white text-navy-900" : "bg-navy-100 text-navy-900"
                    }`}
                  >
                    {ROLE_LABEL[u.role].split(" ").map((w) => w[0]).join("").slice(0, 2)}
                  </span>
                  <span className="flex-1">
                    <span className="block font-semibold">{ROLE_LABEL[u.role]}</span>
                    <span className={`block text-sm ${u.role === "OFFICER" ? "text-navy-100" : "text-navy-700"}`}>
                      {u.name} · {ROLE_HINT[u.role]}
                    </span>
                  </span>
                  <span aria-hidden className="text-lg">{busy === u.id ? "…" : "›"}</span>
                </button>
              </li>
            ))}
          </ul>
          {error && <p role="alert" className="mx-4 mb-4 rounded-lg bg-caution-50 p-3 text-sm text-caution-600">{error}</p>}
          <p className="px-6 pb-6 text-center text-xs text-navy-700">Prototype. Demo data only. Not for real emergencies.</p>
        </PhoneFrame>
      </Stage>
    </SimProvider>
  );
}
