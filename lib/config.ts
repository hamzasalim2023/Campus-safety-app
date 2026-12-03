/**
 * All tunable numbers live here (architecture rule: no magic numbers in feature code).
 */

/** Panic button: how long the user must hold before the alert fires. No upper limit. */
export const HOLD_MS = 3000;

/** Panic button: how long to wait for an officer acknowledgement before SMS fallback. */
export const ACK_TIMEOUT_MS = 5000;

/** Panic button: how long the simulated SMS screen shows before "Not confirmed". */
export const SMS_FALLBACK_DISPLAY_MS = 1500;

/** Check-in: time the user has to tap "I'M SAFE" (fixed from 180 s in the Implementation Plan). */
export const RESPONSE_WINDOW_S = 120;

/** Check-in: minutes between prompts. Allowed range 45 to 60. */
export const CHECKIN_INTERVAL_MIN = 45;
export const CHECKIN_INTERVAL_RANGE = { min: 45, max: 60 } as const;

/** Check-in active window (local time). Active from CUTOFF until END the next morning. */
export const CUTOFF = "23:30";
export const END = "06:00";

/** Safe-zone boundary buffer, in meters, to stop GPS flicker toggling status (risk R5). */
export const SAFE_ZONE_BUFFER_M = 30;

/** Client polling interval for live updates. */
export const POLL_MS = 1000;

/** Map defaults: IIT Mies campus. */
export const IIT_CENTER = { lat: 41.8349, lng: -87.627 } as const;
export const MAP_ZOOM = 14;
export const MAP_STYLE_URL = "https://tiles.openfreemap.org/styles/liberty";

/** Crime data query. */
export const CRIME_API_URL = "https://data.cityofchicago.org/resource/ijzp-q8t2.json";
export const CRIME_RADIUS_M = 3000;
export const CRIME_LOOKBACK_DAYS = 90;
export const CRIME_LIMIT = 2000;
/** Cached crime data older than this is labelled "May be outdated". */
export const CRIME_CACHE_TTL_MS = 60 * 60 * 1000;

/** Routing. */
export const OSRM_URL = "https://router.project-osrm.org/route/v1/foot";
export const ROUTING_TIMEOUT_MS = 8000;
/** Walking speed used for ETA (the public OSRM server returns driving durations). */
export const WALK_SPEED_MPS = 1.35;
/** Route risk scoring: sample spacing along the route and incident influence radius. */
export const ROUTE_SAMPLE_M = 25;
export const ROUTE_INCIDENT_RADIUS_M = 100;
/**
 * Lower / Medium / Higher labels. A route's score (incidents near each sample point) is compared
 * with the area average (what a random point within CRIME_RADIUS_M would see):
 * below 1.0x average = Lower, 1.0x to 2.0x = Medium, 2.0x and above = Higher.
 * Relative, so labels still mean something whether we have 300 sample points or 2000 real ones.
 */
export const RISK_THRESHOLDS = { medium: 1.0, higher: 2.0 } as const;
/** Extra route candidates through a via point this far either side of the direct line. */
export const VIA_OFFSET_M = 350;
export const MAX_ROUTES = 3;

/** Officer dashboard: auto-acknowledge delay when the "simulated officer" demo toggle is on. */
export const AUTO_ACK_DELAY_MS = 2000;

/** Off-campus home: radius used for "incidents near your home". */
export const HOME_INCIDENT_RADIUS_M = 500;

/** Parse "HH:MM" into minutes since midnight. */
export function hhmmToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}
