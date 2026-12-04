import { json, readJson, requireUser } from "@/lib/server/http";
import { getStore } from "@/lib/server/store";
import type { EmergencyContact } from "@/lib/types";

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = requireUser(req);
  if (g.error) return g.error;
  const { id } = await params;
  const store = getStore();
  const c = store.contacts.find((x) => x.id === id && x.userId === g.user.id);
  if (!c) return json({ error: "Not found" }, 404);
  const b = await readJson<EmergencyContact>(req);
  if (!b.name?.trim() || !b.phone?.trim()) return json({ error: "Name and phone are required" }, 400);
  c.name = b.name.trim();
  c.phone = b.phone.trim();
  c.relationship = (b.relationship ?? "").trim() || "Contact";
  store.addLog("API", `Emergency contact updated for ${g.user.name}: ${c.name}`);
  return json({ contact: c });
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = requireUser(req);
  if (g.error) return g.error;
  const { id } = await params;
  const store = getStore();
  const before = store.contacts.length;
  store.contacts = store.contacts.filter((x) => !(x.id === id && x.userId === g.user.id));
  if (store.contacts.length === before) return json({ error: "Not found" }, 404);
  return json({ ok: true });
}
