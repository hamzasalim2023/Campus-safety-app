import { json, readJson, requireUser } from "@/lib/server/http";
import { getStore } from "@/lib/server/store";
import type { EmergencyContact } from "@/lib/types";

export async function GET(req: Request) {
  const g = requireUser(req);
  if (g.error) return g.error;
  return json({ contacts: getStore().contacts.filter((c) => c.userId === g.user.id) });
}

export async function POST(req: Request) {
  const g = requireUser(req);
  if (g.error) return g.error;
  const b = await readJson<EmergencyContact>(req);
  if (!b.name?.trim() || !b.phone?.trim()) return json({ error: "Name and phone are required" }, 400);
  const store = getStore();
  const contact: EmergencyContact = {
    id: store.id("CON"),
    userId: g.user.id,
    name: b.name.trim(),
    phone: b.phone.trim(),
    relationship: (b.relationship ?? "").trim() || "Contact",
  };
  store.contacts.push(contact);
  store.addLog("API", `Emergency contact added for ${g.user.name}: ${contact.name}`);
  return json({ contact }, 201);
}
