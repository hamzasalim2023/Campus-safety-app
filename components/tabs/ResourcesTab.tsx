"use client";
/**
 * Emergency resources (Req 3.1.3, HCI-04, TC 2.17). Numbers are cached in localStorage so the
 * core list still works with no network. Also: emergency contact management and role content.
 * Does not import map or routing code.
 */
import { useCallback, useEffect, useState } from "react";
import { api, ApiError, OfflineError } from "@/lib/client/api";
import { COMMUTER_CARDS } from "@/lib/places";
import { loadResources, type LoadedResources, type Resource } from "@/lib/resources";
import type { EmergencyContact, User } from "@/lib/types";
import { PhoneIcon } from "../icons";
import { useSim } from "../SimProvider";

type Draft = { id?: string; name: string; phone: string; relationship: string };
const EMPTY: Draft = { name: "", phone: "", relationship: "" };

function fetchResources() {
  return api<{ resources: Resource[] }>("/api/resources", { logIfOffline: "GET /api/resources" }).then((d) => d.resources);
}

/** Called once at app start so the offline copy exists before it is ever needed. */
export function primeResourceCache(): void {
  void loadResources(fetchResources, window.localStorage);
}

export default function ResourcesTab({ user }: { user: User }) {
  const { sim } = useSim();
  const offline = sim?.networkOffline ?? false;
  const [loaded, setLoaded] = useState<LoadedResources | null>(null);
  const [openInfo, setOpenInfo] = useState<string | null>(null);

  const [contacts, setContacts] = useState<EmergencyContact[] | null>(null);
  const [contactsError, setContactsError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    void loadResources(fetchResources, window.localStorage).then(setLoaded);
  }, [offline]);

  const loadContacts = useCallback(async () => {
    try {
      const d = await api<{ contacts: EmergencyContact[] }>("/api/contacts");
      setContacts(d.contacts);
      localStorage.setItem(`csa.contacts.${user.id}`, JSON.stringify(d.contacts));
      setContactsError(null);
    } catch {
      const cached = localStorage.getItem(`csa.contacts.${user.id}`);
      setContacts(cached ? JSON.parse(cached) : []);
      setContactsError("Offline: showing saved copy. Changes need a connection.");
    }
  }, [user.id]);

  useEffect(() => {
    void loadContacts();
  }, [loadContacts, offline]);

  async function saveContact() {
    if (!draft) return;
    if (!draft.name.trim() || !draft.phone.trim()) {
      setFormError("Name and phone are required.");
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      if (draft.id) await api(`/api/contacts/${draft.id}`, { method: "PUT", body: draft, logIfOffline: "PUT /api/contacts" });
      else await api("/api/contacts", { body: draft, logIfOffline: "POST /api/contacts" });
      setDraft(null);
      await loadContacts();
    } catch (e) {
      setFormError(e instanceof OfflineError ? "Not saved: no network. Try again when online." : e instanceof ApiError ? e.message : "Not saved.");
    } finally {
      setSaving(false);
    }
  }

  async function removeContact(id: string) {
    try {
      await api(`/api/contacts/${id}`, { method: "DELETE", logIfOffline: "DELETE /api/contacts" });
      await loadContacts();
    } catch {
      setContactsError("Could not remove: no network.");
    }
  }

  const calls = loaded?.resources.filter((r) => r.kind === "call") ?? [];
  const infos = loaded?.resources.filter((r) => r.kind === "info") ?? [];

  return (
    <div className="flex flex-1 flex-col gap-3 overflow-y-auto p-4 pb-40">
      <h2 className="text-xl font-bold">Emergency resources</h2>

      {loaded?.offline && (
        <p role="status" className="rounded-xl bg-caution-50 p-3 text-sm font-semibold text-caution-600">
          Core contact numbers available offline
          {loaded.source === "cache" ? " (saved on this phone)" : " (built into the app)"}.
        </p>
      )}

      <ul className="flex flex-col gap-2">
        {calls.map((r) => (
          <li key={r.id}>
            <a
              href={`tel:${r.phone}`}
              aria-label={`${r.label}, ${r.phone}`}
              className={`flex min-h-[64px] items-center gap-3 rounded-2xl p-3 shadow-sm ${
                r.critical && r.id === "911" ? "bg-alarm-600 text-white" : r.critical ? "bg-navy-900 text-white" : "bg-white"
              }`}
            >
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/15">
                <PhoneIcon />
              </span>
              <span className="flex-1">
                <span className="block font-bold">{r.label}</span>
                <span className={`block text-xs ${r.critical ? "text-white/85" : "text-navy-700"}`}>
                  {r.phone} · {r.detail}
                </span>
              </span>
            </a>
          </li>
        ))}
      </ul>
      <p className="text-xs text-navy-700">Opens your phone dialer. A call is not connected until you hear an answer.</p>

      {/* Emergency contact */}
      <section aria-label="My emergency contact" className="rounded-2xl bg-white p-4 shadow-sm">
        <div className="flex items-center justify-between">
          <h3 className="font-bold">My emergency contact</h3>
          {!draft && (
            <button
              onClick={() => {
                setDraft({ ...EMPTY });
                setFormError(null);
              }}
              className="min-h-[40px] rounded-lg px-2 text-sm font-semibold text-navy-700 underline"
            >
              Add
            </button>
          )}
        </div>
        {contactsError && <p className="mt-1 text-xs text-caution-600">{contactsError}</p>}
        {contacts && contacts.length === 0 && !draft && (
          <p className="mt-2 text-sm text-navy-700">None yet. Add someone who should hear if you miss a check-in.</p>
        )}
        <ul className="mt-2 flex flex-col gap-2">
          {contacts?.map((c) => (
            <li key={c.id} className="flex items-center gap-2 rounded-xl bg-navy-50 p-2.5">
              <a href={`tel:${c.phone}`} className="flex-1" aria-label={`Call ${c.name}, ${c.phone}`}>
                <span className="block font-semibold">{c.name}</span>
                <span className="block text-xs text-navy-700">
                  {c.relationship} · {c.phone}
                </span>
              </a>
              <button
                onClick={() => {
                  setDraft({ id: c.id, name: c.name, phone: c.phone, relationship: c.relationship });
                  setFormError(null);
                }}
                aria-label={`Edit ${c.name}`}
                className="min-h-[44px] rounded-lg px-2 text-sm font-semibold text-navy-700"
              >
                Edit
              </button>
              <button
                onClick={() => void removeContact(c.id)}
                aria-label={`Remove ${c.name}`}
                className="min-h-[44px] rounded-lg px-2 text-sm text-navy-700"
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
        {draft && (
          <form
            className="mt-3 flex flex-col gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void saveContact();
            }}
          >
            {(
              [
                ["name", "Name", "text"],
                ["phone", "Phone", "tel"],
                ["relationship", "Relationship", "text"],
              ] as const
            ).map(([k, label, type]) => (
              <label key={k} className="flex flex-col gap-1 text-xs font-semibold text-navy-700">
                {label}
                <input
                  type={type}
                  value={draft[k]}
                  onChange={(e) => setDraft({ ...draft, [k]: e.target.value })}
                  className="min-h-[44px] rounded-xl border border-navy-100 bg-navy-50 px-3 text-[15px] font-normal text-navy-900"
                />
              </label>
            ))}
            {formError && (
              <p role="alert" className="text-sm font-semibold text-caution-600">
                {formError}
              </p>
            )}
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={saving}
                className="min-h-[48px] flex-1 rounded-xl bg-navy-900 font-bold text-white disabled:opacity-70"
              >
                {saving ? "Saving…" : "Save"}
              </button>
              <button type="button" onClick={() => setDraft(null)} className="min-h-[48px] rounded-xl px-4 font-semibold">
                Cancel
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Role-specific content */}
      {user.role === "FACULTY" && (
        <p className="rounded-2xl bg-navy-100 p-4 text-sm">
          <b>Faculty:</b> you can be set as an emergency contact for your advisees. Students add you from their own
          Resources tab; you will get an SMS if they miss a late-night check-in.
        </p>
      )}
      {user.role === "COMMUTER" && (
        <section aria-label="Transit and parking safety" className="flex flex-col gap-2">
          <h3 className="font-bold">Transit stations and parking</h3>
          {COMMUTER_CARDS.map((c) => (
            <div key={c.id} className="rounded-2xl bg-white p-3 shadow-sm">
              <p className="font-semibold">{c.title}</p>
              <p className="text-sm text-navy-700">{c.detail}</p>
            </div>
          ))}
        </section>
      )}
      {user.role === "OFF_CAMPUS_STUDENT" && user.homeLocation && (
        <p className="rounded-2xl bg-navy-100 p-4 text-sm">
          <b>Saved home:</b> {user.homeLocation.label}. The Map tab shows reported incidents near your home.
        </p>
      )}

      {/* Info items */}
      {infos.map((r) => (
        <section key={r.id} className="rounded-2xl bg-white shadow-sm">
          <button
            onClick={() => setOpenInfo(openInfo === r.id ? null : r.id)}
            aria-expanded={openInfo === r.id}
            className="flex min-h-[56px] w-full items-center justify-between px-4 text-left font-bold"
          >
            {r.label}
            <span aria-hidden>{openInfo === r.id ? "−" : "+"}</span>
          </button>
          {openInfo === r.id && <p className="px-4 pb-4 text-sm leading-relaxed">{r.detail}</p>}
        </section>
      ))}
    </div>
  );
}
