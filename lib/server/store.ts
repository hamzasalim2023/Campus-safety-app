/**
 * In-memory store: a module-level singleton (kept on globalThis so it survives dev hot reloads).
 * Seeded on startup. No external DB. Everything resets when the server restarts.
 */
import { AUTO_ACK_DELAY_MS } from "../config";
import {
  checkinStep,
  isInCheckinWindow,
  nextZoneStatus,
  respondSafe,
  type CheckinEvent,
  type CheckinState,
} from "../checkin/engine";
import { IIT_SAFE_ZONE } from "../places";
import { SEED_CONTACTS, SEED_USERS, seedNotices } from "../seed";
import { defaultSimState, formatTime, simNow } from "../sim";
import type {
  Alert,
  AlertType,
  CampusNotice,
  CheckIn,
  DeliveryStatus,
  EmergencyContact,
  EventLogEntry,
  Role,
  SimState,
  User,
  ZoneStatus,
} from "../types";

export interface Tracking {
  last: { lat: number; lng: number; accuracy: number; at: number };
  gpsLost: boolean;
  zone: ZoneStatus;
  moving: boolean;
  engine: CheckinState;
  forcePrompt: boolean;
}

export class Store {
  users: User[] = structuredClone(SEED_USERS);
  sessions = new Map<string, string>();
  contacts: EmergencyContact[] = structuredClone(SEED_CONTACTS);
  alerts: Alert[] = [];
  alertCreatedReal = new Map<string, number>();
  checkins: CheckIn[] = [];
  tracking = new Map<string, Tracking>();
  notices: CampusNotice[];
  log: EventLogEntry[] = [];
  sim: SimState = defaultSimState();
  private seq = 0;
  private logSeq = 0;

  constructor() {
    this.notices = seedNotices(this.now());
    this.addLog("SYSTEM", "Server started. In-memory store seeded.");
  }

  now(): number {
    return simNow(this.sim.clock);
  }

  id(prefix: string): string {
    this.seq += 1;
    return `${prefix}-${this.seq.toString().padStart(4, "0")}`;
  }

  addLog(kind: EventLogEntry["kind"], message: string): void {
    this.logSeq += 1;
    this.log.unshift({ id: this.logSeq, at: Date.now(), simAt: this.now(), kind, message });
    if (this.log.length > 500) this.log.length = 500;
  }

  user(id: string): User | undefined {
    return this.users.find((u) => u.id === id);
  }

  // ---------- sessions ----------
  signIn(userId: string): string | null {
    const u = this.user(userId);
    if (!u) return null;
    const token = crypto.randomUUID();
    this.sessions.set(token, userId);
    this.addLog("API", `Sign-in: ${u.name} (${u.role})`);
    return token;
  }

  userForToken(token: string | null | undefined): User | undefined {
    if (!token) return undefined;
    const id = this.sessions.get(token);
    return id ? this.user(id) : undefined;
  }

  // ---------- panic ----------
  createAlert(p: {
    userId: string;
    role: Role;
    type: AlertType;
    lat: number;
    lng: number;
    accuracy: number;
    locationAt: number;
    deliveryStatus: DeliveryStatus;
    channel: Alert["channel"];
    latencyMs?: number;
  }): Alert {
    const alert: Alert = { id: this.id(p.type === "PANIC" ? "PNC" : "MCI"), createdAt: this.now(), status: "NEW", ...p };
    this.alerts.unshift(alert);
    this.alertCreatedReal.set(alert.id, Date.now());
    return alert;
  }

  acknowledge(alertId: string, by: string): Alert | undefined {
    const a = this.alerts.find((x) => x.id === alertId);
    if (!a || a.status !== "NEW") return a;
    a.status = "ACKNOWLEDGED";
    a.ackAt = this.now();
    this.addLog("API", `Alert ${a.id} acknowledged by ${by} at ${formatTime(a.ackAt, true)}`);
    this.addLog("PUSH", `Push to user ${a.userId}: "Campus Security received your alert"`);
    return a;
  }

  resolve(alertId: string, by: string): Alert | undefined {
    const a = this.alerts.find((x) => x.id === alertId);
    if (!a || a.status === "RESOLVED") return a;
    if (!a.ackAt) a.ackAt = this.now();
    a.status = "RESOLVED";
    a.resolvedAt = this.now();
    this.addLog("API", `Alert ${a.id} resolved by ${by}`);
    return a;
  }

  // ---------- location + check-in ----------
  reportLocation(
    userId: string,
    p: { lat: number; lng: number; accuracy: number; moving: boolean; gpsLost: boolean; fixAt?: number },
  ): Tracking {
    let t = this.tracking.get(userId);
    const fix = { lat: p.lat, lng: p.lng, accuracy: p.accuracy, at: p.fixAt ?? this.now() };
    if (!t) {
      t = {
        last: fix,
        gpsLost: p.gpsLost,
        zone: nextZoneStatus(undefined, fix, IIT_SAFE_ZONE.polygon),
        moving: p.moving,
        engine: {},
        forcePrompt: false,
      };
      this.tracking.set(userId, t);
    } else {
      t.gpsLost = p.gpsLost;
      t.moving = p.moving;
      if (!p.gpsLost) {
        t.last = fix;
        const prevZone = t.zone;
        t.zone = nextZoneStatus(prevZone, fix, IIT_SAFE_ZONE.polygon);
        if (prevZone !== t.zone) {
          this.addLog("SYSTEM", `${this.user(userId)?.name}: ${t.zone === "INSIDE" ? "entered" : "left"} safe zone`);
        }
      }
    }
    return t;
  }

