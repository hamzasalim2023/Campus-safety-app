/** Shapes returned to clients. */
import { eligibility, isInCheckinWindow } from "../checkin/engine";
import type { Alert, User } from "../types";
import type { Store } from "./store";

export function checkinStatus(store: Store, userId: string) {
  const now = store.now();
  const t = store.tracking.get(userId);
  const inWindow = isInCheckinWindow(now);
  const zone = t?.zone ?? "INSIDE";
  const moving = t?.moving ?? false;
  const el = eligibility({ zone, inWindow, moving });
  return {
    simNow: now,
    zone,
    inWindow,
    moving,
    eligible: el.eligible,
    reasons: el.reasons,
    nextDueAt: t?.engine.nextDueAt ?? null,
    active: t?.engine.active ?? null,
    last: t?.last ?? null,
    gpsLost: t?.gpsLost ?? false,
    history: store.checkins.filter((c) => c.userId === userId).slice(0, 10),
  };
}
export type CheckinStatus = ReturnType<typeof checkinStatus>;

/** Officer view of an alert. Contact details only while the alert is active (data minimization). */
export function officerAlertView(store: Store, a: Alert) {
  const user: User | undefined = store.user(a.userId);
  const active = a.status !== "RESOLVED";
  const contact = store.contacts.find((c) => c.userId === a.userId);
  return {
    ...a,
    userName: active ? user?.name ?? "Unknown" : "(hidden after resolve)",
    contact: active
      ? {
          phone: user?.phone ?? "",
          emergencyContact: contact ? `${contact.name} (${contact.relationship}) ${contact.phone}` : "None on file",
        }
      : null,
  };
}
export type OfficerAlertView = ReturnType<typeof officerAlertView>;
