/**
 * Data model. Fixes the gaps in the Implementation Plan: alerts carry delivery status and
 * latency separately from the officer workflow status, and check-ins record an outcome.
 */

export type Role = "ON_CAMPUS_STUDENT" | "OFF_CAMPUS_STUDENT" | "COMMUTER" | "FACULTY" | "OFFICER";

export interface LatLng {
  lat: number;
  lng: number;
}

export interface User {
  id: string;
  role: Role;
  name: string;
  phone: string;
  email: string;
  homeLocation?: LatLng & { label: string };
}

export interface EmergencyContact {
  id: string;
  userId: string;
  name: string;
  phone: string;
  relationship: string;
}

export interface SafeZone {
  id: string;
  name: string;
  /** GeoJSON-style ring: [lng, lat] pairs, first point repeated at the end. */
  polygon: [number, number][];
}

export interface Incident {
  id: string;
  type: string;
  datetime: string;
  lat: number;
  lng: number;
  source: "chicago" | "simulated";
}

export type AlertType = "PANIC" | "MISSED_CHECKIN";
export type DeliveryStatus = "SENDING" | "DELIVERED" | "SMS_FALLBACK" | "NOT_CONFIRMED";
export type AlertStatus = "NEW" | "ACKNOWLEDGED" | "RESOLVED";

export interface Alert {
  id: string;
  userId: string;
  role: Role;
  type: AlertType;
  lat: number;
  lng: number;
  accuracy: number;
  /** Simulated-clock time (ms) the alert was created. */
  createdAt: number;
  /** Simulated-clock time (ms) of the location fix. */
  locationAt: number;
  deliveryStatus: DeliveryStatus;
  status: AlertStatus;
  /** Simulated-clock time (ms) an officer acknowledged. */
  ackAt?: number;
  resolvedAt?: number;
  /** Measured client-to-server delivery latency in ms (real time). */
  latencyMs?: number;
  /** "Send cancellation note": user says it may be a false alarm. */
  cancellationNote?: string;
  /** How the alert reached Campus Security. */
  channel: "APP" | "SMS";
}

export type CheckInOutcome = "CONFIRMED" | "MISSED" | "CANCELLED_SAFE_ZONE";

export interface CheckIn {
  id: string;
  userId: string;
  promptedAt: number;
  /** Deadline for "I'M SAFE" (promptedAt + response window). */
  deadline: number;
  respondedAt?: number;
  outcome?: CheckInOutcome;
}

export type Severity = "CRITICAL" | "WARNING" | "ADVISORY";

export interface CampusNotice {
  id: string;
  title: string;
  body: string;
  severity: Severity;
  createdAt: number;
  createdBy: string;
}

export type ZoneStatus = "INSIDE" | "OUTSIDE";

export interface EventLogEntry {
  id: number;
  /** Real wall-clock ms. */
  at: number;
  /** Simulated-clock ms. */
  simAt: number;
  kind: "SMS" | "PUSH" | "API" | "SYSTEM" | "SECURITY";
  message: string;
}

/** Shared demo/presenter state (Demo Control Panel). */
export interface SimState {
  clock: { baseSimMs: number; baseRealMs: number; speed: number };
  location: LatLng & { accuracy: number; label: string };
  /** Last good GPS fix (used when GPS is lost). */
  lastFix: LatLng & { accuracy: number; at: number; label: string };
  moving: boolean;
  walking: boolean;
  gpsLost: boolean;
  networkOffline: boolean;
  officerOffline: boolean;
  autoAck: boolean;
  routingDown: boolean;
  crimeDataDown: boolean;
  lowBattery: boolean;
  mapCrash: boolean;
}