  /** Advance time-based logic (check-in timers, simulated officer). Called on every request. */
  tick(): void {
    const now = this.now();
    const inWindow = isInCheckinWindow(now);

    for (const [userId, t] of this.tracking) {
      const { state, events } = checkinStep(t.engine, {
        now,
        zone: t.zone,
        inWindow,
        moving: t.moving,
        newId: () => this.id("CHK"),
        forcePrompt: t.forcePrompt,
      });
      t.forcePrompt = false;
      t.engine = state;
      for (const e of events) this.handleCheckinEvent(userId, t, e);
    }

    if (this.sim.autoAck && !this.sim.officerOffline) {
      for (const a of this.alerts) {
        const created = this.alertCreatedReal.get(a.id) ?? 0;
        if (a.status === "NEW" && Date.now() - created >= AUTO_ACK_DELAY_MS) {
          this.acknowledge(a.id, "Simulated officer (auto-ack)");
        }
      }
    }
  }

  private handleCheckinEvent(userId: string, t: Tracking, e: CheckinEvent): void {
    const user = this.user(userId);
    const name = user?.name ?? userId;
    if (e.type === "PROMPT") {
      this.checkins.unshift({ id: e.prompt.id, userId, promptedAt: e.prompt.promptedAt, deadline: e.prompt.deadline });
      this.addLog("PUSH", `Check-in prompt to ${name}: "Are you safe? Tap I'M SAFE within 2 minutes."`);
    } else if (e.type === "CANCELLED_SAFE_ZONE") {
      this.setCheckinOutcome(e.prompt.id, "CANCELLED_SAFE_ZONE");
      this.addLog("SYSTEM", `Check-in ${e.prompt.id} cancelled: ${name} entered safe zone`);
    } else if (e.type === "ESCALATE") {
      this.setCheckinOutcome(e.prompt.id, "MISSED");
      const contact = this.contacts.find((c) => c.userId === userId);
      const where = `${t.last.lat.toFixed(5)}, ${t.last.lng.toFixed(5)} at ${formatTime(t.last.at)}`;
      if (contact) {
        this.addLog(
          "SMS",
          `SMS to ${contact.name} (${contact.phone}): "IIT Safety: ${name} missed a late-night check-in. ` +
            `Last known location ${where}. Campus Security has been notified."`,
        );
        this.addLog("PUSH", `Push to emergency contact ${contact.name}: missed check-in for ${name}`);
      } else {
        this.addLog("SYSTEM", `${name} has no emergency contact on file`);
      }
      const alert = this.createAlert({
        userId,
        role: user?.role ?? "ON_CAMPUS_STUDENT",
        type: "MISSED_CHECKIN",
        lat: t.last.lat,
        lng: t.last.lng,
        accuracy: t.last.accuracy,
        locationAt: t.last.at,
        deliveryStatus: "DELIVERED",
        channel: "APP",
      });
      this.addLog("API", `MISSED_CHECKIN alert ${alert.id} created for ${name} (last known ${where})`);
    }
  }

  private setCheckinOutcome(id: string, outcome: CheckIn["outcome"], respondedAt?: number): void {
    const c = this.checkins.find((x) => x.id === id);
    if (c) {
      c.outcome = outcome;
      if (respondedAt !== undefined) c.respondedAt = respondedAt;
    }
  }

  respondCheckin(userId: string, checkInId: string): CheckIn | { error: string } {
    this.tick();
    const t = this.tracking.get(userId);
    if (!t?.engine.active || t.engine.active.id !== checkInId) {
      return { error: "This check-in is no longer open (it may have expired and been escalated)." };
    }
    const r = respondSafe(t.engine, this.now());
    if (!r) return { error: "Check-in window closed." };
    t.engine = r.state;
    this.setCheckinOutcome(checkInId, "CONFIRMED", this.now());
    this.addLog("API", `Check-in ${checkInId} CONFIRMED by ${this.user(userId)?.name}. Escalation cancelled.`);
    return this.checkins.find((c) => c.id === checkInId)!;
  }

  // ---------- notices ----------
  addNotice(n: Omit<CampusNotice, "id" | "createdAt">): CampusNotice {
    const notice: CampusNotice = { ...n, id: this.id("NTC"), createdAt: this.now() };
    this.notices.unshift(notice);
    this.addLog("PUSH", `Broadcast ${notice.severity} notice to all users: "${notice.title}"`);
    return notice;
  }

  reset(): void {
    const sessions = this.sessions; // keep everyone signed in
    const fresh = new Store();
    Object.assign(this, fresh);
    this.sessions = sessions;
    this.addLog("SYSTEM", "Demo reset");
  }
}

const g = globalThis as unknown as { __campusSafetyStore?: Store };

export function getStore(): Store {
  if (!g.__campusSafetyStore) g.__campusSafetyStore = new Store();
  return g.__campusSafetyStore;
}

/** For tests: replace the singleton with a fresh store. */
export function resetStoreForTests(): Store {
  g.__campusSafetyStore = new Store();
  return g.__campusSafetyStore;
}
